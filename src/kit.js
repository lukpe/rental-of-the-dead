// Shared by both floors: textured geometry in one draw call per material, and the tapes on the shelves.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BOX } from './layout.js';
import { coverAtlas, ATLAS_CAPACITY } from './posters.js';
import { ps1Material } from './ps1.js';

const SEG = 0.45; // big surfaces are tessellated for vertex lighting and to tame affine warp
const segs = v => Math.max(1, Math.ceil(v / SEG));
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
export const placed = (x, y, z, rotY, sx, sy, sz) => m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, rotY), sc.set(sx, sy, sz));

export function createKit() {
  const group = new THREE.Group(), batches = new Map();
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

  // Films: one instanced mesh per atlas
  const filmMeshes = [], SHELVED = new THREE.Color(1, 1, 1), SEEN = new THREE.Color(0.3, 0.32, 0.34);
  let slots = [], hovered = null;
  function stock(list) {
    slots = list;
    for (let i = 0; i < slots.length; i += ATLAS_CAPACITY) {
      const part = slots.slice(i, i + ATLAS_CAPACITY);
      const { texture, cells } = coverAtlas(part.map(s => s.film));
      const geo = new THREE.BoxGeometry(BOX.w, BOX.h, BOX.d);
      for (let k = 0; k < 16; k++) geo.attributes.uv.setX(k, 0.015); // sides smear the cover edge
      geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells.flat()), 4));
      const mesh = new THREE.InstancedMesh(geo, ps1Material(texture, { atlas: true }), part.length);
      part.forEach((s, k) => { mesh.setMatrixAt(k, placed(s.x, s.y, s.z, s.rotY, s.scale, s.scale, s.scale === 1 ? 1 : 0.6)); mesh.setColorAt(k, SHELVED); s.mesh = mesh; s.index = k; });
      mesh.frustumCulled = false; group.add(mesh); filmMeshes.push(mesh);
    }
  }
  return {
    group, interact, add, box, plane, single, note, stock,
    // Merge the static geometry. `mats` maps each batch to its texture and options.
    finish(mats) { for (const [key, list] of batches) { group.add(new THREE.Mesh(mergeGeometries(list), ps1Material(...mats[key]))); list.forEach(g => g.dispose()); } batches.clear(); },
    // Tapes marked as seen go dark on the shelf.
    markSeen(seen) {
      for (const s of slots) s.mesh.setColorAt(s.index, seen.has(s.film.id) ? SEEN : SHELVED);
      for (const m of filmMeshes) m.instanceColor.needsUpdate = true;
    },
    hover(slot) {
      if (slot === hovered) return; hovered = slot;
      for (const m of filmMeshes) m.material.uniforms.uHover.value = slot?.mesh === m ? slot.index : -1;
    },
  };
}
