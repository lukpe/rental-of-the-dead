// Easter eggs. Spoilers ahead: the monitor, the gumball machine, the cash register, the returns bin, the window, the hanging TV, the boiler.
import * as THREE from 'three';
import { ps1Material } from './ps1.js';
import { rand } from './covers.js';
import { paintZombie, createGlass, ZW, ZH } from './zombie.js';

export const WELL_AFTER = 15, WELL_STAYS = 15, FACE_AFTER = 10, FACE_STAYS = 4.5, TURNS = 10; // seconds, and turns of the handle

// Counts how long something has been looked at. Short glances away (`grace`) are forgiven.
export function createGaze(needed, grace) {
  let held = 0, away = 0;
  return {
    get held() { return held; }, get done() { return held >= needed; },
    look(on, dt) {
      if (on) { held = Math.min(needed, held + dt); away = 0; } else if ((away += dt) > grace) held = 0;
      return held >= needed;
    },
    reset() { held = away = 0; },
  };
}
// Something that shows itself after a long look, stays a while and is gone. It can come back after
// another long look. A `shy` one also leaves as soon as the visitor turns away.
export function createApparition(after, grace, stays, shy = false) {
  const gaze = createGaze(after, grace); let time = -1, away = 0;
  const end = () => { time = -1; away = 0; gaze.reset(); };
  return {
    get held() { return gaze.held; }, get here() { return time >= 0; }, get time() { return time; },
    look(on, dt) {
      if (time < 0) { if (gaze.look(on, dt)) time = 0; } else { time += dt; away = on ? 0 : away + dt; if (time >= stays || (shy && away > grace)) end(); }
      return time >= 0;
    },
  };
}

// Each use of the gumball machine gets the next line; the tenth pays out.
const HANDLE = ['The gumballs have fused into one solid lump.', 'You turn the handle. Nothing.', 'You turn it again. It clicks.', 'It clicks. The lump has not moved.', 'Something behind the lump rolls over.',
  'The handle is getting warmer.', 'It clicks. Something clicks back.', 'Something wet is stuck in the chute.', 'It is almost out.', 'An eyeball drops out and rolls to your feet. It turns to look at you.'];
export function createMachine() { let turns = 0; return { get paid() { return turns >= TURNS; }, use() { return turns >= TURNS ? 'It is empty now. The handle is still warm.' : HANDLE[turns++]; } }; }

// An old shop ghost story: a late customer pays in full, and by morning the money is dead leaves.
export function createTill() {
  let presses = 0, state = 'shut', away = 0;
  return {
    get state() { return state; },
    use() {
      if (state === 'shut') { if (++presses < 3) return presses === 1 ? 'The register is empty.' : 'You press a key. The drawer rattles, but stays shut.'; state = 'cash'; return 'The drawer slides open, full of cash. The last customer paid for everything.'; }
      if (state === 'cash') { state = 'leaves'; return 'The notes crumble in your hand. They are dead leaves.'; }
      return 'Dead leaves. The last customer was not alive.';
    },
    look(on, dt) { if (state !== 'cash') return; if (on) { if (away > 1) state = 'leaves'; away = 0; } else away += dt; },
  };
}

// The returns bin: something reaches out of the slot, once.
export const REACH_TIME = 6.2;
export function createReturns() {
  let time = -1;
  return {
    get out() { return time >= 0 && time < REACH_TIME; }, get time() { return time; },
    tick(dt) { if (time >= 0) time = Math.min(REACH_TIME, time + dt); },
    use() {
      if (time < 0) { time = 0; return 'Something at the bottom of the returns bin shifts, and starts to climb.'; }
      return time < REACH_TIME ? 'It is feeling around for a tape. Or for you.' : 'The returns bin. Whatever is in there has gone quiet.';
    },
  };
}

