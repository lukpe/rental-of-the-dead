// node scripts/make-font.mjs: builds src/rental.ttf, the start page's bitmap lettering, from the
// drawings below. Rows are separated by "/", up to 9 of them: 7 above the baseline, 2 below.
// One font pixel is a tenth of the font size, so use sizes in multiples of 10px.
import { writeFile } from 'node:fs/promises';

const G = {
  A: '.##./#..#/#..#/####/#..#/#..#/#..#', B: '###./#..#/#..#/###./#..#/#..#/###.', C: '.##./#..#/#.../#.../#.../#..#/.##.', D: '###./#..#/#..#/#..#/#..#/#..#/###.',
  E: '####/#.../#.../###./#.../#.../####', F: '####/#.../#.../###./#.../#.../#...', G: '.##./#..#/#.../#.##/#..#/#..#/.###', H: '#..#/#..#/#..#/####/#..#/#..#/#..#',
  I: '###/.#./.#./.#./.#./.#./###', J: '..##/...#/...#/...#/...#/#..#/.##.', K: '#..#/#..#/#.#./##../#.#./#..#/#..#', L: '#.../#.../#.../#.../#.../#.../####',
  M: '#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#', N: '#...#/##..#/##..#/#.#.#/#..##/#..##/#...#', O: '.##./#..#/#..#/#..#/#..#/#..#/.##.', P: '###./#..#/#..#/###./#.../#.../#...',
  Q: '.##./#..#/#..#/#..#/#..#/#.#./.#.#', R: '###./#..#/#..#/###./#.#./#..#/#..#', S: '.###/#.../#.../.##./...#/...#/###.', T: '#####/..#../..#../..#../..#../..#../..#..',
  U: '#..#/#..#/#..#/#..#/#..#/#..#/.##.', V: '#...#/#...#/#...#/#...#/.#.#./.#.#./..#..', W: '#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#', X: '#...#/#...#/.#.#./..#../.#.#./#...#/#...#',
  Y: '#...#/#...#/.#.#./..#../..#../..#../..#..', Z: '####/...#/..#./..#./.#../#.../####',
  a: '//.##./...#/.###/#..#/.###', b: '#.../#.../###./#..#/#..#/#..#/###.', c: '//.###/#.../#.../#.../.###', d: '...#/...#/.###/#..#/#..#/#..#/.###', e: '//.##./#..#/####/#.../.###',
  f: '.##/#../###/#../#../#../#..', g: '//.###/#..#/#..#/#..#/.###/...#/.##.', h: '#.../#.../###./#..#/#..#/#..#/#..#', i: '#/./#/#/#/#/#', j: '.#/../.#/.#/.#/.#/.#/.#/#.',
  k: '#.../#.../#..#/#.#./##../#.#./#..#', l: '#./#./#./#./#./#./.#', m: '//####./#.#.#/#.#.#/#.#.#/#.#.#', n: '//###./#..#/#..#/#..#/#..#', o: '//.##./#..#/#..#/#..#/.##.',
  p: '//###./#..#/#..#/#..#/###./#.../#...', q: '//.###/#..#/#..#/#..#/.###/...#/...#', r: '//#.#/##./#../#../#..', s: '//.###/#.../.##./...#/###.', t: '#../#../###/#../#../#../.##',
  u: '//#..#/#..#/#..#/#..#/.###', v: '//#...#/#...#/.#.#./.#.#./..#..', w: '//#...#/#...#/#.#.#/#.#.#/.#.#.', x: '//#..#/#..#/.##./#..#/#..#', y: '//#..#/#..#/#..#/#..#/.###/...#/.##.', z: '//####/...#/.##./#.../####',
  0: '.##./#..#/#..#/#..#/#..#/#..#/.##.', 1: '.#/##/.#/.#/.#/.#/.#', 2: '.##./#..#/...#/..#./.#../#.../####', 3: '###./...#/...#/.##./...#/...#/###.', 4: '#..#/#..#/#..#/####/...#/...#/...#',
  5: '####/#.../###./...#/...#/#..#/.##.', 6: '.##./#.../###./#..#/#..#/#..#/.##.', 7: '####/...#/...#/..#./..#./.#../.#..', 8: '.##./#..#/#..#/.##./#..#/#..#/.##.', 9: '.##./#..#/#..#/#..#/.###/...#/.##.',
  '.': '//////#', ',': '//////.#/.#/#.', ':': '///#/./#', ';': '//.#/../../.#/.#/#.', '!': '#/#/#/#/#/./#', '?': '.##./#..#/...#/..#./.#../..../.#..', "'": '#/#', '’': '.#/.#/#.', '"': '#.#/#.#',
  '-': '////###', '–': '////####', '·': '///#', '/': '...#/...#/..#./..#./.#../#.../#...', '(': '.#/#./#./#./#./#./.#', ')': '#./.#/.#/.#/.#/.#/#.', '+': '//.#./###/.#.', '&': '.##../#..#./.##../#.#.#/#..#./#..#./.##.#',
  '←': '//..#../.#.../#####/.#.../..#..', '→': '//..#../...#./#####/...#./..#..', '…': '//////#.#.#', '★': '...#.../...#.../#######/.#####./..###../.##.##./.#...#.',
};
const U = 100, EM = 1000, ASC = 800, DESC = -200;
const glyphs = [{ rows: ['###', '#.#', '#.#', '#.#', '#.#', '#.#', '###'] }, { code: 32, rows: [], width: 3 },
  ...Object.entries(G).map(([ch, d]) => ({ code: ch.codePointAt(0), rows: d.split('/') }))].sort((a, b) => (a.code ?? -1) - (b.code ?? -1));

