// Pure store layout: no three.js, so it can be tested in node.
// The room is sized from the film list. Decades flow along the shelf faces like text,
// snaking up one side of an aisle and back down the other.
export const BOX = { w: 0.21, h: 0.31, d: 0.045 };
export const PITCH = 0.235;
export const ROWS = [0.2, 0.6, 1.0, 1.4];
export const UNIT_H = 1.82;
export const ROOM_H = 2.5;
export const RADIUS = 0.24;
export const EYE = 1.5;

const DIVIDER = 0.07, WALL_D = 0.3, GONDOLA_D = 0.62, AISLE = 1.45;
const BACK_LANE = 1.25, FRONT = 2.7, MIN_COLS = 3, MAX_COLS = 10, MIN_RUN = 2.4;
const sectionWidth = cols => cols * PITCH + DIVIDER;

function makeSections(films) {
  const groups = new Map();
  for (const f of films) { if (!groups.has(f.section)) groups.set(f.section, []); groups.get(f.section).push(f); }
  const out = [], cap = MAX_COLS * ROWS.length;
  for (const [name, list] of groups) {
    for (let i = 0; i < list.length; i += cap) {
      const part = list.slice(i, i + cap);
      const cols = Math.max(MIN_COLS, Math.ceil(part.length / ROWS.length));
      out.push({ name, films: part, cols, width: sectionWidth(cols), first: i === 0, total: list.length });
    }
  }
  return out;
}

// Fill faces in order; null if the sections do not fit.
function pack(sections, faceCount, run) {
  const faces = [[]]; let used = 0;
  for (const s of sections) {
    if (used + s.width > run + 1e-6) { faces.push([]); used = 0; }
    faces[faces.length - 1].push(s); used += s.width;
  }
  if (faces.length > faceCount) return null;
  while (faces.length < faceCount) faces.push([]);
  return faces;
}

function choosePlan(sections) {
  let best = null;
  const start = Math.max(MIN_RUN, ...sections.map(s => s.width));
  for (let gondolas = 1; gondolas <= 14; gondolas++) {
    let run = start, faces;
    while (!(faces = pack(sections, 2 * gondolas + 2, run))) run += 0.05;
    const width = 2 * WALL_D + (gondolas + 1) * AISLE + gondolas * GONDOLA_D;
    const depth = BACK_LANE + run + FRONT;
    const cost = width * depth * (1 + Math.abs(Math.log(width / depth)));
    if (!best || cost < best.cost) best = { gondolas, run, faces, width, depth, cost };
  }
  return best;
}

const aabb = (x, y, z, w, h, d) => ({ min: [x - w / 2, y - h / 2, z - d / 2], max: [x + w / 2, y + h / 2, z + d / 2] });

