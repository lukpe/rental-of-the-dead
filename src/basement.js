// The room under the counter: wooden shelves, one light bulb and the films that were never put out.
import * as THREE from 'three';
import { planBasement, ROWS } from './layout.js';
import { createKit } from './kit.js';
import { rand } from './covers.js';
import { signTexture } from './textures.js';
import { createBoiler, FALL_TIME } from './secrets.js';
import { ps1Material } from './ps1.js';

const BULB = [3.5, 2.55, 1.35], CORD = 0.42;

export function buildBasement(films, tex, play = () => {}) {
  const plan = planBasement(films), kit = createKit(), { group, add, box, plane, single, note } = kit, { hw, hd, height: H } = plan.room, r = rand(77);
  const W = hw * 2, D = hd * 2;

  // Shell: damp stone, bare concrete, and the joists of the shop floor above
  add('floor', plane(W, D, 0, 0, 0, -Math.PI / 2, 0, W / 1.4, D / 1.4));
  add('planks', plane(W, D, 0, H, 0, Math.PI / 2, 0, W, D));
  for (const [w, x, z, rot] of [[W, 0, -hd, 0], [W, 0, hd, Math.PI], [D, -hw, 0, Math.PI / 2], [D, hw, 0, -Math.PI / 2]]) add('stone', plane(w, H, x, H / 2, z, 0, rot, w / 1.6, H / 1.6));
  for (let x = -hw + 0.25; x < hw; x += 0.62) box('beam', 0.1, 0.14, D, x, H - 0.07, 0);

  // Shelves knocked together from old boards. `u` runs left to right along the wall, `v` out into the room.
  for (const u of plan.units) {
    const cos = Math.cos(u.rotY), sin = Math.sin(u.rotY), turned = Math.abs(sin) > 0.5;
    const board = (w, h, d, along, y, out) => box('shelf', turned ? d : w, h, turned ? w : d, u.x + along * cos + out * sin, y, u.z - along * sin + out * cos);
    for (const e of [-1, 1]) for (const out of [-u.depth / 2 + 0.03, u.depth / 2 - 0.03]) board(0.05, 1.86 + r() * 0.07, 0.05, e * (u.width / 2 - 0.025), 0.95, out);
    for (const y of [...ROWS, 1.8]) board(u.width + 0.03 + r() * 0.05, 0.03, u.depth, (r() - 0.5) * 0.02, y - 0.016, 0);
    for (const y of [0.45, 1.25]) board(u.width, 0.06, 0.015, 0, y + r() * 0.1, -u.depth / 2 + 0.01);
  }
  for (const s of plan.signs) single(plane(s.width, 0.17, 0, 0, 0, 0, s.rotY).translate(s.x, 1.9, s.z), signTexture([s.name.toUpperCase()], { w: 150, h: 24, px: 17, bg: '#a5946a', border: '#6d6044', color: '#1c140d', face: '"Marker Felt", "Comic Sans MS"' }));
  kit.stock(plan.slots);

  // The way back up
  const l = plan.props.ladder, wood = 'shelf';
  for (const e of [-1, 1]) box(wood, 0.05, H, 0.06, l.x + e * 0.22, H / 2, l.z);
  for (let y = 0.25; y < H - 0.1; y += 0.28) box(wood, 0.42, 0.04, 0.05, l.x, y, l.z);
  box('dark', 0.72, 0.16, 0.6, l.x, H - 0.075, hd - 0.31);
  const ladder = note(l.x, H / 2, l.z, 0.6, H, 0.2, null); ladder.label = 'The ladder up'; ladder.goes = 'store';

  // Things that were left down here
  const b = plan.props.boiler;
  box('rust', b.w, 1.25, b.d, b.x, 0.72, b.z); box('dark', b.w + 0.05, 0.1, b.d + 0.05, b.x, 0.05, b.z);
  box('rust', 0.14, H - 1.3, 0.14, b.x + 0.08, (H + 1.3) / 2, b.z + 0.06); box('rust', 0.09, 0.09, D * 0.6, hw - 0.1, H - 0.22, hd - D * 0.3);
  const boiler = createBoiler(), glove = buildGlove(tex); group.add(glove); glove.visible = false;
  const front = b.z - b.d / 2, grate = new THREE.Group(); grate.position.set(b.x, 0.43, front - 0.012); group.add(grate); // hinged at the bottom
  single(plane(0.3, 0.24, b.x, 0.55, front - 0.004, 0, Math.PI), tex.white, { color: 0x050302 });
  grate.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.02).translate(0, 0.125, 0), ps1Material(tex.drain, { color: 0xd0c8b8 })));
  const from = { y: 0.55, z: b.z - b.d / 2 - 0.05 }, rest = { x: b.x - 0.06, z: b.z - b.d / 2 - 0.42 };
  note(b.x, 0.7, b.z, b.w, 1.4, b.d, () => { if (!boiler.opened) play('clunk'); return boiler.use(); });
  const c = plan.props.crates;
  box('carton', 0.5, 0.42, 0.46, c.x, 0.21, c.z, { fit: true }); box('carton', 0.4, 0.3, 0.38, c.x - 0.03, 0.57, c.z + 0.02, { fit: true, rotY: 0.22 });
  for (let i = 0; i < 4; i++) box('dark', 0.2, 0.032, 0.12, c.x, 0.74 + i * 0.033, c.z, { rotY: (r() - 0.5) * 0.9 });
  note(c.x, 0.44, c.z, c.w, 0.9, c.d, 'Tapes that customers brought back and asked never to see again.');
  single(plane(0.44, 0.44, 0.15, 0.006, 0.25, -Math.PI / 2, 0), tex.drain);
  note(0.15, 0.01, 0.25, 0.44, 0.04, 0.44, 'A drain. The water in it is moving.');
  kit.finish({ floor: [tex.concrete], planks: [tex.wood, { color: 0x9a8f86 }], stone: [tex.stone], beam: [tex.wood, { color: 0xb0a090 }], shelf: [tex.wood, { color: 0xffe2c0 }], dark: [tex.dark], rust: [tex.metal, { color: 0xc06a50 }], carton: [tex.carton] });

  // One bulb on a wire. It is the only light in the room.
  const lamp = new THREE.Group(); lamp.position.set(plan.bulb.x, H, plan.bulb.z); group.add(lamp);
  const part = (geo, map, y, opts) => { const m = new THREE.Mesh(geo, ps1Material(map, opts)); m.position.y = y; lamp.add(m); return m; };
  part(new THREE.BoxGeometry(0.014, CORD, 0.014), tex.dark, -CORD / 2); part(new THREE.CylinderGeometry(0.025, 0.03, 0.07, 6), tex.dark, -CORD);
  const glass = part(new THREE.SphereGeometry(0.05, 7, 5), tex.white, -CORD - 0.07, { emissive: 1 });
  const light = { x: plan.bulb.x, y: H - CORD - 0.07, z: plan.bulb.z, color: BULB, level: 1 };
  const slots = plan.slots;

  return {
    ...plan, slots, picks: [], group, interact: kit.interact, markSeen: kit.markSeen, hover: kit.hover, lights: [light], films, title: 'the basement',
    air: { ambient: 0x070605, fog: 0x050403, density: 0.13, flash: 0 },
    boiler, glove,
    update(t, eye, calm, dt = 0) {
      if (boiler.opened && !(glove.visible && boiler.landed)) {
        const before = boiler.time; boiler.tick(calm ? FALL_TIME : dt); glove.visible = true;
        const k = boiler.time, hit = 0.42, fall = Math.min(1, k / hit), out = Math.min(1, k / 0.8);
        const hop = k > hit ? Math.sin(Math.min(1, (k - hit) / (FALL_TIME - hit)) * Math.PI) * 0.09 : 0;
        glove.position.set(b.x + (rest.x - b.x) * out, GLOVE_Y + (from.y - GLOVE_Y) * (1 - fall * fall) + hop, from.z + (rest.z - from.z) * out);
        grate.rotation.x = -Math.min(1, k / 0.22) * 2.5;
        glove.rotation.set((1 - fall) * 1.9 - hop * 3, 0.45 * out, hop * 4);
        if (before < hit && k >= hit) play('blades');
        if (boiler.landed) note(rest.x - 0.05, 0.06, rest.z - 0.12, 0.44, 0.14, 0.62, 'A leather glove with a knife on every finger. Whatever you do, don\'t fall asleep.');
      }
      const a = calm ? 0 : 0.16 * Math.sin(t * 1.15) + 0.03 * Math.sin(t * 2.9), b2 = calm ? 0 : 0.07 * Math.sin(t * 0.93 + 1);
      lamp.rotation.set(b2, 0, a);
      const reach = CORD + 0.07; light.x = plan.bulb.x + Math.sin(a) * reach; light.y = H - Math.cos(a) * reach; light.z = plan.bulb.z - Math.sin(b2) * reach;
      // Now and then the current sags, slowly; never a strobe.
      const n = Math.sin(t * 0.61) + Math.sin(t * 1.07 + 2) + Math.sin(t * 0.37 + 4); light.level = calm ? 1 : 1 - 0.55 * Math.min(1, Math.max(0, (n - 2) * 1.6));
      glass.material.uniforms.uColor.value.setRGB(1, 0.86, 0.55).multiplyScalar(0.35 + 0.65 * light.level);
    },
  };
}

