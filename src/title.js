// The logo, drawn the way a PS1 title was: a small, dithered, 16-shade picture stretched up.
import { rand } from './covers.js';
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const TITLE_W = 232, TITLE_H = 92;

export function drawTitle(canvas) {
  canvas.width = TITLE_W; canvas.height = TITLE_H;
  const g = canvas.getContext('2d', { willReadFrequently: true }), r = rand(31), FONT = 'Georgia, "Times New Roman", serif';
  // Letters are laid out one by one so that they sit slightly uneven.
  const line = (text, size, x, y, gap, width) => {
    g.font = `bold ${size}px ${FONT}`; g.textBaseline = 'alphabetic';
    const natural = [...text].reduce((w, c) => w + g.measureText(c).width + gap, 0), k = Math.min(1, width / natural);
    for (const c of text) { g.save(); g.translate(x, y + Math.round((r() - 0.5) * 2)); g.scale(k, 1); g.fillText(c, 0, 0); g.restore(); x += (g.measureText(c).width + gap) * k; }
  };
  g.fillStyle = '#fff'; line('RENTAL OF THE', 27, 3, 27, 1, 224); line('DEAD', 66, 2, 78, 3, 226);
  const mask = g.getImageData(0, 0, TITLE_W, TITLE_H).data, on = (x, y) => x >= 0 && y >= 0 && x < TITLE_W && y < TITLE_H && mask[(y * TITLE_W + x) * 4 + 3] > 120;
  const solid = Uint8Array.from({ length: TITLE_W * TITLE_H }, (_, i) => (on(i % TITLE_W, Math.floor(i / TITLE_W)) ? 1 : 0)), at = (x, y) => x >= 0 && y >= 0 && x < TITLE_W && y < TITLE_H && solid[y * TITLE_W + x];
  for (let i = 0; i < 90; i++) { const x = Math.floor(r() * TITLE_W), y = Math.floor(r() * TITLE_H), w = 1 + Math.floor(r() * 3); for (let k = 0; k < w; k++) if (x + k < TITLE_W) solid[y * TITLE_W + x + k] = 0; } // chips
  for (let i = 0; i < 26; i++) { // blood running off the big word
    const x = 4 + Math.floor(r() * (TITLE_W - 10)); let y = 77; while (y > 36 && !at(x, y)) y--;
    if (y > 70) for (let k = 0, q = 3 + r() * 10; k < q && y + k < TITLE_H - 2; k++) { solid[(y + k) * TITLE_W + x] = 1; if (k < q * 0.6) solid[(y + k) * TITLE_W + x + 1] = 1; }
  }
  const out = g.createImageData(TITLE_W, TITLE_H), BONE = [232, 226, 200], ASH = [104, 104, 84], RED = [206, 44, 30], CLOT = [74, 10, 10];
  for (let y = 0, i = 0; y < TITLE_H; y++) for (let x = 0; x < TITLE_W; x++, i += 4) {
    if (at(x, y)) {
      const big = y > 30, t = big ? Math.max(0, y - 32) / 48 : (y - 6) / 22, [a, b] = big ? [RED, CLOT] : [BONE, ASH];
      const edge = !at(x - 1, y) || !at(x, y - 1) ? 0.35 : !at(x + 1, y) || !at(x, y + 1) ? -0.3 : 0, d = (BAYER[((y & 3) << 2) + (x & 3)] / 16 - 0.47) * 0.3;
      const k = Math.max(0, Math.min(1, Math.round((t + d - edge) * 6) / 6)); // seven shades
      for (let c = 0; c < 3; c++) out.data[i + c] = a[c] + (b[c] - a[c]) * k; out.data[i + 3] = 255;
    } else if (at(x - 2, y - 2) || at(x - 1, y - 1)) out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
}