export function planStore(films) {
  const { gondolas, run, faces, width, depth } = choosePlan(makeSections(films));
  const hw = width / 2, hd = depth / 2;
  const zN = -hd + BACK_LANE, zS = zN + run, zMid = (zN + zS) / 2;
  const room = { width, depth, hw, hd, zN, zS, zMid, run };

  // Shelving units. `core` is the solid back panel, `faces` point into the aisles (s = x normal).
  const units = [], faceDefs = [];
  const addUnit = (x, d, normals) => {
    units.push({ x, z: zMid, depth: d, length: run, wall: normals.length === 1 });
    for (const s of normals) faceDefs.push({ s, x: x + s * d / 2 });
  };
  addUnit(-hw + WALL_D / 2, WALL_D, [1]);
  const aisles = [];
  for (let g = 0; g <= gondolas; g++) {
    const left = -hw + WALL_D + g * (AISLE + GONDOLA_D);
    aisles.push(left + AISLE / 2);
    if (g < gondolas) addUnit(left + AISLE + GONDOLA_D / 2, GONDOLA_D, [-1, 1]);
  }
  addUnit(hw - WALL_D / 2, WALL_D, [-1]);

  const slots = [], fillers = [], signs = [], dividers = [], places = [];
  const lastSection = films[films.length - 1].section;
  faceDefs.forEach((face, fi) => {
    const { s } = face;
    const at = u => (s > 0 ? zS - u : zN + u); // u runs left → right as the visitor sees it
    const sx = face.x - s * (BOX.d / 2 + 0.02);
    const place = (u, row, film) => {
      const y = ROWS[row] + BOX.h / 2;
      const slot = { x: sx, y, z: at(u), s, rotY: s * Math.PI / 2, scale: 1, film, box: aabb(sx, y, at(u), BOX.d, BOX.h, PITCH) };
      (film ? slots : fillers).push(slot);
    };
    const content = faces[fi].reduce((sum, sec) => sum + sec.width, 0);
    const spareCols = Math.floor((run - content - DIVIDER) / PITCH);
    const spare = Math.max(0, spareCols) * PITCH;
    let u = (run - content - spare) / 2; // centre the sub-pitch remainder
    for (const sec of faces[fi]) {
      const u0 = u + DIVIDER / 2;
      dividers.push({ x: face.x, z: at(u), s });
      for (let c = 0; c < sec.cols; c++) {
        for (let r = 0; r < ROWS.length; r++) {
          // Top shelf first, reading left to right.
          place(u0 + (c + 0.5) * PITCH, ROWS.length - 1 - r, sec.films[r * sec.cols + c] ?? null);
        }
      }
      const mid = u + sec.width / 2;
      signs.push({ x: face.x, z: at(mid), s, width: sec.width - 0.06, name: sec.name, first: sec.first, newest: sec.name === lastSection });
      if (sec.first) {
        places.push({ name: sec.name, count: sec.total, x: face.x + s * 1.0, z: at(mid), yaw: s * Math.PI / 2 });
      }
      u += sec.width;
    }
    dividers.push({ x: face.x, z: at(u), s });
    for (let c = 0; c < spareCols; c++) for (let r = 0; r < ROWS.length; r++) place(u + DIVIDER / 2 + (c + 0.5) * PITCH, r, null);
  });

  // Framed covers of the best rated on the gondola ends and the back wall.
  const best = [...films].sort((a, b) => (b.reach ?? 0) - (a.reach ?? 0));
  const seen = new Set();
  const queue = best.filter(f => { const k = f.name + f.year; if (seen.has(k)) return false; seen.add(k); return true; });
  const picks = [];
  const addPick = (x, y, z, scale) => {
    const film = queue.shift(); if (!film) return;
    const p = { x, y, z, s: 0, rotY: 0, scale, film, box: aabb(x, y, z, BOX.w * scale, BOX.h * scale, 0.06) };
    slots.push(p); picks.push(p);
  };
  for (const u of units) if (!u.wall) addPick(u.x, 1.16, zS + 0.05, 2.3);
  for (const x of aisles) for (const o of [-0.36, 0.36]) addPick(x + o, 1.35, -hd + 0.03, 2.2);

  const props = {
    counter: { x: -hw + 0.95, z: hd - 1.1, w: 1.7, d: 0.55, h: 1.0 },
    bin: { x: hw - 0.32, z: hd - 0.36, w: 0.5, d: 0.5, h: 0.95 },
    standee: { x: hw - 0.14, z: hd - 1.2, w: 0.2, d: 0.62, h: 1.75 },
    gumball: { x: hw - 0.24, z: hd - 2.1, w: 0.32, d: 0.32, h: 1.2 },
    cartons: { x: -hw + 0.27, z: -hd + 0.27, w: 0.5, d: 0.5, h: 0.95 },
  };
  // Behind the counter, against the front wall
  const hatch = { x: props.counter.x, z: hd - 0.36, w: 0.72, d: 0.56 };
  const spawn = { x: aisles[Math.floor(aisles.length / 2)], z: hd - 0.55, yaw: 0 };

  const colliders = [
    ...units.map(u => ({ minX: u.x - u.depth / 2, maxX: u.x + u.depth / 2, minZ: zN - 0.03, maxZ: zS + 0.08 })),
    ...Object.values(props).map(p => ({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2 })),
  ];
  // Solid things a sight line cannot pass through.
  const blockers = [
    ...units.map(u => aabb(u.x, UNIT_H / 2, zMid, u.depth - 2 * BOX.d - 0.1, UNIT_H, run)),
    ...Object.values(props).map(p => aabb(p.x, p.h / 2, p.z, p.w, p.h, p.d)),
  ];
  return { room, units, aisles, slots, fillers, signs, dividers, places, picks, props, hatch, spawn, colliders, blockers };
}

