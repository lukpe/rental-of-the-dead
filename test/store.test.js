import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FAME, fame, premise, shelve, runtime, tags, yearOf } from '../src/films.js';
import { planStore, planBasement, collide, rayBox, RADIUS, EYE } from '../src/layout.js';

const fake = n => shelve(Array.from({ length: n }, (_, i) => ({ id: `tt${i}`, name: `Film ${i}`, year: 1922 + Math.floor(i / n * 104), reach: 5 + i % 60 })));
const bundled = JSON.parse(await readFile(new URL('../public/data/films.json', import.meta.url), 'utf8'));
const clear = (p, plan) => { const q = collide({ ...p }, plan); return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6; };

for (const n of [1, 5, 13, 60, 299, 900, 2000]) {
  test(`${n} films: everything is inside, reachable and visible`, () => {
    const films = fake(n), plan = planStore(films), { room } = plan;
    const picks = new Set(plan.picks);
    assert.deepEqual(new Set(plan.slots.filter(s => !picks.has(s)).map(s => s.film)), new Set(films));
    assert.equal(plan.slots.length - picks.size, n);
    for (const s of [...plan.slots, ...plan.fillers]) {
      assert.ok(Math.abs(s.x) < room.hw && s.box.min[2] >= -room.hd - 0.01 && s.box.max[2] < room.hd, 'inside the walls');
    }
    // Shelf boxes never overlap.
    const keys = [...plan.slots.filter(s => !picks.has(s)), ...plan.fillers].map(s => `${s.x.toFixed(3)}|${s.y.toFixed(3)}|${s.z.toFixed(2)}`);
    assert.equal(new Set(keys).size, keys.length);

    // Flood fill the walkable floor from the door.
    const step = 0.1, id = (i, j) => `${i},${j}`, seen = new Set([id(0, 0)]), todo = [[0, 0]];
    assert.ok(clear(plan.spawn, plan), 'spawn is not inside a prop');
    while (todo.length) {
      const [i, j] = todo.pop();
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (seen.has(id(a, b)) || !clear({ x: plan.spawn.x + a * step, z: plan.spawn.z + b * step }, plan)) continue;
        seen.add(id(a, b)); todo.push([a, b]);
      }
    }
    for (const m of plan.places) {
      assert.ok(clear(m, plan), `${m.name} teleport is clear`);
      const i = Math.round((m.x - plan.spawn.x) / step), j = Math.round((m.z - plan.spawn.z) / step);
      assert.ok([-1, 0, 1].some(a => [-1, 0, 1].some(b => seen.has(id(i + a, j + b)))), `${m.name} is reachable on foot`);
    }
    // Each shelved film can be hit by a sight line from the aisle in front of it.
    for (const s of plan.slots) {
      if (picks.has(s)) continue;
      const o = [s.x + s.s * 0.9, EYE, s.z], v = [s.x - o[0], s.y - o[1], 0], l = Math.hypot(...v), d = v.map(c => c / l);
      const t = rayBox(o, d, s.box);
      assert.ok(t < 2.4 && plan.blockers.every(b => rayBox(o, d, b) > t), `${s.film.name} is inspectable`);
    }
  });
}

