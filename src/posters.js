// Packs generated covers into textures, so a wall of tapes is one draw call.
import * as THREE from 'three';
import { COVER_W, COVER_H, drawCover } from './covers.js';

const COLS = 21, ROWS = 28;
export const ATLAS_CAPACITY = COLS * ROWS;
export function coverAtlas(films) {
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = Math.ceil(films.length / COLS) * COVER_H;
  const g = cv.getContext('2d'); const W = cv.width, H = cv.height;
  const cells = films.map((f, i) => {
    const x = (i % COLS) * COVER_W, y = Math.floor(i / COLS) * COVER_H; drawCover(f, g, x, y);
    return [(x + 0.5) / W, 1 - (y + COVER_H - 0.5) / H, (COVER_W - 1) / W, (COVER_H - 1) / H];
  });
  const texture = new THREE.CanvasTexture(cv);
  texture.magFilter = texture.minFilter = THREE.NearestFilter; texture.generateMipmaps = false;
  return { texture, cells };
}