// A worn work glove, palm down, fingers along -z: leather, riveted plates and four blades.
const GLOVE_Y = 0.03;
function buildGlove(tex) {
  const glove = new THREE.Group(), leather = ps1Material(tex.carton, { color: 0xc07040, emissive: 0.4 }), plate = ps1Material(tex.metal, { color: 0xffe0b0, emissive: 0.4 }), steel = ps1Material(tex.white, { color: 0xc8c6b8, emissive: 0.5 });
  const part = (geo, material, x, y, z, turn = 0, parent = glove) => { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.rotation.y = turn; parent.add(m); return m; }, block = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  part(block(0.1, 0.034, 0.1), leather, 0, 0, 0); part(block(0.084, 0.036, 0.075), leather, 0, 0, 0.085); part(block(0.104, 0.04, 0.02), leather, 0, 0, 0.125);
  part(block(0.07, 0.008, 0.055), plate, 0, 0.021, -0.005); part(block(0.024, 0.026, 0.075), leather, -0.066, -0.002, -0.012, 0.75);
  [[-0.039, 0.92, 0.2], [-0.013, 1.05, 0.06], [0.013, 1, -0.07], [0.039, 0.82, -0.22]].forEach(([x, size, turn]) => {
    const finger = part(block(0.022, 0.026, 0.075 * size), leather, x + -Math.sin(turn) * 0.04, 0, -0.05 - 0.035 * size, turn);
    part(block(0.024, 0.007, 0.045), plate, 0, 0.017, -0.012, 0, finger);
    part(new THREE.ConeGeometry(0.014, 0.17 * size, 4).rotateX(-Math.PI / 2).scale(1, 0.4, 1), steel, 0, 0.012, -0.035 - 0.085 * size, 0, finger);
  });
  glove.scale.setScalar(1.75); return glove;
}
