// Lo-fi drone soundtrack, synthesised in the browser (no audio files).
// Like PS1 sample playback: two short drone loops at a low sample rate and bit depth, sent through a
// long murky reverb. No melody. Their lengths do not line up, so the pair takes about 42 minutes to repeat.
const RATE = 11025;
const TAU = Math.PI * 2;
const noiseGen = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };

// Soft clip, hold every other sample, reduce to 7 bits.
function crush(buf, gain) {
  let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v));
  let held = 0;
  for (let i = 0; i < buf.length; i++) {
    if (i % 2 === 0) held = Math.round(Math.tanh(buf[i] / peak * 1.4) * gain * 64) / 64;
    buf[i] = held;
  }
  return buf;
}

// Bed: beating low fifths, a slow semitone rub, rumble and tape hiss.
export function renderDrone(seconds = 41, rate = RATE) {
  const n = Math.round(seconds * rate), out = new Float32Array(n);
  const whole = f => Math.max(1, Math.round(f * seconds)) / seconds; // whole cycles per loop: no seam
  const voices = [ // Hz, level, swell Hz, swell phase, harmonics
    [55.0, 0.5, 0.024, 0.0, 5], [55.4, 0.45, 0.049, 1.0, 5], [82.4, 0.32, 0.073, 2.2, 4], [82.9, 0.26, 0.024, 4.0, 4],
    [110.3, 0.22, 0.049, 3.1, 3], [130.8, 0.17, 0.024, 5.2, 3], [138.6, 0.12, 0.024, 2.6, 2], [207.7, 0.07, 0.049, 0.7, 2], [220.4, 0.06, 0.073, 4.4, 2],
  ];
  for (const [hz, level, swell, phase, harmonics] of voices) {
    const f = whole(hz), s = whole(swell), drift = whole(0.11);
    for (let i = 0; i < n; i++) {
      const t = i / rate, p = TAU * f * t + 0.5 * Math.sin(TAU * drift * t + phase); // tape wow
      const env = 0.5 + 0.5 * Math.sin(TAU * s * t + phase), bright = 0.25 + 0.45 * env;
      let v = 0, a = 1;
      for (let h = 1; h <= harmonics; h++) { v += Math.sin(p * h) * a / h; a *= bright; }
      out[i] += v * level * (0.25 + 0.75 * env * env);
    }
  }
  const rnd = noiseGen(77), noise = Float32Array.from({ length: n }, rnd);
  let low = 0, wind = 0, band = 0;
  for (let pass = 0; pass < 2; pass++) { // the first pass only settles the filters, so the loop joins up
    for (let i = 0; i < n; i++) {
      const gust = 0.5 + 0.5 * Math.sin(TAU * whole(0.05) * i / rate + 1.3);
      low += 0.012 * (noise[i] - low);
      const c = 0.05 + 0.07 * gust; band += c * (noise[i] - wind - 0.25 * band); wind += c * band;
      if (pass) out[i] += low * 2.2 + wind * 0.12 * gust + noise[i] * 0.012;
    }
  }
  return crush(out, 0.8);
}

// A convolver only accepts a buffer at the output's own sample rate.
function impulse(rate, seconds = 3.6) {
  const smooth = 1 - Math.exp(-TAU * 750 / rate);
  const buffer = new AudioBuffer({ length: Math.round(seconds * rate), numberOfChannels: 2, sampleRate: rate });
  for (let c = 0; c < 2; c++) {
    const d = buffer.getChannelData(c), rnd = noiseGen(9 + c); let lp = 0;
    for (let i = 0; i < d.length; i++) { lp += smooth * (rnd() - lp); d[i] = lp * Math.exp(-i / rate * 1.7) * Math.min(1, i / rate * 55); }
  }
  return buffer;
}
const toBuffer = data => { const b = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: RATE }); b.copyToChannel(data, 0); return b; };

