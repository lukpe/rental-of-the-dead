// Builds the three.js scene from a store plan (see layout.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planStore, BOX, PITCH, ROWS, UNIT_H, ROOM_H } from './layout.js';
import { coverAtlas, ATLAS_CAPACITY } from './posters.js';
import { assignDesigns, rand } from './covers.js';
import { textures, signTexture } from './textures.js';
import { createSecrets } from './secrets.js';
import { ps1Material, setLights, MAX_LIGHTS } from './ps1.js';

const SEG = 0.45; // big surfaces are tessellated for vertex lighting and to tame affine warp
const segs = v => Math.max(1, Math.ceil(v / SEG));

export function buildStore(films, { play } = {}) {
  assignDesigns(films);
  const plan = planStore(films);
  const { room, props } = plan;
  const { hw, hd } = room;
  const group = new THREE.Group();
  const tex = textures();
  const batches = new Map();
  const interact = []; // { box, text }, where text may be a function
  const add = (key, geo) => { if (!batches.has(key)) batches.set(key, []); batches.get(key).push(geo); };

  // Box with world-scaled UVs (`fit` keeps 0–1 per face).
  function box(key, w, h, d, x, y, z, { density = 1, fit = false, rotY = 0 } = {}) {
    const geo = new THREE.BoxGeometry(w, h, d, segs(w), segs(h), segs(d));
    if (rotY) geo.rotateY(rotY);
    geo.translate(x, y, z);
    if (!fit) {
      const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
        if (ay > 0.5) uv.setXY(i, p.getX(i) * density, p.getZ(i) * density);
        else uv.setXY(i, (ax > 0.5 ? p.getZ(i) : p.getX(i)) * density, p.getY(i) * density);
      }
    }
    add(key, geo);
  }
  function plane(w, h, x, y, z, rotX, rotY, uScale = 1, vScale = 1) {
    const geo = new THREE.PlaneGeometry(w, h, segs(w), segs(h));
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
    geo.rotateX(rotX); geo.rotateY(rotY); geo.translate(x, y, z); return geo;
  }
  const single = (geo, map, opts) => { const m = new THREE.Mesh(geo, ps1Material(map, opts)); group.add(m); return m; };
  const note = (x, y, z, w, h, d, text) => { const n = { text, box: { min: [x - w / 2, y - h / 2, z - d / 2], max: [x + w / 2, y + h / 2, z + d / 2] } }; interact.push(n); return n; };
  const spots = { windows: [] }; // where the easter eggs are

  // ---------- Shell ----------
  const { width: W, depth: D } = room, H = ROOM_H;
  add('carpet', plane(W, D, 0, 0, 0, -Math.PI / 2, 0, W, D));
  add('ceiling', plane(W, D, 0, H, 0, Math.PI / 2, 0, W / 1.2, D / 1.2));
  add('wall', plane(W, H, 0, H / 2, -hd, 0, 0, W / H, 1));
  add('wall', plane(W, H, 0, H / 2, hd, 0, Math.PI, W / H, 1));
  add('wall', plane(D, H, -hw, H / 2, 0, 0, Math.PI / 2, D / H, 1));
  add('wall', plane(D, H, hw, H / 2, 0, 0, -Math.PI / 2, D / H, 1));

  // ---------- Shelving ----------
  for (const u of plan.units) {
    const core = u.wall ? 0.05 : 0.08, cx = u.wall ? Math.sign(u.x) * (hw - core / 2) : u.x;
    box('dark', core, UNIT_H, u.length, cx, UNIT_H / 2, u.z);
    box('metal', u.depth, 0.16, u.length, u.x, 0.08, u.z);
    for (const y of ROWS) box('metal', u.depth, 0.025, u.length, u.x, y - 0.013, u.z);
    box('metal', u.depth, 0.04, u.length, u.x, UNIT_H, u.z);
    for (const e of [-1, 1]) box('metal', u.depth, UNIT_H, 0.03, u.x, UNIT_H / 2, u.z + e * (u.length / 2 - 0.015));
    if (!u.wall) box('dark', 0.56, 0.95, 0.03, u.x, 1.16, room.zS + 0.012);
  }
  for (const d of plan.dividers) box('metal', 0.2, UNIT_H, 0.022, d.x - d.s * 0.1, UNIT_H / 2, d.z);
  for (const s of plan.signs) {
    const label = signTexture([s.name], { w: Math.round(s.width * 130), px: 21, color: s.newest ? '#ffa24a' : '#86cf93' });
    single(plane(s.width, 0.2, s.x + s.s * 0.012, UNIT_H + 0.12, s.z, 0, s.s * Math.PI / 2), label, { emissive: 0.35 });
    if (s.newest && s.first) {
      single(plane(s.width, 0.22, s.x + s.s * 0.012, UNIT_H + 0.34, s.z, 0, s.s * Math.PI / 2),
        signTexture(['NEW RELEASES'], { w: Math.round(s.width * 130), h: 34, bg: '#5c1f10', color: '#ffc27a', px: 17 }), { emissive: 0.55 });
    }
  }

  // ---------- Films: one instanced mesh per atlas ----------
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const filmMeshes = [], SHELVED = new THREE.Color(1, 1, 1), SEEN = new THREE.Color(0.3, 0.32, 0.34);
  for (let i = 0; i < plan.slots.length; i += ATLAS_CAPACITY) {
    const part = plan.slots.slice(i, i + ATLAS_CAPACITY);
    const { texture, cells } = coverAtlas(part.map(s => s.film));
    const geo = new THREE.BoxGeometry(BOX.w, BOX.h, BOX.d);
    for (let k = 0; k < 16; k++) geo.attributes.uv.setX(k, 0.015); // sides smear the cover edge
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells.flat()), 4));
    const mesh = new THREE.InstancedMesh(geo, ps1Material(texture, { atlas: true }), part.length);
    part.forEach((s, k) => {
      mesh.setMatrixAt(k, m4.compose(v.set(s.x, s.y, s.z), q.setFromAxisAngle(up, s.rotY), sc.set(s.scale, s.scale, s.scale === 1 ? 1 : 0.6)));
      mesh.setColorAt(k, SHELVED); s.mesh = mesh; s.index = k;
    });
    mesh.frustumCulled = false; group.add(mesh); filmMeshes.push(mesh);
  }

  // ---------- Unlabelled tapes, spine out, wherever a shelf would be empty ----------
  const r = rand(4242), tapes = [], N = 6, tw = PITCH / N;
  for (const f of plan.fillers) {
    if (r() < 0.07) continue; // the odd gap
    for (let i = 0; i < N; i++) {
      if (r() < 0.06) continue;
      const h = BOX.h * (0.84 + r() * 0.14);
      tapes.push({ x: f.x - f.s * 0.03, y: f.y - BOX.h / 2 + h / 2, z: f.z + (i - (N - 1) / 2) * tw, h, rotY: f.rotY, shade: r() });
    }
    interact.push({ box: f.box, text: 'Unlabelled tapes. The writing on the spines has worn away.' });
  }
  if (tapes.length) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(tw * 0.9, 1, 0.11), ps1Material(tex.tape), tapes.length), c = new THREE.Color();
    tapes.forEach((t, i) => {
      mesh.setMatrixAt(i, m4.compose(v.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.rotY), sc.set(1, t.h, 1)));
      mesh.setColorAt(i, c.setHSL([0.02, 0.1, 0.35, 0.58, 0.75][Math.floor(t.shade * 5)], 0.25, 0.2 + ((t.shade * 37) % 1) * 0.22));
    });
    mesh.frustumCulled = false; group.add(mesh);
  }

  // ---------- Props ----------
  const c = props.counter;
  box('wood', c.w, c.h - 0.05, c.d, c.x, (c.h - 0.05) / 2, c.z); box('dark', c.w + 0.06, 0.05, c.d + 0.06, c.x, c.h - 0.025, c.z);
  box('plastic', 0.44, 0.36, 0.38, c.x - 0.5, c.h + 0.19, c.z, { fit: true });
  box('plastic', 0.36, 0.14, 0.34, c.x + 0.12, c.h + 0.07, c.z, { fit: true }); box('dark', 0.3, 0.1, 0.06, c.x + 0.12, c.h + 0.19, c.z + 0.06);
  for (let i = 0; i < 5; i++) box('tapeStack', 0.2, 0.032, 0.12, c.x + 0.6 + (r() - 0.5) * 0.04, c.h + 0.016 + i * 0.033, c.z, { rotY: (r() - 0.5) * 0.5 });
  const crt = single(plane(0.34, 0.26, c.x - 0.5, c.h + 0.2, c.z - 0.196, 0, Math.PI), tex.static, { emissive: 1, color: 0x8fa8a0 });
  single(plane(1.0, 0.26, c.x, 0.62, c.z - c.d / 2 - 0.006, 0, Math.PI), signTexture(['BE KIND, REWIND'], { w: 128, px: 15, bg: '#2a1a12', color: '#c9b078' }));
  spots.monitor = note(c.x - 0.5, c.h + 0.19, c.z, 0.44, 0.38, 0.4, 'The monitor is on. There is only static.');
  spots.register = note(c.x + 0.12, c.h + 0.12, c.z, 0.36, 0.24, 0.34, 'The register is empty.');
  note(c.x + 0.6, c.h + 0.09, c.z, 0.24, 0.18, 0.2, 'Returned tapes. None of them were rewound.');
  note(c.x, c.h / 2, c.z, c.w, c.h, c.d, 'The counter is thick with dust. Nobody has worked here for a long time.');

  const b = props.bin;
  box('metal', b.w, b.h, b.d, b.x, b.h / 2, b.z); box('dark', 0.03, 0.09, 0.36, b.x - b.w / 2 - 0.005, 0.74, b.z);
  single(plane(0.4, 0.13, b.x - b.w / 2 - 0.012, 0.56, b.z, 0, -Math.PI / 2), signTexture(['RETURNS'], { w: 64, h: 20, px: 13, bg: '#20342b' }));
  spots.returns = note(b.x, b.h / 2, b.z, b.w, b.h, b.d, 'The returns bin.');

  const st = props.standee;
  single(plane(st.d, st.h, st.x, st.h / 2, st.z, 0, -Math.PI / 2), tex.standee, { side: THREE.DoubleSide });
  note(st.x, st.h / 2, st.z, 0.1, st.h, st.d, 'A cardboard promo figure. The face has been scratched out.');

  const gb = props.gumball;
  box('dark', 0.26, 0.05, 0.26, gb.x, 0.025, gb.z); box('metal', 0.07, 0.7, 0.07, gb.x, 0.38, gb.z);
  box('rust', 0.24, 0.2, 0.24, gb.x, 0.8, gb.z); box('gumballs', 0.26, 0.26, 0.26, gb.x, 1.03, gb.z, { fit: true }); box('rust', 0.16, 0.05, 0.16, gb.x, 1.185, gb.z);
  spots.gumball = note(gb.x, 0.6, gb.z, 0.3, 1.2, 0.3, 'The gumballs have fused into one solid lump.');

  const ct = props.cartons;
  box('carton', 0.48, 0.4, 0.48, ct.x, 0.2, ct.z, { fit: true }); box('carton', 0.4, 0.32, 0.4, ct.x - 0.02, 0.56, ct.z + 0.01, { fit: true, rotY: 0.25 });
  box('carton', 0.28, 0.22, 0.3, ct.x, 0.83, ct.z, { fit: true, rotY: -0.2 });
  note(ct.x, 0.47, ct.z, 0.5, 0.95, 0.5, 'Boxes of old stock. The bottom one is damp.');

  // Wall-mounted TV in the back corner
  const tv = { x: hw - 0.36, y: 2.06, z: -hd + 0.28 };
  box('dark', 0.5, 0.42, 0.42, tv.x, tv.y, tv.z); box('metal', 0.05, 0.05, 0.3, tv.x, tv.y - 0.24, tv.z - 0.12);
  const tvScreen = single(plane(0.4, 0.3, tv.x, tv.y, tv.z + 0.215, 0, 0), tex.static, { emissive: 1, color: 0x7d98a0 });

  const neon = single(plane(1.36, 0.27, plan.spawn.x, 1.98, -hd + 0.02, 0, 0), signTexture(['RENTAL OF THE DEAD'], { w: 256, h: 40, px: 27, bg: '#0b0f0d', color: '#5bf08c' }), { emissive: 1 });

  // Storefront
  const dx = plan.spawn.x, dw = 0.95;
  single(plane(dw, 2.1, dx, 1.05, hd - 0.015, 0, Math.PI), tex.door, { emissive: 0.25 });
  note(dx, 1.05, hd, dw, 2.1, 0.1, 'The door will not open. There is only fog outside.');
  for (const [a, e] of [[-hw + 0.2, dx - dw / 2 - 0.15], [dx + dw / 2 + 0.15, hw - 0.2]]) {
    if (e - a < 0.5) continue;
    single(plane(e - a, 1.3, (a + e) / 2, 1.5, hd - 0.015, 0, Math.PI), tex.window, { emissive: 0.75 });
    spots.windows.push({ from: a, to: e, note: note((a + e) / 2, 1.5, hd, e - a, 1.3, 0.06, 'Fog. You cannot see the other side of the street.') });
  }
  single(plane(0.5, 0.17, dx, 2.27, hd - 0.02, 0, Math.PI), signTexture(['EXIT'], { w: 64, h: 22, px: 17, bg: '#3a0d08', color: '#ff5a3c' }), { emissive: 0.9 });
  single(plane(0.13, 0.13, -hw + 0.012, 1.45, hd - 0.75, 0, Math.PI / 2), tex.white, { emissive: 1, color: 0xb01212 });
  note(-hw, 1.45, hd - 0.75, 0.06, 0.2, 0.2, 'A small red square. Looking at it makes your head hurt.');

  // ---------- Merge static geometry: one draw call per material ----------
  const mats = {
    carpet: [tex.carpet], ceiling: [tex.ceiling], wall: [tex.wall], metal: [tex.metal], dark: [tex.dark], wood: [tex.wood], carton: [tex.carton],
    plastic: [tex.plastic], gumballs: [tex.gumballs], rust: [tex.metal, { color: 0xc06a50 }], tapeStack: [tex.dark, { color: 0xffffff }],
  };
  for (const [key, list] of batches) { group.add(new THREE.Mesh(mergeGeometries(list), ps1Material(...mats[key]))); list.forEach(g => g.dispose()); }

  // ---------- Lights ----------
  const lights = [], tubeGeo = new THREE.BoxGeometry(0.16, 0.05, 1.0);
  const tube = (x, z, mode) => {
    const mesh = new THREE.Mesh(tubeGeo, ps1Material(tex.white, { emissive: 1 })); mesh.position.set(x, H - 0.04, z); group.add(mesh);
    lights.push({ x, y: H - 0.25, z, color: [0.74, 0.86, 0.62], mode, mesh, phase: r() * 100, level: 1 });
  };
  const modes = ['steady', 'dead', 'flicker', 'steady', 'steady', 'dead'];
  plan.aisles.forEach((x, i) => [0.2, 0.8].forEach((t, k) => tube(x, room.zN + room.run * t, modes[(i * 2 + k) % modes.length])));
  tube(dx, hd - 1.35, 'flicker');
  lights.push({ x: tv.x - 0.1, y: 1.9, z: tv.z + 0.6, color: [0.2, 0.32, 0.38], mode: 'tv', phase: 0 });
  lights.push({ x: c.x - 0.5, y: 1.25, z: c.z - 0.5, color: [0.16, 0.24, 0.22], mode: 'tv', phase: 40 });
  lights.push({ x: plan.spawn.x, y: 2.0, z: -hd + 0.5, color: [0.08, 0.5, 0.2], mode: 'neon', phase: 7, mesh: neon });
  for (const x of [-hw * 0.6, hw * 0.6]) lights.push({ x, y: 1.6, z: hd - 0.3, color: [0.26, 0.3, 0.29], mode: 'steady' });

  // Slow, irregular failing-tube pattern; deliberately no fast full-screen strobe.
  const level = (l, t) => {
    if (l.mode === 'dead') return 0.05;
    const n = Math.sin(t * 2.3 + l.phase) + Math.sin(t * 3.7 + l.phase * 2.1) + Math.sin(t * 0.9 + l.phase);
    if (l.mode === 'flicker') return n > 1.4 ? 0.12 : n > 1.1 ? 0.5 : 0.9;
    if (l.mode === 'neon') return n > 2.1 ? 0.3 : 1;
    if (l.mode === 'tv') return 0.85 + 0.15 * Math.sin(t * 5 + l.phase);
    return 1;
  };
  let staticFrame = -1, hovered = null;
  const secrets = createSecrets({ group, crt, dark: tex.dark, counter: c, gumball: gb, bin: b, hd, spots, interact, play });

  return {
    ...plan, group, interact, secrets,
    update(t, eye, calm, dt = 0) {
      secrets.update(dt, t, eye, calm);
      for (const l of lights) {
        l.level = level(l, calm ? 0 : t);
        if (l.mesh) l.mesh.material.uniforms.uColor.value.setScalar(l.mode === 'neon' ? 0.25 + 0.75 * l.level : 0.12 + 0.8 * l.level);
      }
      setLights(lights.length <= MAX_LIGHTS ? lights
        : [...lights].sort((p, k) => Math.hypot(p.x - eye.x, p.z - eye.z) - Math.hypot(k.x - eye.x, k.z - eye.z)));
      const f = calm ? 0 : Math.floor(t * 12);
      if (f !== staticFrame) {
        staticFrame = f;
        for (const s of secrets.well > 0 ? [tvScreen] : [crt, tvScreen]) {
          const uv = s.geometry.attributes.uv, ox = (f * 0.37) % 1, oy = (f * 0.61) % 1;
          s.userData.uv ??= uv.array.slice();
          for (let i = 0; i < uv.count; i++) uv.setXY(i, s.userData.uv[i * 2] + ox, s.userData.uv[i * 2 + 1] + oy);
          uv.needsUpdate = true;
        }
      }
    },
    // Tapes marked as seen go dark on the shelf.
    markSeen(seen) {
      for (const s of plan.slots) s.mesh.setColorAt(s.index, seen.has(s.film.id) ? SEEN : SHELVED);
      for (const m of filmMeshes) m.instanceColor.needsUpdate = true;
    },
    hover(slot) {
      if (slot === hovered) return; hovered = slot;
      for (const m of filmMeshes) m.material.uniforms.uHover.value = slot?.mesh === m ? slot.index : -1;
    },
    dispose() {
      secrets.dispose();
      group.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); o.material.uniforms.map.value.dispose(); o.material.dispose(); if (o.isInstancedMesh) o.dispose(); });
    },
  };
}
