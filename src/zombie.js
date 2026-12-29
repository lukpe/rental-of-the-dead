// The face at the window, modelled like a head from a PS1 survival horror game: a sculpted height
// map lit from one side, with a painted texture of decaying skin. No DOM, so it runs in node too.
import { rand } from './covers.js';

export const ZW = 96, ZH = 162;
const FADE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const CX = 48, CY = 49, HH = 43; // the head's centre and half height
const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const step = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

function noiseField(seed) {
  const r = rand(seed), N = 64, grid = Float32Array.from({ length: N * N }, () => r());
  const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = step(0, 1, x - i), v = step(0, 1, y - j), g = (a, b) => grid[((b % N + N) % N) * N + (a % N + N) % N]; return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), v); };
  return (x, y, size) => at(x / size, y / size) * 0.6 + at(x / size * 2.1 + 9, y / size * 2.1) * 0.27 + at(x / size * 4.3, y / size * 4.3 + 5) * 0.13;
}

// [x from the middle, y, width, height, how far it stands out], on both sides unless x is 0.
const FORMS = [
  [10, 38, 8, 3.2, 5], [0, 39, 5, 4, 2], [12, 46.5, 6.4, 4.6, -10], [0, 47, 2.6, 8, 6], [0, 57, 3.8, 3.4, 9], [4.4, 58.5, 2.2, 2, 3.5], [18, 55, 6, 3.2, 7], [25, 36, 4, 9, -4],
  [16.5, 67, 5.5, 8, -10], [0, 66, 9, 4.5, 4], [0, 86, 6.5, 4, 6], [8, 84, 5, 4, 2], [23, 74, 4, 8, 3], [0, 22, 16, 9, 2], [9, 64, 1.7, 6, -2.4], [7, 51, 1.8, 4, -1.6],
];
const MOUTH = { x: 49, y: 75.5, a: 8, b: 6.2 }, WOUND = { x: 65, y: 69, a: 6.5, b: 8 };