test('299 films fit in a compact shop', () => {
  const { room } = planStore(fake(299));
  assert.ok(room.width * room.depth < 70, `${room.width}x${room.depth}`); // was 26 x 22 = 572 m²
  assert.ok(RADIUS > 0);
});
test('facts: genres, years, fame, running time', () => {
  assert.deepEqual(tags(['zombie film', 'comedy horror', 'LGBT-related film']), ['Zombies', 'Comedy']);
  assert.deepEqual(tags([], 'X is a 2001 American supernatural horror film directed by Y. A slasher followed.'), ['Supernatural']);
  assert.equal(yearOf('Carrie (1976 film)', '', 1977), 1976); assert.equal(yearOf('X', 'X is a 2025 horror film.', 2013), 2025); assert.equal(yearOf('X', 'X is a horror film.', 1990), 1990);
  assert.deepEqual([undefined, 19, 20, 40].map(reach => fame({ reach })), [FAME[0], FAME[0], FAME[1], FAME[2]]);
  assert.deepEqual(shelve([{ id: 'b', year: 1979, reach: 1 }, { id: 'c', year: 1979, reach: 9 }, { id: 'a', year: 1922 }]).map(f => f.id + f.section), ['a1920s', 'c1970s', 'b1970s']);
  assert.deepEqual([117, 120, 45].map(runtime), ['1h 57m', '2h', '45m']);
});
test('descriptions pick the plot, not the trivia', () => {
  const p = premise('X is a 1990 horror film directed by J. Doe. It grossed $5 million. The film follows a widow who is haunted by her house. It received positive reviews from critics.');
  assert.deepEqual(p, { text: 'The film follows a widow who is haunted by her house.', sure: true });
});
test('the bundled list is complete', () => {
  assert.ok(bundled.length > 450); assert.equal(new Set(bundled.map(f => f.id)).size, bundled.length);
  assert.ok(bundled.some(f => f.year === 2026)); assert.ok(bundled.every(f => !('rating' in f)));
  const bad = bundled.filter(f => !(/^tt\d+$/.test(f.id) && f.name && f.year && f.genres.length && typeof f.director === 'string' && f.about.length > 40 && f.about.length < 480 && /^["“A-Z0-9]/.test(f.about) && /[.!?]["”]?$/.test(f.about)));
  assert.deepEqual(bad.map(f => `${f.name}: ${f.about}`), []);
});
test('every film has its own cover scene and treatment', async () => {
  const { assignDesigns, designOf, generatedScene } = await import('../src/covers.js');
  const { DESIGNS } = await import('../src/designs.js');
  const { PROPS, SETTINGS, parseScene } = await import('../src/scenes.js');
  const films = shelve(bundled); assignDesigns(films);
  const scenes = new Set(), trios = new Set();
  for (const f of films) {
    assert.ok(DESIGNS[f.id], `${f.name} has a scene`);
    const d = designOf(f), { setting, items } = parseScene(d.scene);
    assert.ok(SETTINGS[setting] && items.length >= 2, f.name);
    for (const i of items) assert.ok(PROPS[i.name] && 'fdmha'.includes(i.col) && [i.x, i.y, i.s, i.rot].every(Number.isFinite), `${f.name}: ${JSON.stringify(i)}`);
    scenes.add(d.scene); trios.add(`${d.layout}/${d.font}/${d.effect}`);
  }
  assert.equal(scenes.size, films.length); assert.equal(trios.size, films.length);
  for (const f of fake(300)) { const { setting, items } = parseScene(generatedScene(f)); assert.ok(SETTINGS[setting] && items.every(i => PROPS[i.name])); }
});
test('a random film can be faced from where the visitor is put', () => {
  const plan = planStore(shelve(bundled).filter(f => !f.shelf)), picks = new Set(plan.picks);
  for (const s of plan.slots.filter(s => !picks.has(s))) {
    const p = collide({ x: s.x + s.s * 0.95, z: s.z }, plan), o = [p.x, EYE, p.z], v = [s.x - p.x, s.y - EYE, s.z - p.z], l = Math.hypot(...v), d = v.map(c => c / l), t = rayBox(o, d, s.box);
    assert.ok(t < 2.4 && plan.blockers.every(b => rayBox(o, d, b) > t), s.film.name);
    assert.ok(plan.slots.every(q => q === s || rayBox(o, d, q.box) >= t), `${s.film.name} is the one aimed at`);
  }
});
test('the basement: three stocked walls, and every film can be reached, faced and aimed at', () => {
  const films = shelve(bundled).filter(f => f.shelf), plan = planBasement(films), { room } = plan;
  assert.ok(films.length > 70); assert.deepEqual(new Set(plan.slots.map(s => s.film)), new Set(films));
  assert.deepEqual(plan.signs.map(s => s.name), ['Controversial', 'Experimental', 'Obscure']); assert.ok(clear(plan.spawn, plan), 'the foot of the ladder is clear');
  for (const s of plan.slots) {
    assert.ok(s.box.min[0] > -room.hw && s.box.max[0] < room.hw && s.box.min[2] > -room.hd && s.box.max[2] < room.hd);
    const p = collide({ x: s.x + Math.sin(s.rotY) * 0.95, z: s.z + Math.cos(s.rotY) * 0.95 }, plan), o = [p.x, EYE, p.z], v = [s.x - p.x, s.y - EYE, s.z - p.z], l = Math.hypot(...v), d = v.map(c => c / l), t = rayBox(o, d, s.box);
    assert.ok(t < 2.4 && plan.blockers.every(b => rayBox(o, d, b) > t), s.film.name); assert.ok(plan.slots.every(q => q === s || rayBox(o, d, q.box) >= t), `${s.film.name} is the one aimed at`);
    for (let k = 0; k <= 20; k++) assert.ok(clear({ x: plan.spawn.x + (p.x - plan.spawn.x) * k / 20, z: plan.spawn.z + (p.z - plan.spawn.z) * k / 20 }, plan), `${s.film.name} is a straight walk from the ladder`);
  }
});
test('the hatch can be stood on and stays clear of the counter', () => {
  for (const n of [5, 299, 900]) { const plan = planStore(fake(n)), h = plan.hatch, c = plan.props.counter; assert.ok(h.z - h.d / 2 > c.z + c.d / 2 && h.z + h.d / 2 < plan.room.hd); assert.ok(clear(h, plan)); }
});
test('music loops: audible, unclipped, seamless', async () => {
  const { renderDrone } = await import('../src/music.js');
  for (const buf of [renderDrone(), renderDrone(31)]) {
    let sum = 0, peak = 0, step = 0;
    for (let i = 0; i < buf.length; i++) { sum += buf[i] ** 2; peak = Math.max(peak, Math.abs(buf[i])); if (i) step = Math.max(step, Math.abs(buf[i] - buf[i - 1])); }
    const rms = Math.sqrt(sum / buf.length);
    assert.ok(rms > 0.03 && rms < 0.5 && peak < 1, `rms ${rms} peak ${peak}`);
    assert.ok(Math.abs(buf[0] - buf.at(-1)) <= step, 'no click at the loop point');
  }
});
test('random picks: filters, seen films and no early repeats', async () => {
  const { ANY, draw, pool, matches, choices, cleanFilter, describe } = await import('../src/picks.js');
  const films = shelve(bundled), filter = { genre: 'Comedy', decade: '2000s', fame: 'Well known' };
  const expected = films.filter(f => f.genres.includes('Comedy') && f.year >= 2000 && f.year < 2010 && f.reach >= 20 && f.reach < 40);
  assert.ok(expected.length > 2); assert.deepEqual(pool(films, filter, new Set()), expected);
  const seen = new Set([expected[0].id]), shown = new Set(), got = expected.slice(1).map(() => draw(films, filter, seen, shown));
  assert.deepEqual(new Set(got), new Set(expected.slice(1)), 'each unseen match once');
  for (let i = 0, last = got.at(-1); i < 200; i++) { const f = draw(films, filter, seen, shown); assert.ok(f !== last && f !== expected[0] && matches(f, filter)); last = f; }
  assert.equal(draw(films, filter, new Set(expected.map(f => f.id)), new Set()), null);
  const one = [films[0]]; assert.equal(draw(one, ANY, new Set(), new Set([films[0].id])), films[0]);
  assert.equal(pool(films, ANY, new Set()).length, films.length);
  assert.equal(choices(films).decades.length, 11);
  for (const junk of [null, 5, 'x', [], { genre: 'Nope', decade: 1980, fame: 7 }]) assert.deepEqual(cleanFilter(junk, films), ANY);
  assert.deepEqual(cleanFilter(filter, films), filter);
  assert.equal(describe(filter), 'Comedy, 2000s, Well known'); assert.equal(describe(ANY), '');
});
test('easter eggs: gaze, gumball machine, till and returns bin', async () => {
  const { createGaze, createMachine, createTill, TURNS } = await import('../src/secrets.js');
  const g = createGaze(60, 3); for (let i = 0; i < 59; i++) assert.equal(g.look(true, 1), false);
  g.look(false, 2); assert.equal(g.held, 59, 'a glance away is forgiven'); assert.equal(g.look(true, 1), true);
  g.look(false, 2); g.look(false, 2); assert.equal(g.held, 0, 'looking away resets it');
  const m = createMachine(); for (let i = 1; i <= TURNS; i++) { assert.equal(m.paid, false); assert.ok(m.use()); } assert.equal(TURNS, 10); assert.equal(m.paid, true); assert.match(m.use(), /empty/);
  const a = createTill(); a.use(); a.use(); assert.equal(a.state, 'shut'); a.use(); assert.equal(a.state, 'cash');
  a.look(true, 5); assert.equal(a.state, 'cash', 'not while watched'); a.look(false, 1.5); assert.equal(a.state, 'cash'); a.look(true, 0.1); assert.equal(a.state, 'leaves');
  const { createReturns, REACH_TIME } = await import('../src/secrets.js'), h = createReturns();
  h.tick(5); assert.equal(h.out, false, 'nothing until it is used'); h.use(); assert.equal(h.out, true); h.tick(2); h.use(); assert.equal(h.time, 2, 'using it again does not restart it');
  h.tick(REACH_TIME); assert.equal(h.out, false); assert.match(h.use(), /quiet/); h.tick(1); assert.equal(h.out, false, 'only once');
  const b = createTill(); for (let i = 0; i < 4; i++) b.use(); assert.equal(b.state, 'leaves', 'or when touched');
});
test('the hanging TV: orders in a loop, static in between, off again', async () => {
  const { createBroadcast, ORDERS } = await import('../src/secrets.js'), b = createBroadcast(), got = [];
  b.tick(9); assert.equal(b.order, '', 'only static until it is used'); b.use(); assert.ok(b.on && b.order === '');
  for (let i = 0; i < 1000; i++) { b.tick(0.05); if (b.order !== got.at(-1)) got.push(b.order); }
  const shown = got.filter(Boolean); assert.deepEqual(shown.slice(0, ORDERS.length + 2), [...ORDERS, ...ORDERS.slice(0, 2)]); assert.deepEqual(ORDERS.slice(0, 2), ['OBEY', 'CONSUME']);
  b.use(); assert.ok(!b.on && b.order === '');
});
test('the well and the face come after a long look, stay a while and leave', async () => {
  const { createApparition, WELL_AFTER, WELL_STAYS, FACE_AFTER, FACE_STAYS } = await import('../src/secrets.js'), { paintZombie, ZW, ZH } = await import('../src/zombie.js');
  assert.deepEqual([WELL_AFTER, WELL_STAYS], [15, 15]); assert.ok(FACE_STAYS >= 3 && FACE_STAYS <= 6);
  const well = createApparition(WELL_AFTER, 3, WELL_STAYS); for (let i = 1; i <= 75; i++) assert.equal(well.look(true, 1), i % 30 >= 15, `second ${i}`);
  const face = createApparition(FACE_AFTER, 1, FACE_STAYS, true), wait = () => { for (let i = 0; i < FACE_AFTER; i++) face.look(true, 1); };
  wait(); assert.ok(face.here); face.look(true, FACE_STAYS); assert.ok(!face.here && face.held === 0, 'gone even while watched');
  wait(); face.look(false, 0.6); assert.ok(face.here); face.look(false, 0.6); assert.ok(!face.here, 'gone when the visitor turns away');
  const p = paintZombie(); assert.equal(p.length, ZW * ZH * 4); assert.ok(p[(60 * ZW + 48) * 4 + 3] === 255 && p[3] === 0);
});
test('the boiler: the glove falls out once', async () => {
  const { createBoiler, FALL_TIME } = await import('../src/secrets.js'), b = createBoiler();
  b.tick(5); assert.ok(!b.opened, 'nothing until it is used'); assert.match(b.use(), /falls out/); b.tick(FALL_TIME / 2); assert.ok(b.opened && !b.landed);
  assert.match(b.use(), /warm/); assert.equal(b.time, FALL_TIME / 2, 'using it again does not restart it'); b.tick(9); assert.ok(b.landed); b.use(); assert.ok(b.landed);
});
test('the bitmap font has every character the films need', async () => {
  const b = await readFile(new URL('../src/rental.ttf', import.meta.url)), tables = Array.from({ length: b.readUInt16BE(4) }, (_, i) => 12 + i * 16);
  const cmap = b.readUInt32BE(tables.find(o => b.toString('latin1', o, o + 4) === 'cmap') + 8) + 12, segments = b.readUInt16BE(cmap + 6) / 2;
  const has = new Set(Array.from({ length: segments }, (_, i) => b.readUInt16BE(cmap + 14 + i * 2)));
  const text = bundled.map(f => [f.name, f.about, f.director, ...f.genres].join('')).join(''), missing = [...new Set(text)].filter(c => !has.has(c.codePointAt(0)));
  assert.deepEqual(missing, []);
});