const i16 = v => [v >> 8 & 255, v & 255], u32 = v => [v >>> 24, v >>> 16 & 255, v >>> 8 & 255, v & 255], words = (...v) => v.flatMap(i16);
for (const q of glyphs) {
  const w = q.width ?? Math.max(...q.rows.map(r => r.length)), boxes = [];
  q.rows.forEach((row, y) => { for (const m of row.matchAll(/#+/g)) boxes.push([m.index * U, (6 - y) * U, (m.index + m[0].length) * U, (7 - y) * U]); });
  q.advance = (w + 1) * U; q.points = boxes.length * 4; q.contours = boxes.length;
  if (!boxes.length) { q.data = []; q.box = [0, 0, 0, 0]; continue; }
  q.box = [0, 1].map(i => Math.min(...boxes.map(b => b[i]))).concat([2, 3].map(i => Math.max(...boxes.map(b => b[i]))));
  const pts = boxes.flatMap(([a, b, c, d]) => [[a, b], [a, d], [c, d], [c, b]]); // clockwise
  const delta = k => pts.flatMap((p, i) => i16(p[k] - (i ? pts[i - 1][k] : 0)));
  q.data = [...words(boxes.length, ...q.box), ...boxes.flatMap((_, i) => i16(i * 4 + 3)), ...i16(0), ...pts.map(() => 1), ...delta(0), ...delta(1)];
  while (q.data.length % 4) q.data.push(0);
}
let at = 0; const loca = [0, ...glyphs.map(q => (at += q.data.length))].flatMap(u32), inked = glyphs.filter(q => q.contours);
const ext = (k, f) => f(...inked.map(q => q.box[k])), box = [ext(0, Math.min), ext(1, Math.min), ext(2, Math.max), ext(3, Math.max)], widest = Math.max(...glyphs.map(q => q.advance));
const coded = glyphs.map((q, i) => ({ code: q.code, i })).filter(q => q.code), segs = coded.length + 1, pow = 2 ** Math.floor(Math.log2(segs));
const cmapSub = words(4, 16 + segs * 8, 0, segs * 2, pow * 2, Math.log2(pow), (segs - pow) * 2, ...coded.map(q => q.code), 0xffff, 0, ...coded.map(q => q.code), 0xffff, ...coded.map(q => q.i - q.code), 1, ...Array(segs).fill(0));
const names = [[1, 'Rental'], [2, 'Regular'], [3, 'Rental 1.0'], [4, 'Rental'], [5, 'Version 1.0'], [6, 'Rental']]; let strings = [];
const records = names.flatMap(([id, s]) => { const b = [...s].flatMap(c => i16(c.charCodeAt(0))), r = words(3, 1, 0x409, id, b.length, strings.length); strings.push(...b); return r; });
const tables = {
  'OS/2': [...words(4, 500, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), ...Array(10).fill(0), ...u32(3), ...u32(0), ...u32(0), ...u32(0), ...[...'RENT'].map(c => c.charCodeAt(0)),
    ...words(0x40, 32, Math.max(...coded.map(q => q.code)), ASC, DESC, 0, ASC, -DESC), ...u32(1), ...u32(0), ...words(500, 700, 0, 32, 1)],
  cmap: [...words(0, 1, 3, 1), ...u32(12), ...cmapSub],
  glyf: glyphs.flatMap(q => q.data),
  head: [...u32(0x10000), ...u32(0x10000), ...u32(0), ...u32(0x5f0f3cf5), ...words(3, EM), ...Array(16).fill(0), ...words(...box, 0, 10, 2, 1, 0)],
  hhea: [...u32(0x10000), ...words(ASC, DESC, 0, widest, 0, 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length)],
  hmtx: glyphs.flatMap(q => words(q.advance, q.box[0])),
  loca,
  maxp: [...u32(0x10000), ...words(glyphs.length, Math.max(...glyphs.map(q => q.points)), Math.max(...glyphs.map(q => q.contours)), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)],
  name: [...words(0, names.length, 6 + records.length), ...records, ...strings],
  post: [...u32(0x30000), ...u32(0), ...words(-100, 100), ...Array(20).fill(0)],
};
const sum = b => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + ((b[i] << 24 | (b[i + 1] ?? 0) << 16 | (b[i + 2] ?? 0) << 8 | (b[i + 3] ?? 0)) >>> 0)) >>> 0; return s; };
const tags = Object.keys(tables), n = tags.length, p2 = 2 ** Math.floor(Math.log2(n)); let offset = 12 + n * 16; const dirs = [], body = []; let headAt = 0;
for (const tag of tags) {
  const d = tables[tag]; if (tag === 'head') headAt = offset;
  dirs.push(...[...tag].map(c => c.charCodeAt(0)), ...u32(sum(d)), ...u32(offset), ...u32(d.length));
  body.push(...d); offset += d.length; while (offset % 4) { body.push(0); offset++; }
}
const file = [...u32(0x10000), ...words(n, p2 * 16, Math.log2(p2), (n - p2) * 16), ...dirs, ...body];
file.splice(headAt + 8, 4, ...u32((0xb1b0afba - sum(file)) >>> 0));
await writeFile(new URL('../src/rental.ttf', import.meta.url), Uint8Array.from(file));
console.log(`${glyphs.length} glyphs, ${file.length} bytes`);
