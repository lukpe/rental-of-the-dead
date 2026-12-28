// VHS cover art. The picture is a scene composed for that film (designs.js); layout, typeface
// and title treatment are dealt out so that no two films share the same combination.
import { FAME, fame } from './films.js';
import { DESIGNS } from './designs.js';
import { SETTINGS, PROPS, parseScene, scenePalette, paintScene } from './scenes.js';

export const COVER_W = 96, COVER_H = 144;
const STRIP = 14, ART_W = 96, ART_H = 110;

export const rand = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
export function hashFilm(film) {
  const s = `${film.name}|${film.year ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; // spread similar names apart
  return h >>> 0;
}

// ---------- Type ----------
const FONTS = [
  { css: 'bold {}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif', upper: true },
  { css: '{}px Impact, "Haettenschweiler", "Arial Narrow", sans-serif', upper: true },
  { css: 'bold {}px Georgia, "Times New Roman", serif', upper: false },
  { css: 'italic bold {}px "Times New Roman", Times, serif', upper: false },
  { css: 'bold {}px "Courier New", Courier, monospace', upper: true },
  { css: 'bold {}px "Trebuchet MS", Verdana, sans-serif', upper: false },
  { css: 'bold {}px Futura, "Century Gothic", "Trebuchet MS", sans-serif', upper: true },
  { css: 'bold {}px Didot, "Bodoni 72", Georgia, serif', upper: true },
  { css: 'bold {}px "American Typewriter", "Courier New", serif', upper: false },
  { css: 'bold {}px Copperplate, "Copperplate Gothic Light", Georgia, serif', upper: true },
  { css: 'bold {}px "Marker Felt", "Comic Sans MS", fantasy', upper: false },
  { css: 'bold {}px "Chalkduster", "Bradley Hand", fantasy', upper: true },
  { css: 'bold {}px "Gill Sans", "Trebuchet MS", sans-serif', upper: true },
];
// Largest size at which the whole title fits the box, breaking on words.
function fitTitle(g, film, font, width, height, max = 26) {
  const words = (font.upper ? film.name.toUpperCase() : film.name).split(/\s+/).filter(Boolean);
  for (let px = max; ; px--) {
    g.font = font.css.replace('{}', px);
    const lines = []; let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (line && g.measureText(next).width > width) { lines.push(line); line = w; } else line = next;
    }
    lines.push(line);
    if (px <= 6 || (lines.length * px * 1.04 <= height && lines.every(l => g.measureText(l).width <= width))) return { px, lines };
  }
}

// ---------- Design ----------
const LAYOUTS = ['band', 'topband', 'framed', 'lower', 'spine', 'upper', 'porthole', 'minimal', 'diagonal', 'label', 'torn', 'giant', 'letterbox', 'stack'];
const EFFECTS = ['plain', 'shadow', 'outline', 'chroma', 'drip', 'fade'];

// Films that are not in designs.js get a scene from the same kit. A prop named in the title wins.
const SUBJECTS = Object.keys(PROPS), PLACES = Object.keys(SETTINGS);
export function generatedScene(film) {
  const r = rand(hashFilm(film)); r(); const pick = l => l[Math.floor(r() * l.length)];
  const words = film.name.toLowerCase().match(/[a-z]+/g) ?? [], named = SUBJECTS.find(s => words.includes(s) || words.includes(`${s}s`));
  const light = r() < 0.4, two = r() < 0.6, first = named ?? pick(SUBJECTS);
  return `${light ? pick(['l', 'p']) : pick(['k', 'k', 'g', 'n'])}${Math.floor(r() * 36) * 10}/${Math.floor(r() * 36) * 10} ${pick(PLACES)} ${first}:${two ? 36 : 48},${46 + Math.floor(r() * 12)},${(1.6 + r() * 0.5).toFixed(1)}${two ? ` ${pick(SUBJECTS)}:74,80,${(0.8 + r() * 0.4).toFixed(1)}` : ''}`;
}

const cache = new WeakMap();
const compose = (film, layout, font, effect) => {
  const scene = DESIGNS[film.id] ?? generatedScene(film);
  return { seed: hashFilm(film), scene, layout, font, effect, palette: scenePalette(parseScene(scene).theme) };
};
export const designOf = film => {
  if (!cache.has(film)) { const r = rand(hashFilm(film)); r(); cache.set(film, compose(film, LAYOUTS[Math.floor(r() * LAYOUTS.length)], Math.floor(r() * FONTS.length), EFFECTS[Math.floor(r() * EFFECTS.length)])); }
  return cache.get(film);
};
// Deal out layout, typeface and effect: never the same trio twice (while any are left), and
// never the same layout or typeface as the tapes just before it on the shelf.
export function assignDesigns(films) {
  const used = new Set(), recent = [];
  for (const film of films) {
    const r = rand(hashFilm(film)); r();
    const long = film.name.length > 22, longWord = film.name.split(/\s+/).some(w => w.length > 9);
    let best = null, bestCost = Infinity;
    for (let i = 0; i < 40 && bestCost > 0; i++) {
      const layout = LAYOUTS[Math.floor(r() * LAYOUTS.length)], font = Math.floor(r() * FONTS.length), effect = EFFECTS[Math.floor(r() * EFFECTS.length)];
      const cost = (used.has(`${layout}/${font}/${effect}`) ? 4 : 0) + (recent.slice(-4).some(d => d.layout === layout) ? 3 : 0) + (recent.slice(-3).some(d => d.font === font) ? 2 : 0)
        + (layout === 'spine' && long ? 9 : 0) + (layout === 'stack' && (long || longWord) ? 9 : 0) + (layout === 'giant' && longWord ? 9 : 0);
      if (cost < bestCost) { best = { layout, font, effect }; bestCost = cost; }
    }
    used.add(`${best.layout}/${best.font}/${best.effect}`); recent.push(best);
    cache.set(film, compose(film, best.layout, best.font, best.effect));
  }
}

// ---------- Drawing ----------
export function drawCover(film, g, ox = 0, oy = 0) {
  const d = designOf(film), c = d.palette, font = FONTS[d.font], r = rand(d.seed ^ 0x5bd1e995), H = COVER_H - STRIP;
  const light = c.kind === 'l' || c.kind === 'p', ink = light ? c.dark : c.hi, paper = light ? c.hi : c.dark;
  g.save(); g.translate(ox, oy); g.beginPath(); g.rect(0, 0, COVER_W, COVER_H); g.clip();
  const box = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };

  // Paint the scene so that it covers a rectangle.
  function art(x, y, w, h) {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    const s = Math.max(w / ART_W, h / ART_H); g.translate(x + w / 2, y + h / 2); g.scale(s, s); g.translate(-ART_W / 2, -ART_H / 2);
    const grad = g.createLinearGradient(0, 0, 0, ART_H); grad.addColorStop(0, c.a); grad.addColorStop(1, c.b);
    g.fillStyle = grad; g.fillRect(-2, -2, ART_W + 4, ART_H + 4);
    paintScene(g, d.scene, c, rand(d.seed ^ 0x9e3779b9));
    g.restore();
  }
  function title(x, y, w, h, col, { align = 'center', max, valign = 'middle', over = false } = {}) {
    const { px, lines } = fitTitle(g, film, font, w, h, max), lh = px * 1.04, total = lines.length * lh;
    const top = valign === 'top' ? y : valign === 'bottom' ? y + h - total : y + (h - total) / 2;
    g.textAlign = align; g.textBaseline = 'middle'; const tx = align === 'center' ? x + w / 2 : x, back = col === ink ? paper : ink;
    lines.forEach((l, i) => {
      const ty = top + (i + 0.55) * lh, put = (u, v, k) => { g.fillStyle = k; g.fillText(l, tx + u, ty + v, w); };
      if (over || d.effect === 'outline') for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1]]) put(u, v, back);
      if (d.effect === 'shadow') { if (px < 13) put(1, 1, back); else put(2, 2, c.acc); }
      if (d.effect === 'chroma' && px >= 13) { put(-1.5, 0, c.acc); put(1.5, 0, c.mid); }
      if (d.effect === 'fade') { const f = g.createLinearGradient(0, ty - px / 2, 0, ty + px / 2); f.addColorStop(0.35, col); f.addColorStop(1, c.acc); put(0, 0, f); } else put(0, 0, col);
      if (d.effect === 'drip') { const wide = Math.min(w, g.measureText(l).width), left = align === 'center' ? tx - wide / 2 : tx; for (let k = 0; k < 5; k++) box(Math.round(left + r() * wide), Math.round(ty + px * 0.25), 1, Math.round(2 + r() * px * 0.55), col); }
    });
  }
  // Unreadable small print, as on every real tape
  const print = (y, col) => { for (let x = 14 + r() * 8; x < 78;) { const w = 3 + r() * 9; box(Math.round(x), y, Math.round(w), 1, col); x += w + 2; } };

  switch (d.layout) {
    case 'band': art(0, 0, 96, 98); box(0, 96, 96, 34, paper); box(0, 95, 96, 2, c.acc); title(4, 98, 88, 28, ink); print(127, c.mid); break;
    case 'topband': art(0, 30, 96, 100); box(0, 0, 96, 34, c.acc); box(0, 34, 96, 2, c.dark); title(4, 1, 88, 32, c.hi, { over: true }); break;
    case 'framed': box(0, 0, 96, H, ink); art(7, 7, 82, 88); title(6, 97, 84, 30, paper); break;
    case 'lower': art(0, 0, 96, H); title(4, 78, 88, 46, ink, { over: true, valign: 'bottom', max: 24 }); break;
    case 'spine': art(17, 0, 79, H); box(0, 0, 18, H, c.acc); box(17, 0, 1, H, c.dark); g.save(); g.translate(9, H / 2); g.rotate(-Math.PI / 2); title(-61, -8, 122, 16, c.hi, { over: true }); g.restore(); break;
    case 'upper': art(0, 0, 96, H); g.strokeStyle = ink; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 89, H - 7); title(7, 6, 82, 38, ink, { over: true, valign: 'top' }); print(122, ink); break;
    case 'porthole':
      box(0, 0, 96, H, c.mid); g.save(); g.beginPath(); g.arc(48, 46, 43, 0, 7); g.clip(); art(4, 0, 88, 101); g.restore();
      g.strokeStyle = c.acc; g.lineWidth = 2; g.beginPath(); g.arc(48, 46, 43, 0, 7); g.stroke(); title(4, 91, 88, 36, c.hi, { over: !light }); break;
    case 'minimal': box(0, 0, 96, H, paper); box(6, 6, 18, 3, c.acc); title(6, 11, 84, 26, ink, { align: 'left', valign: 'top', max: 16 }); art(6, 39, 84, 85); break;
    case 'diagonal':
      art(0, 0, 96, H); g.fillStyle = c.acc; g.beginPath(); g.moveTo(0, 90); g.lineTo(96, 78); g.lineTo(96, 116); g.lineTo(0, 128); g.fill();
      g.save(); g.translate(48, 103); g.rotate(-0.125); title(-43, -17, 86, 34, c.hi, { over: true }); g.restore(); break;
    case 'label': art(0, 0, 96, H); box(6, 88, 84, 34, '#ddd6bd'); box(6, 88, 84, 4, c.acc); box(9, 118, 78, 1, '#8f8a78'); title(9, 93, 78, 25, '#1b1a16', { max: 17 }); break;
    case 'torn': {
      art(0, 0, 96, 104); g.fillStyle = ink; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 92); for (let x = 0; x <= 96; x += 5) g.lineTo(x, 90 + r() * 7); g.lineTo(96, H); g.fill();
      title(4, 98, 88, 29, paper); break;
    }
    case 'giant': art(0, 22, 96, 108); box(0, 0, 96, 24, paper); title(1, 1, 94, 52, c.acc, { max: 40, valign: 'top', over: true }); break;
    case 'letterbox': box(0, 0, 96, H, c.dark); art(0, 12, 96, 84); print(5, c.mid); title(4, 98, 88, 28, c.hi); break;
    case 'stack': art(0, 0, 96, H); title(6, 58, 82, 68, ink, { align: 'left', valign: 'bottom', over: true, max: 22 }); box(6, 126, 30, 2, c.acc); break;
  }

  // Years of sun and nicotine
  box(0, 0, COVER_W, H, 'rgba(58,46,16,.13)');

  // Rental strip: how well known the film is, and its year, always in the same place
  box(0, H, COVER_W, STRIP, '#0b0d0c');
  g.textBaseline = 'middle'; g.font = 'bold 10px Arial, sans-serif'; g.textAlign = 'left'; g.fillStyle = '#e8c84a'; g.fillText('★'.repeat(1 + FAME.indexOf(fame(film))), 4, H + 8);
  g.textAlign = 'right'; g.fillStyle = '#c9c4b0'; g.fillText(String(film.year ?? ''), 92, H + 8);
  // Wear: scuffed edges and creases
  for (let i = 0; i < 24; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(235,228,205,.2)' : 'rgba(0,0,0,.28)';
    g.fillRect(r() < 0.65 ? (r() < 0.5 ? 0 : 94) : r() * 96, r() * 144, 1 + r() * 2, 1 + r() * 9);
  }
  g.restore();
}

export function coverCanvas(film) {
  const cv = document.createElement('canvas'); cv.width = COVER_W; cv.height = COVER_H;
  drawCover(film, cv.getContext('2d')); return cv;
}
