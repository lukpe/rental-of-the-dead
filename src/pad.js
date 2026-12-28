// The gamepad HUD, plotted pixel by pixel at the scene's own resolution.
export const PAD_W = 86, PAD_H = 76;

const DPAD = [20, 20], FACE = [65, 20];
const BUTTONS = { tri: [0, -8, '#46c79b'], o: [8, 0, '#e2513f'], x: [0, 8, '#8fb0ea'], sq: [-8, 0, '#e08fc0'] };
const GLYPHS = {
  tri: ['..#..', '.#.#.', '.#.#.', '#...#', '#####'],
  o: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  x: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  sq: ['#####', '#...#', '#...#', '#...#', '#####'],
};
const FONT = { // 5 high, 3 to 5 wide, only the letters the labels need
  A: ['###', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '###'], C: ['###', '#..', '#..', '#..', '###'],
  E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'], G: ['###', '#..', '#.#', '#.#', '###'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'], K: ['#.#', '#.#', '##.', '#.#', '#.#'],
  L: ['#..', '#..', '#..', '#..', '###'], M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], N: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'], O: ['###', '#.#', '#.#', '#.#', '###'], R: ['##.', '#.#', '##.', '#.#', '#.#'],
  P: ['###', '#.#', '###', '#..', '#..'], S: ['###', '#..', '###', '..#', '###'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
};
const PLASTIC = ['#3d3c3a', '#6a6964', '#8e8c85', '#aeaca3', '#cbc8bd'];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Distance to a limb that tapers from radius ra to rb.
const limb = (x, y, ax, ay, ra, bx, by, rb) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) - (ra + (rb - ra) * t);
};
// Two round pods, a slim bridge, and thick grips that grow out of the pods and splay outwards.
const body = (x, y) => Math.min(
  limb(x, y, 20, 21, 11.5, 65, 21, 11.5), Math.hypot(x - 20, y - 20) - 16.5, Math.hypot(x - 65, y - 20) - 16.5,
  limb(x, y, 18, 25, 14.5, 10.5, 48, 9.5), limb(x, y, 67, 25, 14.5, 74.5, 48, 9.5),
);
// The d-pad is four separate arrows pointing at the centre. Returns the arm under a pixel.
const dpadArm = (x, y) => {
  const dx = x - DPAD[0], dy = y - DPAD[1], a = Math.max(Math.abs(dx), Math.abs(dy)), b = Math.min(Math.abs(dx), Math.abs(dy));
  if (a < 3 || a > 10 || b > Math.min(3, a - 2)) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
};

// `lit` is a Set of: tri, o, x, sq, up, down, left, right.
export function drawPad(canvas, lit) {
  if (canvas.width !== PAD_W) { canvas.width = PAD_W; canvas.height = PAD_H; }
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, PAD_W, PAD_H);
  const dot = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const bitmap = (rows, x, y, c) => rows.forEach((row, j) => [...row].forEach((p, i) => { if (p === '#') dot(x + i, y + j, c); }));
  const text = (s, x, y, c) => { // returns the x after the last letter
    for (const ch of s) { bitmap(FONT[ch], x + 1, y + 1, '#050605'); bitmap(FONT[ch], x, y, c); x += FONT[ch][0].length + 1; }
    return x;
  };

  // Shoulder buttons, peeking over the top edge
  for (const x of [11, 56]) { dot(x, 1, '#191918', 18, 6); dot(x + 1, 2, '#8e8c85', 16, 4); dot(x + 1, 2, '#cbc8bd', 16, 1); }

  // Moulded plastic: outline, then light from the upper left, dithered to five greys.
  for (let y = 0; y < 59; y++) {
    for (let x = 0; x < PAD_W; x++) {
      const d = body(x, y);
      if (d > 0) continue;
      if (d > -1.1) { dot(x, y, '#191918'); continue; }
      const edge = Math.max(0, 1 + d / 5);
      const nx = body(x + 1, y) - body(x - 1, y), ny = body(x, y + 1) - body(x, y - 1);
      const recess = Math.min(Math.hypot(x - 20, y - 20), Math.hypot(x - 65, y - 20)) < 14 ? 0.7 : 0;
      const shade = 3.1 - recess - edge * (nx * 0.55 + ny * 0.95) - y * 0.013;
      dot(x, y, PLASTIC[Math.max(0, Math.min(4, Math.floor(shade + BAYER[(y & 3) * 4 + (x & 3)] / 16)))]);
    }
  }

  for (let y = 10; y <= 30; y++) {
    for (let x = 10; x <= 30; x++) {
      const arm = dpadArm(x, y);
      if (!arm) continue;
      const rim = !dpadArm(x + 1, y) || !dpadArm(x, y + 1), top = !dpadArm(x - 1, y) || !dpadArm(x, y - 1);
      dot(x, y, rim ? '#0c0c0d' : lit.has(arm) ? '#f4f0e0' : top ? '#5c5c61' : '#2b2b2e');
    }
  }

  // Select and start
  dot(38, 25, '#222224', 5, 2); dot(38, 27, '#d8d5ca', 5, 1);
  bitmap(['#..', '###', '#..'], 47, 24, '#222224');

  for (const [id, [ox, oy, c]] of Object.entries(BUTTONS)) {
    const cx = FACE[0] + ox, cy = FACE[1] + oy, on = lit.has(id);
    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const r = Math.hypot(x, y);
        if (r <= 4.5) dot(cx + x, cy + y, r > 3.7 ? (x + y < 0 ? '#59595e' : '#09090a') : on ? '#e9e5d6' : '#242427');
      }
    }
    bitmap(GLYPHS[id], cx - 2, cy - 2, on ? '#191918' : c);
  }

  const label = (id, key, what, x, y) => {
    bitmap(GLYPHS[id], x, y, BUTTONS[id][2]);
    text(what, text(key, x + 7, y, '#e4dfcb') + 2, y, '#98967f');
  };
  label('tri', 'M', 'MAP', 1, 62); label('o', 'ESC', 'BACK', 46, 62);
  label('x', 'E', 'INSPECT', 1, 70); label('sq', 'R', 'RANDOM', 46, 70);
}
