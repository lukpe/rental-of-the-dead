// Small procedural textures: grimy, tiling, nearest-filtered.
import * as THREE from 'three';
import { rand } from './covers.js';

function make(w, h, seed, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), r = rand(seed); draw(g, r, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function noise(g, r, w, h, n, dark = 0.25, light = 0.08) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.65 ? `rgba(0,0,0,${r() * dark})` : `rgba(210,205,170,${r() * light})`;
    g.fillRect(Math.floor(r() * w), Math.floor(r() * h), 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 3));
  }
}
function stain(g, x, y, rad, rgb, a) {
  const s = g.createRadialGradient(x, y, 0, x, y, rad); s.addColorStop(0, `rgba(${rgb},${a})`); s.addColorStop(0.75, `rgba(${rgb},${a * 0.7})`); s.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = s; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
}
function drips(g, r, w, h, n, rgb, a) {
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * w), len = h * (0.15 + r() * 0.6), s = g.createLinearGradient(0, 0, 0, len);
    s.addColorStop(0, `rgba(${rgb},${a})`); s.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = s; g.fillRect(x, 0, 1 + Math.floor(r() * 3), len);
  }
}

export const textures = () => ({
  carpet: make(64, 64, 11, (g, r) => {
    g.fillStyle = '#2f3a40'; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 22; i++) { g.fillStyle = ['#6b4a35', '#3f6b52', '#77703c', '#54424f'][i % 4]; g.fillRect(r() * 60, r() * 60, 2 + r() * 5, 1 + r() * 3); }
    stain(g, 20, 40, 17, '18,12,8', 0.65); stain(g, 48, 14, 12, '30,20,10', 0.5); noise(g, r, 64, 64, 900, 0.4);
  }),
  // Whole wall height: peeling paint over wood panelling.
  wall: make(128, 128, 5, (g, r) => {
    g.fillStyle = '#6c705c'; g.fillRect(0, 0, 128, 128); noise(g, r, 128, 80, 900, 0.16);
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#4c4b3c' : '#85826a'; const x = r() * 128, y = r() * 66; for (let k = 0; k < 7; k++) g.fillRect(x + r() * 12, y + r() * 12, 2 + r() * 7, 2 + r() * 6); }
    drips(g, r, 128, 80, 16, '38,24,12', 0.6);
    g.fillStyle = '#3c2d1f'; g.fillRect(0, 80, 128, 48);
    for (let x = 0; x < 128; x += 16) { g.fillStyle = '#1c140d'; g.fillRect(x, 80, 1, 48); g.fillStyle = '#4c3926'; g.fillRect(x + 1, 80, 1, 48); }
    g.fillStyle = '#241a11'; g.fillRect(0, 78, 128, 4); g.fillStyle = '#17110b'; g.fillRect(0, 121, 128, 7);
    noise(g, r, 128, 128, 1300, 0.3); stain(g, 90, 124, 30, '8,10,6', 0.7); stain(g, 30, 2, 26, '30,18,8', 0.6);
  }),
  ceiling: make(64, 64, 23, (g, r) => {
    g.fillStyle = '#5d5f52'; g.fillRect(0, 0, 64, 64); noise(g, r, 64, 64, 700, 0.3);
    stain(g, 18, 44, 14, '70,42,14', 0.7); g.fillStyle = '#070807'; g.fillRect(33, 1, 30, 30);
    g.fillStyle = '#2a2c26'; g.fillRect(0, 0, 64, 1); g.fillRect(0, 32, 64, 1); g.fillRect(0, 0, 1, 64); g.fillRect(32, 0, 1, 64);
  }),
  metal: make(64, 64, 31, (g, r) => {
    g.fillStyle = '#4b5250'; g.fillRect(0, 0, 64, 64); noise(g, r, 64, 64, 500, 0.3);
    for (let i = 0; i < 8; i++) stain(g, r() * 64, r() * 64, 3 + r() * 8, '104,48,20', 0.75);
    drips(g, r, 64, 64, 7, '90,40,16', 0.6);
  }),
  dark: make(32, 32, 37, (g, r) => { g.fillStyle = '#232624'; g.fillRect(0, 0, 32, 32); noise(g, r, 32, 32, 260, 0.4); }),
  wood: make(64, 64, 41, (g, r) => {
    g.fillStyle = '#4a3322'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) { g.fillStyle = `rgba(${r() < 0.5 ? '20,12,6' : '110,78,48'},${r() * 0.4})`; g.fillRect(0, y, 64, 1 + r() * 2); }
    stain(g, 40, 30, 14, '10,6,4', 0.6); noise(g, r, 64, 64, 300, 0.3);
  }),
  // The basement: damp stone, stained concrete, a drain, and the hatch seen shut and open
  stone: make(96, 96, 83, (g, r) => {
    g.fillStyle = '#2b2a26'; g.fillRect(0, 0, 96, 96);
    for (let y = 0, k = 0; y < 96; y += 12, k++) for (let x = -(k % 2) * 12; x < 96; x += 24) { g.fillStyle = ['#6d675b', '#5e594f', '#78705f', '#544f47'][Math.floor(r() * 4)]; g.fillRect(x + 1, y + 1, 22, 10); }
    drips(g, r, 96, 96, 14, '16,20,12', 0.6); stain(g, 22, 70, 22, '26,38,18', 0.6); stain(g, 74, 30, 16, '10,8,6', 0.6); noise(g, r, 96, 96, 1300, 0.35);
  }),
  concrete: make(64, 64, 89, (g, r) => { g.fillStyle = '#5a564d'; g.fillRect(0, 0, 64, 64); stain(g, 40, 22, 16, '20,16,10', 0.6); stain(g, 14, 50, 12, '44,18,10', 0.4); g.fillStyle = '#26231f'; for (let x = 0, y = 34; x < 64; x += 2) { g.fillRect(x, y, 2, 1); y += Math.floor(r() * 3) - 1; } noise(g, r, 64, 64, 900, 0.4); }),
  drain: make(32, 32, 97, (g, r) => { g.fillStyle = '#4b4a45'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#050505'; for (let x = 4; x < 28; x += 5) g.fillRect(x, 4, 3, 24); noise(g, r, 32, 32, 160, 0.4); }),
  boards: make(64, 64, 101, (g, r) => { for (let x = 0; x < 64; x += 16) { g.fillStyle = ['#6a4a2e', '#5b3f27', '#74522f', '#604329'][x / 16]; g.fillRect(x, 0, 16, 64); g.fillStyle = '#1a1009'; g.fillRect(x, 0, 1, 64); } g.fillStyle = '#3b2817'; g.fillRect(0, 9, 64, 7); g.fillRect(0, 48, 64, 7); noise(g, r, 64, 64, 420, 0.35); }),
  shaft: make(32, 32, 103, g => { g.fillStyle = '#020202'; g.fillRect(0, 0, 32, 32); for (const [y, k] of [[27, 80], [20, 52], [14, 30], [9, 14]]) { g.fillStyle = `rgb(${k},${k * 0.75},${k * 0.5})`; g.fillRect(9, y, 14, 2); g.fillRect(8, y - 5, 1, 7); g.fillRect(23, y - 5, 1, 7); } }),
  carton: make(32, 32, 43, (g, r) => { g.fillStyle = '#7a6040'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#978463'; g.fillRect(13, 0, 6, 32); noise(g, r, 32, 32, 220, 0.35); }),
  plastic: make(32, 32, 47, (g, r) => { g.fillStyle = '#8b8873'; g.fillRect(0, 0, 32, 32); noise(g, r, 32, 32, 200, 0.25); g.fillStyle = '#4c4a3e'; for (let y = 4; y < 14; y += 3) g.fillRect(4, y, 24, 1); }),
  white: make(4, 4, 1, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4); }),
  tape: make(16, 64, 53, (g, r) => {
    g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, 16, 64); g.fillStyle = '#fff8e0'; g.fillRect(3, 12, 10, 34);
    g.fillStyle = '#777'; for (let y = 17; y < 42; y += 4) g.fillRect(6, y, 1 + r() * 5, 2); noise(g, r, 16, 64, 120, 0.4);
  }),
  // Storefront: nothing outside but fog and one street lamp.
  window: make(128, 96, 59, (g, r) => {
    const s = g.createLinearGradient(0, 0, 0, 96); s.addColorStop(0, '#565d58'); s.addColorStop(1, '#7c827a'); g.fillStyle = s; g.fillRect(0, 0, 128, 96);
    g.fillStyle = 'rgba(40,46,43,.55)'; g.fillRect(88, 14, 2, 82); g.fillRect(76, 14, 14, 2); stain(g, 78, 20, 17, '214,206,160', 0.6);
    g.fillStyle = 'rgba(40,46,43,.3)'; g.fillRect(12, 40, 34, 56); g.fillRect(50, 52, 20, 44);
    drips(g, r, 128, 96, 24, '30,34,28', 0.35); noise(g, r, 128, 96, 600, 0.12);
    g.fillStyle = '#16181a'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 92, 128, 4); g.fillRect(0, 0, 3, 96); g.fillRect(125, 0, 3, 96); g.fillRect(62, 0, 4, 96);
  }),
  door: make(64, 128, 61, (g, r) => {
    g.fillStyle = '#1b1f1f'; g.fillRect(0, 0, 64, 128); g.fillStyle = '#6a716a'; g.fillRect(8, 8, 48, 74); drips(g, r, 64, 82, 14, '20,24,20', 0.6);
    g.fillStyle = '#a63322'; g.fillRect(17, 34, 30, 14); g.fillStyle = '#e8dfc4'; g.font = 'bold 9px Arial'; g.textAlign = 'center'; g.fillText('CLOSED', 32, 45, 26);
    g.fillStyle = '#8c8a78'; g.fillRect(50, 86, 5, 16); noise(g, r, 64, 128, 500, 0.4);
  }),
  static: make(64, 48, 67, (g, r) => {
    for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) { const v = Math.floor(30 + r() * 150); g.fillStyle = `rgb(${v * 0.8},${v},${v})`; g.fillRect(x, y, 1, 1); }
  }),
  gumballs: make(32, 32, 71, (g, r) => { g.fillStyle = '#1c1714'; g.fillRect(0, 0, 32, 32); for (let i = 0; i < 60; i++) { g.fillStyle = ['#8c3126', '#a08a35', '#3d6a54', '#8d877a'][i % 4]; g.fillRect(r() * 30, r() * 30, 3, 3); } }),
  standee: make(64, 160, 73, (g, r) => {
    g.fillStyle = '#6e2418'; g.fillRect(0, 0, 64, 160); g.fillStyle = '#c9a24a'; g.fillRect(4, 6, 56, 22);
    g.fillStyle = '#1b100a'; g.font = 'bold 13px Arial'; g.textAlign = 'center'; g.fillText('RENT ME', 32, 22, 52);
    g.fillStyle = '#0d0908'; g.beginPath(); g.ellipse(32, 62, 13, 18, 0, 0, 7); g.fill(); g.fillRect(12, 80, 40, 80); g.fillRect(6, 88, 52, 34);
    g.fillStyle = '#8f8672'; g.beginPath(); g.ellipse(32, 63, 9, 13, 0, 0, 7); g.fill(); // the face has been scratched out
    g.strokeStyle = '#0d0908'; g.lineWidth = 2; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(20 + r() * 24, 50 + r() * 26); g.lineTo(20 + r() * 24, 50 + r() * 26); g.stroke(); }
    noise(g, r, 64, 160, 700, 0.4);
  }),
});

export function signTexture(lines, { w = 128, h = 32, bg = '#17201b', color = '#7fd08d', border = '#0a0d0b', px = 20, seed = 3, face = '"Arial Narrow", Arial' } = {}) {
  return make(w, h, seed + lines.join('').length, (g, r) => {
    if (bg) { g.fillStyle = border; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(2, 2, w - 4, h - 4); }
    g.fillStyle = color; g.font = `bold ${px}px ${face}, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + 1 + (i - (lines.length - 1) / 2) * (px + 2), w - 8));
    if (bg) noise(g, r, w, h, w * h / 14, 0.45);
  });
}