// The hanging TV: what the broadcast really says, as in They Live. A burst of static, then the next order.
export const ORDERS = ['OBEY', 'CONSUME', 'WATCH TV', 'MARRY AND REPRODUCE', 'STAY ASLEEP', 'NO INDEPENDENT THOUGHT', 'CONFORM', 'BUY', 'SUBMIT', 'DO NOT QUESTION AUTHORITY', 'SLEEP', 'NO IMAGINATION'];
const ORDER_TIME = 2.6, BURST = 0.35;
export function createBroadcast() {
  let time = -1;
  return {
    get on() { return time >= 0; },
    // The order on screen now, or '' for static.
    get order() { return time < 0 || time % ORDER_TIME < BURST ? '' : ORDERS[Math.floor(time / ORDER_TIME) % ORDERS.length]; },
    tick(dt) { if (time >= 0) time += dt; },
    use() { time = time < 0 ? 0 : -1; return time < 0 ? 'Only static again. You know what is under it now.' : 'The static clears. This is what it was saying all along.'; },
  };
}

// The boiler in the basement: a glove with knives for fingers falls out of the grate, once.
export const FALL_TIME = 0.95;
export function createBoiler() {
  let time = -1;
  return {
    get opened() { return time >= 0; }, get time() { return time; }, get landed() { return time >= FALL_TIME; },
    tick(dt) { if (time >= 0) time = Math.min(FALL_TIME, time + dt); },
    use() {
      if (time < 0) { time = 0; return 'The grate drops open. Something falls out.'; }
      return 'The boiler is warm now. It was cold a minute ago.';
    },
  };
}

// ---------- Pictures ----------
function canvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d', { willReadFrequently: true })]; }
function texture(cv) { const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; }