export function paintZombie() {
  const n1 = noiseField(1996), n2 = noiseField(1998), z = new Float32Array(ZW * ZH), kind = new Uint8Array(ZW * ZH), out = new Uint8ClampedArray(ZW * ZH * 4);
  const wide = t => (t < 0 ? 29.5 * Math.sqrt(1 - t * t) ** 0.85 : 29.5 * (1 - 0.5 * t ** 1.5) * Math.sqrt(Math.max(0, 1 - t ** 7)));
  const mouth = (x, y) => Math.hypot((x - MOUTH.x) / MOUTH.a, (y - MOUTH.y - (x - MOUTH.x) * 0.1) / MOUTH.b);
  const wound = (x, y) => Math.hypot((x - WOUND.x) / WOUND.a, (y - WOUND.y) / WOUND.b) + (n1(x, y, 5) - 0.5) * 0.9;

  for (let y = 0, i = 0; y < ZH; y++) for (let x = 0; x < ZW; x++, i++) {
    const t = (y - CY) / HH, dx = x - CX - (t > 0 ? t * 1.5 : 0), w = Math.abs(t) < 1 ? wide(t) : 0; // the jaw hangs to one side
    let h = 0;
    if (w && Math.abs(dx) < w) {
      kind[i] = 1; h = 30 * Math.sqrt(1 - (dx / w) ** 2) * (1 - 0.45 * Math.abs(t) ** 3) + 14;
      for (const [fx, fy, sx, sy, a] of FORMS) for (const s of fx ? [-1, 1] : [1]) h += a * Math.exp(-(((dx - s * fx) / sx) ** 2 + ((y - fy - (s > 0 ? 0.8 : 0)) / sy) ** 2));
      h += (n1(x, y, 7) - 0.5) * 3.2 + (n2(x, y, 2.6) - 0.5) * 1.1 + 0.35 * Math.sin(y * 1.5 + dx * 0.05) * step(33, 24, y) * step(14, 20, y);
      for (const s of [-1, 1]) { const e = Math.hypot((dx - s * 12) / 5, (y - 47.2) / 3.5); if (e < 1) { h += 7 * Math.sqrt(1 - e * e); kind[i] = 2; } }
      if (wound(x, y) < 1) { h -= 2.6; kind[i] = 4; } if (mouth(x, y) < 1) { h -= 12; kind[i] = 3; }
    } else if (Math.hypot((Math.abs(x - CX) - 29.5) / 3.6, (y - 52) / 8) < 1) { kind[i] = 1; h = 9 + 4 * Math.hypot((Math.abs(x - CX) - 29.5) / 3.6, (y - 52) / 8); // ears
    } else { // neck and shoulders, in a torn collar
      const neck = y > 72 && Math.abs(x - 49) < 15.5 + Math.max(0, y - 92) ** 1.35 * 0.55, off = Math.abs(x - 48), slope = y - (97 + off ** 1.5 * 0.035 + Math.max(0, off - 33) ** 2 * 0.22);
      if (slope > 0) { kind[i] = 6; h = 22 * Math.sqrt(1 - (off / 50) ** 2) + Math.min(9, slope) + (n1(x, y, 9) - 0.5) * 9 - 7 * Math.exp(-(((off - 31) / 2.5) ** 2)) * step(112, 124, y); // a shirt, and an arm on each side
 } else if (neck) { kind[i] = 5; h = 13 * Math.sqrt(Math.max(0, 1 - ((x - 49) / 30) ** 2)) - 3 + 2.5 * Math.exp(-(((x - 42) / 2) ** 2)) + 2.5 * Math.exp(-(((x - 57) / 2) ** 2)); }
    }
    z[i] = h;
  }
  const Z = (x, y) => z[clamp(y, 0, ZH - 1) * ZW + clamp(x, 0, ZW - 1)];

  for (let y = 0, i = 0; y < ZH; y++) for (let x = 0; x < ZW; x++, i++) {
    const k = kind[i]; if (!k) continue;
    // Light: one hard lamp from the upper left, a little bounce from below, and dirt in every hollow.
    const gx = (Z(x + 1, y) - Z(x - 1, y)) / 2, gy = (Z(x, y + 1) - Z(x, y - 1)) / 2, l = Math.hypot(gx, gy, 1.25), nx = -gx / l, ny = -gy / l, nz = 1.25 / l;
    const key = Math.max(0, nx * -0.56 + ny * -0.5 + nz * 0.66), low = Math.max(0, nx * 0.5 + ny * 0.6 + nz * 0.35);
    let around = 0; for (const [a, b] of [[-5, 0], [5, 0], [0, -5], [0, 5], [-3, -3], [3, -3], [-3, 3], [3, 3]]) around += Z(x + a, y + b); const hollow = clamp((around / 8 - z[i]) / 8, -0.12, 0.7);
    let light = (0.13 + 1.12 * key + 0.2 * low) * (1 - hollow), c;
    const blotch = n2(x + 40, y, 11), fine = n1(x, y + 30, 3), dx = x - CX;

    if (k === 2) { // clouded eyes, sunk under the lids
      const s = dx < 0 ? -1 : 1, ex = dx - s * 12 - 0.7, ey = y - 47.6, d = Math.hypot(ex, ey);
      c = d < 0.9 ? [92, 96, 88] : d < 2.3 ? [150, 156, 146] : [186, 180, 154]; if (d > 2.6 && fine > 0.56) c = [150, 84, 66];
      light = (0.42 + 0.62 * key) * (ey < -1.7 ? 0.4 : 1); if (Math.abs(ex + 1.6) < 0.8 && Math.abs(ey + 1) < 0.8) { c = [236, 236, 222]; light = 1; }
    } else if (k === 3) { // a slack mouth with what is left of the teeth
      const m = mouth(x, y), row = (y - MOUTH.y - (x - MOUTH.x) * 0.1), col = Math.floor((x - 38) / 3), gap = (x - 38) % 3 === 0;
      const upper = row < -2.4 + ((col * 7) % 3) * 0.7 && col !== 4, lower = row > 4 - ((col * 5) % 3) * 0.7 && col !== 1 && col !== 5;
      if ((upper || lower) && !gap && m < 0.97) { c = [168, 150, 104]; light = (upper ? 0.72 : 0.5) * (0.75 + fine * 0.5); } else { c = [44, 12, 10]; light = 0.35 + (row > 0 ? 0.35 * fine : 0); }
    } else if (k === 4) { // the cheek has come away
      const strand = Math.sin((x * 0.75 + y) * 1.05 + fine * 5); c = strand > 0.35 ? [142, 46, 34] : [84, 20, 17]; if (wound(x, y) > 0.8) c = [58, 22, 18]; light = light * 0.85 + 0.12;
      if (Math.abs(y - 71) < 2.4 && x < 66 && x % 3) c = [160, 142, 100];
    } else if (k === 6) { c = fine > 0.6 ? [52, 48, 40] : [70, 68, 58]; const blood = step(0.5, 0.68, n1(x, y * 0.6, 9) + 0.22 * step(30, 4, Math.abs(x - 51)) * step(150, 100, y)); c = c.map((v, q) => mix(v, [66, 22, 17][q], blood)); light *= 0.72; }
    else { // skin: grey-green, bruised round the eyes, veined, peeling
      c = blotch > 0.56 ? [124, 124, 104] : blotch < 0.4 ? [142, 124, 108] : [146, 139, 119];
      const eye = Math.min(Math.hypot(dx - 12, (y - 48) * 1.15), Math.hypot(dx + 12, (y - 48) * 1.15)), bruise = step(12, 5, eye) * 0.75; c = c.map((v, q) => mix(v, [74, 48, 52][q], bruise));
      if (Math.abs(n1(x + 7, y, 13) - 0.5) < 0.012 && y < 66) c = c.map((v, q) => mix(v, [66, 74, 78][q], 0.6)); // veins
      const sore = step(0.62, 0.78, n2(x, y + 70, 6) + (fine - 0.5) * 0.12); c = c.map((v, q) => mix(v, [84, 46, 38][q], sore * 0.85));
      const lip = mouth(x, y); if (lip < 1.35) c = c.map((v, q) => mix(v, [70, 38, 34][q], step(1.35, 1.05, lip)));
      const spill = Math.abs(x - 46 - n1(3, y, 4) * 4) < 3.4 - (y - 80) * 0.05 || Math.abs(x - 55 + n1(8, y, 4) * 3) < 1.6; if (y > 79 && spill) c = [64, 17, 14];
      if (k === 5) { light *= 0.5; }
      c = c.map(v => v * (0.82 + fine * 0.36));
    }
    // Thin wet hair, mostly gone on one side
    const top = CY - HH * Math.sqrt(Math.max(0, 1 - (dx / 30) ** 2)), lock = x + Math.sin(y * 0.13 + x * 0.4) * 1.6 - dx * y * 0.004, strands = n1(lock * 2.6, y * 0.3, 3.4), line = 9 + n2(lock, 4, 3) * 20 + step(17, 27, Math.abs(dx)) * 14 - (dx > 2 && dx < 18 ? 7 : 0);
    if (k === 1 && y - top < line) { const cover = step(0.3, 0.5, strands + 0.2 * step(line, 0, y - top)); c = c.map((v, q) => mix(v, (strands > 0.6 ? [66, 58, 47] : [34, 30, 26])[q], cover)); }
    const grey = (c[0] + c[1] + c[2]) / 3; c = c.map(v => mix(grey, v, 0.78)); light = light > 0.8 ? 0.8 + (light - 0.8) * 0.45 : light;
    for (let q = 0; q < 3; q++) out[i * 4 + q] = Math.round(clamp(c[q] * light * [1.02, 1.03, 0.98][q], 0, 255) / 8) * 8; // 15-bit colour
    out[i * 4 + 3] = y > 150 && FADE[(y & 3) * 4 + (x & 3)] / 16 < (y - 150) / 12 ? 0 : 255; // the shoulders sink into the fog
  }
  return out;
}