// The basement: a wall of wooden shelves for each `shelf` name, on the left, ahead and on the right.
const WOOD_D = 0.26, CORNER = 0.12, MID = 0.1, POST = 0.1, SOUTH = 1.45;
export function planBasement(films) {
  const names = [...new Set(films.map(f => f.shelf))].sort(), walls = [0, 1, 2].map(k => films.filter(f => Math.min(names.indexOf(f.shelf), 2) === k));
  const cols = Math.max(3, Math.ceil(Math.max(...walls.map(w => w.length)) / ROWS.length / 2)), width = cols * PITCH + POST, run = 2 * width + MID;
  const hw = run / 2 + WOOD_D + CORNER, hd = (WOOD_D + CORNER + run + SOUTH) / 2, zMid = -hd + WOOD_D + CORNER + run / 2;
  const room = { width: 2 * hw, depth: 2 * hd, hw, hd, height: 2.2 };
  const units = [], slots = [], signs = [];
  [[-hw, zMid, Math.PI / 2], [0, -hd, 0], [hw, zMid, -Math.PI / 2]].forEach(([wx, wz, rotY], k) => {
    const nx = Math.round(Math.sin(rotY)), nz = Math.round(Math.cos(rotY)); // out of the wall; left to right is (nz, -nx)
    const at = (u, out) => ({ x: wx + nx * out + nz * u, z: wz + nz * out - nx * u });
    for (const e of [-1, 1]) units.push({ ...at(e * (width + MID) / 2, WOOD_D / 2), rotY, width, depth: WOOD_D });
    walls[k].forEach((film, i) => {
      const c = i % (2 * cols), right = c >= cols, u = (right ? 1 : -1) * (width + MID) / 2 + (c % cols - (cols - 1) / 2) * PITCH;
      const p = at(u, WOOD_D - BOX.d / 2 - 0.02), y = ROWS[ROWS.length - 1 - Math.floor(i / (2 * cols))] + BOX.h / 2;
      slots.push({ ...p, y, s: nx, rotY, scale: 1, film, box: aabb(p.x, y, p.z, nx ? BOX.d : PITCH, BOX.h, nx ? PITCH : BOX.d) });
    });
    if (walls[k].length) signs.push({ ...at(0, WOOD_D + 0.01), rotY, width: 1.05, name: names[k] });
  });
  const props = {
    ladder: { x: 0, z: hd - 0.12, w: 0.5, d: 0.1, h: 2.2 },
    boiler: { x: hw - 0.42, z: hd - 0.4, w: 0.6, d: 0.6, h: 1.4 },
    crates: { x: -hw + 0.4, z: hd - 0.36, w: 0.54, d: 0.5, h: 0.9 },
  };
  const colliders = [...units.map(u => { const w = u.rotY ? u.depth : u.width + MID, d = u.rotY ? u.width + MID : u.depth; return { minX: u.x - w / 2, maxX: u.x + w / 2, minZ: u.z - d / 2, maxZ: u.z + d / 2 }; }),
    ...Object.values(props).map(p => ({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2 }))];
  const blockers = [props.boiler, props.crates].map(p => aabb(p.x, p.h / 2, p.z, p.w - 0.06, p.h - 0.06, p.d - 0.06));
  return { room, units, slots, signs, props, colliders, blockers, bulb: { x: 0, z: zMid + 0.1 }, spawn: { x: 0, z: hd - 0.55, yaw: 0 } };
}

// Push a circle out of the shelving, then keep it inside the walls.
export function collide(p, { colliders, room }) {
  for (let pass = 0; pass < 2; pass++) {
    for (const c of colliders) {
      const l = p.x - (c.minX - RADIUS), r = c.maxX + RADIUS - p.x, n = p.z - (c.minZ - RADIUS), s = c.maxZ + RADIUS - p.z;
      if (l <= 0 || r <= 0 || n <= 0 || s <= 0) continue;
      const m = Math.min(l, r, n, s);
      if (m === l) p.x -= l; else if (m === r) p.x += r; else if (m === n) p.z -= n; else p.z += s;
    }
    p.x = Math.max(-room.hw + RADIUS, Math.min(room.hw - RADIUS, p.x));
    p.z = Math.max(-room.hd + RADIUS, Math.min(room.hd - RADIUS, p.z));
  }
  return p;
}

// Distance along a ray to an AABB, or Infinity.
export function rayBox(o, d, box) {
  let near = 0, far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < box.min[i] || o[i] > box.max[i]) return Infinity; continue; }
    let a = (box.min[i] - o[i]) / d[i], b = (box.max[i] - o[i]) / d[i];
    if (a > b) [a, b] = [b, a];
    near = Math.max(near, a); far = Math.min(far, b);
    if (near > far) return Infinity;
  }
  return near;
}