// Volume and muffling for each game mode.
const LEVEL = { title: [0.3, 500], play: [0.55, 3200], detail: [0.38, 750], map: [0.38, 750] };

export function createMusic() {
  let on = true, ctx = null, master, filter, buffers = null, mode = 'title';
  try { on = (localStorage.getItem('rental-music') ?? localStorage.getItem('letterbuster-music')) !== 'off'; } catch { /* storage blocked */ }
  const prepare = () => (buffers ??= { drone: toBuffer(renderDrone()), under: toBuffer(renderDrone(31)) });

  function build() {
    prepare();
    ctx = new AudioContext();
    master = new GainNode(ctx, { gain: 0 }); filter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 400, Q: 0.4 });
    const reverb = new ConvolverNode(ctx, { buffer: impulse(ctx.sampleRate) }), wet = new GainNode(ctx, { gain: 0.75 });
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 6 });
    const loop = (buffer, gain, pan, send, playbackRate = 1) => {
      const src = new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate }), g = new GainNode(ctx, { gain }), s = new GainNode(ctx, { gain: send });
      src.connect(g).connect(new StereoPannerNode(ctx, { pan })).connect(filter); g.connect(s).connect(reverb); src.start(); return src;
    };
    loop(buffers.drone, 0.62, -0.12, 0.3);
    loop(buffers.under, 0.4, 0.25, 0.6, 0.5); // half speed: an octave down and duller, 62 s long
    reverb.connect(wet).connect(filter);
    filter.connect(limiter).connect(master).connect(ctx.destination);
  }
  function apply() {
    if (!ctx) return;
    const [gain, cutoff] = LEVEL[mode], t = ctx.currentTime;
    master.gain.setTargetAtTime(on ? gain : 0, t, on ? 1.1 : 0.15);
    filter.frequency.setTargetAtTime(cutoff, t, 0.5);
  }
  // Browsers only allow sound after a click or key press; call this from one.
  function start() {
    if (!on) return;
    if (!ctx) build();
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
    apply();
  }
  document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : on && ctx.resume())?.catch?.(() => {}); });

  return {
    prepare, start,
    // Short sounds for the easter eggs. Silent when the music is off.
    play(kind) {
      if (!ctx || !on) return;
      const t = ctx.currentTime, tone = (type, f, to, at, length, gain) => {
        const o = new OscillatorNode(ctx, { type, frequency: f }), g = new GainNode(ctx, { gain: 0 });
        o.frequency.exponentialRampToValueAtTime(to, t + at + length); g.gain.setValueAtTime(gain, t + at); g.gain.exponentialRampToValueAtTime(0.001, t + at + length);
        o.connect(g).connect(filter); o.start(t + at); o.stop(t + at + length);
      };
      if (kind === 'bell') { tone('sine', 1870, 1850, 0, 1.6, 0.3); tone('sine', 2790, 2760, 0, 0.9, 0.16); tone('square', 95, 50, 0.05, 0.16, 0.2); }
      else if (kind === 'blades') { tone('sine', 90, 40, 0, 0.16, 0.35); [2310, 3170, 2740, 3620].forEach((f, i) => tone('triangle', f, f * 0.97, i * 0.055, 0.35, 0.09)); }
      else if (kind === 'hatch') { tone('sawtooth', 62, 118, 0, 0.55, 0.12); tone('sawtooth', 91, 67, 0.3, 0.5, 0.08); tone('sine', 70, 32, 0.72, 0.5, 0.5); }
      else { tone('square', 150, 60, 0, 0.09, 0.16); tone('square', 110, 45, 0.13, 0.1, 0.13); }
    },
    get on() { return on; },
    get context() { return ctx; }, get output() { return master; },
    setMode(next) { mode = next; apply(); },
    toggle() {
      on = !on; try { localStorage.setItem('rental-music', on ? 'on' : 'off'); } catch { /* storage blocked */ }
      if (on) start(); else apply();
      return on;
    },
  };
}