const WW = 96, WH = 72;
function paintWell() {
  const [, g] = canvas(WW, WH), r = rand(1998), box = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const sky = g.createLinearGradient(0, 0, 0, 40); sky.addColorStop(0, '#6d7674'); sky.addColorStop(1, '#a9b3ae'); g.fillStyle = sky; g.fillRect(0, 0, WW, WH);
  for (let i = 0; i < 34; i++) { const x = r() * WW, h = 20 + r() * 24; box(r() < 0.5 ? '#1d2222' : '#2b3231', x, 44 - h, 1 + r() * 3, h); for (let k = 0; k < 5; k++) box('#262c2b', x - 5 + r() * 4, 44 - h + k * 5, 9, 2); }
  box('#4a5350', 0, 42, WW, 30); for (let i = 0; i < 260; i++) box(r() < 0.5 ? '#38403d' : '#66706a', r() * WW, 43 + r() * 29, 1, 1 + r() * 3);
  const ring = (y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(48, y, a, b, 0, 0, 7); g.fill(); };
  box('#8b9590', 33, 40, 30, 17); ring(57, 15, 4, '#7a847f');
  for (let y = 42; y < 60; y += 4) for (let x = 33 + (y % 8 ? 0 : 3); x < 62; x += 6) { box('#4d5653', x, y, 5, 1); box('#59635f', x, y, 1, 4); }
  ring(40, 16, 4.6, '#b9c3bd'); ring(40, 12.5, 3, '#050707');
  return g.getImageData(0, 0, WW, WH).data;
}
function paintEye() {
  const [cv, g] = canvas(64, 32), r = rand(10); g.fillStyle = '#ddd6c0'; g.fillRect(0, 0, 64, 32);
  g.strokeStyle = '#a3372c'; for (let i = 0; i < 22; i++) { let x = 48 + r() * 32, y = r() * 32; g.beginPath(); g.moveTo(x % 64, y); for (let k = 0; k < 3; k++) g.lineTo((x += (r() - 0.5) * 9) % 64, y += (r() - 0.5) * 7); g.stroke(); }
  for (const [c, q] of [['#2c3a2a', 6], ['#6f8a45', 5], ['#0a0a08', 2.6]]) { g.fillStyle = c; g.beginPath(); g.arc(16, 16, q, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.fillRect(17, 13, 2, 2); return texture(cv);
}
function paintBone() {
  const [cv, g] = canvas(16, 16), r = rand(206); g.fillStyle = '#cfc6a4'; g.fillRect(0, 0, 16, 16);
  for (let i = 0; i < 60; i++) { g.fillStyle = ['#a89c78', '#e2dbbd', '#7d7152'][i % 3]; g.fillRect(r() * 16, r() * 16, 1 + r() * 2, 1); }
  return texture(cv);
}
function paintDrawer(leaves) {
  const [cv, g] = canvas(64, 44), r = rand(leaves ? 7 : 5); g.fillStyle = '#0c0b09'; g.fillRect(0, 0, 64, 44);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = '#1d1b17'; g.fillRect(2 + i * 15.4, 2, 14, 40);
    if (!leaves) { for (let k = 0; k < 3; k++) { g.fillStyle = ['#5f7d57', '#7f9a6c', '#91a87a'][k]; g.fillRect(3 + i * 15.4 + k * 0.7, 5 + k * 2, 11, 30); } g.fillStyle = '#3f5a3c'; g.fillRect(8 + i * 15.4, 18, 5, 8); }
  }
  if (leaves) for (let i = 0; i < 46; i++) { g.save(); g.translate(4 + r() * 56, 4 + r() * 36); g.rotate(r() * 6); g.fillStyle = ['#6b3f1c', '#8a5a24', '#4a2a14', '#97702f'][i % 4]; g.beginPath(); g.ellipse(0, 0, 5, 2.4, 0, 0, 7); g.fill(); g.fillStyle = '#2c190c'; g.fillRect(-6, 0, 11, 0.8); g.restore(); }
  return texture(cv);
}

function drawOrder(g, order) {
  g.fillStyle = '#e6e6de'; g.fillRect(0, 0, WW, WH); g.fillStyle = '#0a0a0a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = order.replace('NO INDEP', 'NO\nINDEP').replace('DO NOT ', 'DO NOT\n').replace('AND REP', 'AND\nREP').split('\n').flatMap(l => (l.length > 11 ? l.split(' ') : [l])).flatMap(l => (order.length < 15 && l.length > 7 ? l.split(' ') : [l]));
  let px = 40; const font = () => { g.font = `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`; };
  for (font(); px > 8 && (lines.length * px > WH - 6 || lines.some(l => g.measureText(l).width > WW - 8)); px--, font());
  lines.forEach((l, i) => g.fillText(l, WW / 2, WH / 2 + 1 + (i - (lines.length - 1) / 2) * px));
}

// ---------- In the store ----------
// `spots` are the interact entries they belong to: { monitor, tv, gumball, register, windows: [{ note, from, to }] }.
export function createSecrets({ group, crt, tvScreen, dark, counter, gumball, bin, hd, spots, interact, play = () => {} }) {
  const mesh = (geo, map, opts) => { const m = new THREE.Mesh(geo, ps1Material(map, opts)); group.add(m); return m; };

  // The well
  const wellGaze = createApparition(WELL_AFTER, 3, WELL_STAYS), scene = paintWell(), [wellCanvas, wg] = canvas(WW, WH), wellMap = texture(wellCanvas), wellImage = wg.createImageData(WW, WH);
  const staticMap = crt.material.uniforms.map.value, screenUv = crt.geometry.attributes.uv, plainUv = screenUv.array.slice(), noise = rand(7);
  let well = 0, wellFrame = -1;
  const monitorText = spots.monitor.text;
  spots.monitor.text = () => (well > 0.6 ? 'A well, in a clearing. This is not a channel.' : monitorText);
  function drawWell(f, calm) {
    const roll = calm ? -99 : (f * 2) % 150, d = wellImage.data; // a soft band drifting down the picture
    for (let y = 0, i = 0; y < WH; y++) for (let x = 0; x < WW; x++, i += 4) {
      const n = noise(), snow = n > well * 0.93, v = 25 + noise() * 160, near = Math.abs(y - roll) < 5 ? 26 : 0;
      for (let c = 0; c < 3; c++) d[i + c] = snow ? v * (c ? 1 : 0.85) : scene[i + c] * 1.1 + near + (v - 105) * 0.16;
      d[i + 3] = 255;
    }
    wg.putImageData(wellImage, 0, 0); wellMap.needsUpdate = true;
  }

  // The hanging TV
  const broadcast = createBroadcast(), [orderCanvas, og] = canvas(WW, WH), orderMap = texture(orderCanvas), tvLook = tvScreen.material.uniforms, tvUv = tvScreen.geometry.attributes.uv, tvPlainUv = tvUv.array.slice(), tvTint = tvLook.uColor.value.clone();
  let order = '';
  spots.tv.text = () => { play('clunk'); return broadcast.use(); };

  // The eyeball
  const machine = createMachine(), R = 0.062, start = { x: gumball.x - 0.17, y: 0.74 }, rest = gumball.x - 0.52;
  const eyeball = mesh(new THREE.SphereGeometry(R, 12, 8), paintEye(), { emissive: 0.3 }); eyeball.visible = false;
  let rolling = -1; const aimAt = new THREE.Object3D();
  spots.gumball.text = () => {
    const before = machine.paid, line = machine.use(); play('clunk');
    if (!before && machine.paid) {
      rolling = 0; eyeball.visible = true;
      interact.push({ text: 'It is still warm. It follows you.', box: { min: [rest - 0.09, 0, gumball.z - 0.09], max: [rest + 0.09, 0.16, gumball.z + 0.09] } });
    }
    return line;
  };

  // The till
  const till = createTill(), cash = paintDrawer(false), leaves = paintDrawer(true), DW = 0.32, DD = 0.22;
  const drawer = new THREE.Group(); drawer.position.set(counter.x + 0.12, counter.h + 0.035, counter.z - 0.05); drawer.visible = false; group.add(drawer);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(DW, 0.055, DD), ps1Material(dark, { color: 0xb0b0a8 }));
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(DW - 0.03, DD - 0.03, 3, 3).rotateX(-Math.PI / 2).rotateY(Math.PI), ps1Material(cash, { emissive: 0.35 })); inside.position.y = 0.029; drawer.add(tray, inside);
  let slide = 0;
  spots.register.text = () => { const before = till.state, line = till.use(); if (before === 'shut') play(till.state === 'shut' ? 'clunk' : 'bell'); return line; };

  // The hand in the returns bin. It points along -x, out of the slot; a positive curl bends down.
  const returns = createReturns(), bone = ps1Material(paintBone(), { emissive: 0.08 }), slot = new THREE.Group(), wrist = new THREE.Group(), palmBones = new THREE.Group(), fingers = [];
  const stick = (parent, length, thick, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(length, thick, thick), bone); m.position.set(x - length / 2, y, z); parent.add(m); return m; };
  slot.position.set(bin.x - bin.w / 2, 0.74, bin.z); slot.visible = false; slot.add(wrist); wrist.add(palmBones); palmBones.scale.setScalar(1.35); group.add(slot);
  stick(wrist, 0.22, 0.022, 0.22, 0, -0.018); stick(wrist, 0.22, 0.017, 0.22, -0.004, 0.018); stick(palmBones, 0.026, 0.036, 0.008); // forearm, wrist
  for (const [z, size, splay, thumb] of [[-0.039, 0.8, -0.2], [-0.014, 0.98, -0.06], [0.012, 1.05, 0.05], [0.037, 0.95, 0.18], [0.026, 0.9, 0.85, true]]) {
    const palm = new THREE.Group(); palm.position.set(-0.012, 0, z * 0.45); palm.rotation.y = thumb ? splay : Math.atan2(z * 0.75, 0.09); palmBones.add(palm);
    const length = thumb ? 0.05 : 0.09; stick(palm, length, 0.011);
    let parent = palm, x = -length; const joints = [];
    for (const l of thumb ? [0.036, 0.028] : [0.046, 0.032, 0.022]) {
      const joint = new THREE.Group(); joint.position.x = x; parent.add(joint); if (!joints.length && !thumb) joint.rotation.y = splay * 0.6;
      stick(joint, 0.013, 0.0155, 0.0065); stick(joint, l * size, 0.0095, -0.004); joints.push(joint); parent = joint; x = -l * size - 0.004;
    }
    fingers.push(joints);
  }
  const ease = (t, a, b) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  spots.returns.text = () => { if (returns.time < 0) play('clunk'); return returns.use(); };
  function reach(t, eye, calm) {
    // Fingertips over the edge, a pause, the whole arm, some groping about, then back in at once.
    const tips = ease(t, 0.5, 1.5), arm = ease(t, 2.1, 3.3), gone = ease(t, 5.75, 6.05), grope = calm ? 0 : ease(t, 3.1, 3.5) * (1 - ease(t, 5.5, 5.75));
    wrist.position.x = 0.27 - (0.13 * tips + 0.31 * arm) * (1 - gone);
    const turn = Math.max(-0.4, Math.min(0.4, Math.atan2(eye.z - bin.z, slot.position.x - eye.x))) * arm * (1 - gone); // towards the visitor
    wrist.rotation.set(Math.sin(t * 2.3) * 0.16 * grope, turn + Math.sin(t * 3.1) * 0.2 * grope, -0.12 * arm * (1 - gone) + Math.sin(t * 1.9) * 0.07 * grope);
    fingers.forEach((joints, i) => { const curl = 0.12 + 0.5 * tips * (1 - arm) + grope * (0.42 + 0.42 * Math.sin(t * 5.2 - i * 0.65)); joints.forEach((j, k) => { j.rotation.z = curl * (k ? 0.95 : 0.6); }); });
  }

  // The face at the window
  const faceGaze = createApparition(FACE_AFTER, 1, FACE_STAYS, true), throughGlass = createGlass(paintZombie()), [faceCanvas, fg] = canvas(ZW, ZH), faceMap = texture(faceCanvas), faceImage = fg.createImageData(ZW, ZH);
  const FACE_W = 0.62, FACE_H = FACE_W * ZH / ZW, SILL = { top: 2.15, bottom: 0.85 };
  const face = mesh(new THREE.PlaneGeometry(FACE_W, FACE_H, 2, 3).translate(0, FACE_H / 2, 0).rotateY(Math.PI), faceMap, { emissive: 0.75 }); face.visible = false;
  let faceLevel = -1, window = null;
  for (const w of spots.windows) { const plain = w.note.text; w.note.text = () => (face.visible && faceGaze.time > 1 ? 'It has been watching you too.' : plain); }
  const paneImage = spots.glass.getContext('2d').getImageData(0, 0, spots.glass.width, spots.glass.height), GW = paneImage.width, GH = paneImage.height;
  function drawFace(level) {
    throughGlass(faceImage.data, (x, y) => { // which bit of the window is behind this pixel
      const wx = face.position.x + FACE_W * (0.5 - (x + 0.5) / ZW), wy = face.position.y + FACE_H * (1 - (y + 0.5) / ZH), u = Math.floor((window.to - wx) / (window.to - window.from) * GW), v = Math.floor((SILL.top - wy) / (SILL.top - SILL.bottom) * GH);
      if (u < 3 || u >= GW - 3 || v < 4 || v >= GH - 4 || (u >= 62 && u < 66)) return null; // the frame
      const o = (v * GW + u) * 4; return [paneImage.data[o], paneImage.data[o + 1], paneImage.data[o + 2]];
    }, level);
    fg.putImageData(faceImage, 0, 0); faceMap.needsUpdate = true;
  }

  return {
    machine, till, returns, hand: slot, wellGaze, faceGaze, eyeball, face, drawer, broadcast, get well() { return well; }, get order() { return order; },
    // `target` is what the visitor is looking at; call only while walking around.
    watch(dt, target, eye, dir) {
      wellGaze.look(target === spots.monitor, dt); till.look(target === spots.register, dt);
      const w = spots.windows.find(s => s.note === target) ?? null, ready = faceGaze.look(!!w && (!window || w === window), dt); if (w) window = w; else if (!faceGaze.held) window = null;
      if (ready && w && !face.visible && !faceGaze.time) {
        // In the pane being looked at, clear of the bar down the middle.
        const mid = (w.from + w.to) / 2, x = eye.x + dir.x / dir.z * (hd - eye.z), side = x < mid ? [w.from, mid] : [mid, w.to], pad = Math.min(0.34, (side[1] - side[0]) / 2);
        face.position.set(Math.max(side[0] + pad, Math.min(side[1] - pad, x)), 0.89, hd - 0.022);
        face.visible = true; faceLevel = -1;
      } else if (!ready) face.visible = false; // its time is up, or the visitor looked away
    },
    update(dt, t, eye, calm) {
      // Static, then hints of a picture from two thirds of the way, then the well.
      const goal = wellGaze.here ? 1 : wellGaze.held > WELL_AFTER * 0.66 ? 0.16 : 0;
      well += Math.max(-dt * 0.8, Math.min(dt * 0.6, goal - well)); if (goal === 0 && well < 0.01) well = 0;
      const map = well > 0 ? wellMap : staticMap;
      if (crt.material.uniforms.map.value !== map) { crt.material.uniforms.map.value = map; screenUv.array.set(plainUv); screenUv.needsUpdate = true; wellFrame = -1; }
      const f = calm ? Math.floor(well * 8) : Math.floor(t * 12); if (well > 0 && f !== wellFrame) { wellFrame = f; drawWell(f, calm); }

      broadcast.tick(dt);
      if (broadcast.order !== order) {
        order = broadcast.order; tvLook.map.value = order ? orderMap : staticMap;
        if (order) { drawOrder(og, order); orderMap.needsUpdate = true; tvLook.uColor.value.set(0xffffff); tvUv.array.set(tvPlainUv); tvUv.needsUpdate = true; } else tvLook.uColor.value.copy(tvTint);
      }

      if (rolling >= 0) {
        rolling = calm ? 9 : rolling + dt; const k = Math.min(1, rolling / 1.9), out = 1 - (1 - k) ** 2;
        const bounce = rolling < 0.38 ? start.y - (start.y - R) * (rolling / 0.38) ** 2 : R + Math.abs(Math.sin((rolling - 0.38) * 7)) * 0.16 * Math.max(0, 1 - (rolling - 0.38) / 0.95);
        eyeball.position.set(start.x + (rest - start.x) * out, bounce, gumball.z);
        if (k < 1) eyeball.rotation.set(0, 0, out * 9);
        else { aimAt.position.copy(eyeball.position); aimAt.lookAt(eye); eyeball.quaternion.slerp(aimAt.quaternion, calm ? 1 : Math.min(1, dt * 3)); }
      }

      if (till.state !== 'shut') {
        slide = calm ? 1 : Math.min(1, slide + dt * 3.2); drawer.visible = true; drawer.position.z = counter.z - 0.05 - 0.23 * (1 - (1 - slide) ** 3);
        inside.material.uniforms.map.value = till.state === 'cash' ? cash : leaves; spots.register.box.min[2] = counter.z - 0.39;
      }

      if (returns.time >= 0 && (returns.out || slot.visible)) {
        const before = returns.time; returns.tick(dt); slot.visible = returns.out;
        if (before < 5.8 && returns.time >= 5.8) play('clunk');
        if (slot.visible) reach(calm ? 4.5 : returns.time, eye, calm);
      }

      if (face.visible) {
        const s = faceGaze.time, level = calm ? 1 : Math.floor(Math.max(0, Math.min(1, s / 1.1, (FACE_STAYS - s) / 0.7)) * 24) / 24;
        if (level !== faceLevel) { faceLevel = level; drawFace(level); }
      }
    },
    dispose() { for (const m of [wellMap, staticMap, orderMap, cash, leaves]) m.dispose(); },
  };
}