// The same figure seen through the shop window. `pane(x, y)` gives the window's own colour behind a
// pixel, or null where the frame is in the way; `level` fades it in out of the fog.
export function createGlass(pixels) {
  const soft = new Float32Array(pixels.length), n1 = noiseField(404), n2 = noiseField(808);
  for (let y = 0, i = 0; y < ZH; y++) for (let x = 0; x < ZW; x++, i += 4) { // slightly out of focus
    let sum = 0, all = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const u = x + a, v = clamp(y + b, 0, ZH - 1), w = a || b ? 0.09 : 0.28; all += w; if (u < 0 || u >= ZW) continue;
      const o = (v * ZW + u) * 4, k = pixels[o + 3] / 255 * w; sum += k; for (let q = 0; q < 3; q++) soft[i + q] += pixels[o + q] * k;
    }
    for (let q = 0; q < 3; q++) soft[i + q] /= sum || 1; soft[i + 3] = sum / all;
  }
  return (out, pane, level) => {
    for (let y = 0, i = 0; y < ZH; y++) for (let x = 0; x < ZW; x++, i += 4) {
      const behind = soft[i + 3] > 0.05 ? pane(x, y) : null; if (!behind) { out[i + 3] = 0; continue; }
      const run = n1(x, 3, 3.2), streak = step(0.6, 0.78, run) * step(ZH * (0.2 + run), 0, y - 20 * n2(x, 9, 6)); // where water has run down
      const smear = step(0.52, 0.72, n2(x + y * 0.5, y * 0.8, 17)), diagonal = x + y * 0.55, glare = step(9, 3, Math.abs(diagonal - 62)) * 0.3 + step(3, 1, Math.abs(diagonal - 78)) * 0.2;
      const seen = soft[i + 3] * level * mix(0.72, 0.4, step(70, 150, y)) * (1 - 0.45 * smear) * (1 - 0.3 * streak), speck = n1(x * 3, y * 3, 3) > 0.74 ? 0.82 : 1;
      const light = glare * soft[i + 3] * level;
      for (let q = 0; q < 3; q++) { const c = mix(behind[q], soft[i + q] * 0.95 + 12, seen) * mix(1, speck, seen); out[i + q] = mix(c, [206, 208, 184][q], light); }
      out[i + 3] = 255;
    }
  };
}
