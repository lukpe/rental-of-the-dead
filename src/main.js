import * as THREE from 'three';
import { shelve, runtime } from './films.js';
import { coverCanvas } from './covers.js';
import { drawTitle, TITLE_W } from './title.js';
import { drawPad, PAD_W, PAD_H } from './pad.js';
import { createMusic } from './music.js';
import { ANY, matches, choices, describe, pool, draw, loadSeen, saveSeen, loadFilter, saveFilter } from './picks.js';
import { buildStore } from './store.js';
import { createRenderer, shared } from './ps1.js';
import { collide, rayBox, EYE } from './layout.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const view = createRenderer(canvas);
const scene = new THREE.Scene(); scene.background = shared.uFog.value;
const camera = new THREE.PerspectiveCamera(62, 1, 0.06, 60); camera.rotation.order = 'YXZ';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (calm) view.post.uniforms.uGrain.value = 0.03;

const REACH = 2.4;
const keys = new Set();
const pos = { x: 0, z: 0 };
let mode = 'title';            // 'title' | 'play' | 'detail' | 'map'
let yaw = 0, pitch = 0, bob = 0, store = null, films = [], target = null, started = false;

drawTitle($('logo'));
const resize = () => {
  const scale = view.resize(camera);
  $('logo').style.width = `${Math.min(TITLE_W * (innerHeight < 800 ? 2 : Math.max(2, Math.round(scale))), innerWidth - 48)}px`;
  // The pad shares the scene's pixel size. On a phone it is larger, centred at the bottom,
  // and the middle of the view moves up into the space that is left.
  const phone = innerWidth <= 760, touch = matchMedia('(pointer: coarse)').matches;
  const pad = phone ? 0.7 * Math.max(1, Math.floor(Math.min((innerWidth - 16) / PAD_W, innerHeight * 0.48 / PAD_H))) : touch ? Math.max(2, scale) : scale;
  $('pad-art').style.width = `${PAD_W * pad}px`; $('pad-art').style.height = `${PAD_H * pad}px`;
  const covered = phone ? PAD_H * pad + 12 : 0; document.documentElement.style.setProperty('--covered', `${covered}px`);
  if (covered) camera.setViewOffset(canvas.width, canvas.height, 0, Math.round(covered / 2 / scale), canvas.width, canvas.height); else camera.clearViewOffset();
};
addEventListener('resize', resize); resize();

// ---------- Data ----------
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function stats() {
  const list = store.here.films, years = list.map(f => f.year).filter(Boolean);
  const n = list.filter(f => seen.has(f.id)).length;
  return `${plural(list.length, 'film')} · ${Math.min(...years)} to ${Math.max(...years)}${n ? ` · ${n} seen` : ''}${store.here.title ? ` · ${store.here.title}` : ''}`;
}
const seen = loadSeen(); let filter = { ...ANY };
function showPicks() {
  const list = store.here.films, n = pool(list, filter, seen).length, all = list.filter(f => matches(f, filter)).length, skipped = all - n, d = describe(filter);
  $('start-stats').textContent = $('hud-stats').textContent = stats();
  $('hud-filter').textContent = d && `Random: ${d}`;
  $('filter-count').textContent = !all ? 'No film matches. Loosen a filter.' : !n ? `You have seen ${all === 1 ? 'the only match' : `all ${all} matches`}. Loosen a filter.`
    : `${plural(n, 'film')} to pick from${skipped ? `, ${skipped} seen skipped` : ''}.`;
  $('filter-go').disabled = !n; $('filter-reset').disabled = !d;
  for (const k of ['genre', 'decade', 'fame']) $(`filter-${k}`).value = String(filter[k] || '');
}
function setFilter(next) { filter = next; saveFilter(filter); showPicks(); }
for (const k of ['genre', 'decade', 'fame']) {
  const el = $(`filter-${k}`); let mouse = false;
  el.onpointerdown = () => { mouse = true; }; el.onkeydown = () => { mouse = false; };
  el.onchange = () => {
    setFilter({ ...filter, [k]: el.value });
    if (mouse) setTimeout(() => el.blur()); // once the list has closed, so R works straight after choosing with the mouse
  };
}
$('filter-reset').onclick = () => { setFilter({ ...ANY }); $('filter-genre').focus(); };
$('filter-go').onclick = () => random();

function showSeen(film) {
  const on = seen.has(film.id); $('detail-seen').setAttribute('aria-pressed', on); $('detail-seen').textContent = on ? 'Seen ✓' : 'Mark as seen';
}
function toggleSeen() {
  const film = mode === 'detail' ? card : mode === 'play' ? target?.film : null; if (!film) return;
  const on = !seen.has(film.id);
  seen.clear(); for (const id of loadSeen()) seen.add(id); // another tab may have added some
  if (on) seen.add(film.id); else seen.delete(film.id);
  saveSeen(seen); store.markSeen(seen); showPicks(); showSeen(film);
  if (mode === 'play') say(on ? `${film.name}: marked as seen` : `${film.name}: no longer marked as seen`);
}
$('detail-seen').onclick = toggleSeen;

function open(records) {
  films = shelve(records); store = buildStore(films, { play: music.play }); scene.add(store.group);
  pos.x = store.spawn.x; pos.z = store.spawn.z; yaw = store.spawn.yaw; pitch = -0.05;
  $('enter').disabled = false;
  const placeButtons = store.places.map(p => {
    const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span');
    b.type = 'button'; b.textContent = p.name; n.textContent = plural(p.count, 'film'); b.append(' ', n);
    b.onclick = () => { if (store.here !== store.floors.store) goTo('store'); pos.x = p.x; pos.z = p.z; yaw = p.yaw; pitch = -0.2; setMode('play'); };
    li.append(b); return li;
  });
  $('place-list').replaceChildren(...placeButtons);
  const c = choices(films), fill = (id, any, list, label = x => x) => $(id).replaceChildren(new Option(any, ''), ...list.map(x => new Option(label(x), x)));
  fill('filter-genre', 'Any genre', c.genres); fill('filter-decade', 'Any decade', c.decades); fill('filter-fame', 'Famous or not', c.fames);
  filter = loadFilter(films); showPicks(); store.markSeen(seen);
}
// Move to the other floor, to the foot of the ladder or beside the hatch.
function goTo(name) {
  store.goTo(name); const at = name === 'store' ? { x: store.hatch.x, z: store.hatch.z, yaw: 0 } : store.here.spawn;
  pos.x = at.x; pos.z = at.z; collide(pos, store.here); yaw = at.yaw; pitch = -0.05; target = null; store.openHatch(false); showPicks();
}
async function boot() {
  try {
    const r = await fetch('data/films.json');
    // Vite's dev server answers a missing file with index.html and a 200.
    if (r.ok && !(r.headers.get('content-type') ?? '').includes('html')) return open(await r.json());
  } catch (e) { console.error(e); }
  $('start-stats').textContent = 'The film list is missing. Run: npm run import';
}

// ---------- Modes ----------
// The pointer is captured only while walking, so panels are always clickable.
let releasing = false; // we asked for the release, so it is not the visitor pressing Esc
const locked = () => document.pointerLockElement === canvas;
// Never for touch: a phone may grant it, then drop it at the next tap, which would look like Esc.
let touching = matchMedia('(pointer: coarse)').matches;
addEventListener('pointerdown', e => { touching = e.pointerType !== 'mouse'; }, true);
function capture() {
  if (touching) return updateHint();
  // Refused when unavailable or too soon after Esc: say so, and drag-to-look still works.
  try { canvas.requestPointerLock()?.catch?.(updateHint); } catch { updateHint(); }
}
document.addEventListener('pointerlockerror', updateHint);
let hintTimer;
function updateHint() {
  clearTimeout(hintTimer); $('hint').hidden = true;
  if (mode !== 'play' || locked()) return;
  hintTimer = setTimeout(() => { // give the browser a moment to grant capture first
    $('hint').textContent = touching ? 'Drag to look around' : 'Click to capture the mouse, or drag to look';
    $('hint').hidden = false;
  }, 350);
}

const music = createMusic();
function showMusic() { $('music').textContent = `Music: ${music.on ? 'on' : 'off'}`; $('music').setAttribute('aria-pressed', music.on); }
const toggleMusic = () => { music.toggle(); showMusic(); if (mode === 'play') say(`Music ${music.on ? 'on' : 'off'}`); };
$('music').onclick = toggleMusic; showMusic();
function setMode(next) {
  if (next !== 'title' && !store) return;
  if (next !== 'play') stopRandom();
  mode = next; keys.clear(); lightPad();
  $('start').hidden = mode !== 'title';
  $('hud').hidden = $('pad').hidden = mode === 'title';
  $('pad').classList.toggle('panel-open', mode === 'detail' || mode === 'map');
  $('detail').hidden = mode !== 'detail'; $('map').hidden = mode !== 'map';
  $('crosshair').hidden = $('prompt').hidden = mode !== 'play';
  if (mode === 'play') { started = true; $('enter').textContent = 'Resume'; document.activeElement?.blur(); if (!locked()) capture(); }
  else if (locked() && !releasing) { releasing = true; document.exitPointerLock(); }
  updateHint(); music.setMode(mode); if (mode === 'play') music.start();
  if (mode === 'map') $('place-list').querySelector('button')?.focus();
  if (mode === 'detail') $('detail-close').focus();
}
document.addEventListener('pointerlockchange', () => {
  updateHint();
  if (locked()) { if (mode !== 'play') { releasing = true; document.exitPointerLock(); } return; } // granted after a panel opened
  const ours = releasing; releasing = false;
  if (mode === 'play') { if (ours || touching) capture(); else setMode('title'); } // Esc while walking = pause
});
$('detail-next').onclick = () => random();
$('enter').onclick = () => setMode('play');
$('detail-close').onclick = $('map-close').onclick = () => setMode('play');

let card = null;
function showCard(f) {
  card = f; showSeen(f);
  $('detail-poster').src = coverCanvas(f).toDataURL(); $('detail-poster').alt = `Cover art for ${f.name}`;
  $('detail-title').textContent = f.name;
  $('detail-meta').textContent = [f.year, runtime(f.minutes), f.director].filter(Boolean).join(' · ');
  $('detail-genres').textContent = (f.genres ?? []).join(', ');
  $('detail-about').textContent = f.about ?? '';
  $('detail-link').href = f.uri;
  $('detail-source').hidden = !f.wiki; if (f.wiki) $('detail-wiki').href = `https://en.wikipedia.org/wiki/${encodeURIComponent(f.wiki.replaceAll(' ', '_'))}`;
  setMode('detail');
}
const inspect = () => {
  if (mode === 'detail') return setMode('play');
  if (mode !== 'play') return;
  if (!target) return say('There is nothing within reach.');
  if (target.goes) return climb(target.goes);
  if (target.text) return say(typeof target.text === 'function' ? target.text() : target.text);
  showCard(target.film);
};
// Walk the visitor to a random tape, let it slide off the shelf, then open its card.
const shown = new Set(); let randomTimers = [];
let climbing = false;
const stopRandom = () => { randomTimers.forEach(clearTimeout); randomTimers = []; climbing = false; $('fade').classList.remove('on'); };
function climb(name) {
  if (climbing) return;
  const down = name === 'basement', wait = calm ? 0 : down ? 800 : 0;
  stopRandom(); climbing = true; keys.clear(); lightPad(); music.play('hatch'); if (down) store.openHatch(true);
  randomTimers.push(setTimeout(() => $('fade').classList.add('on'), wait), setTimeout(() => {
    goTo(name); climbing = false; randomTimers = []; $('fade').classList.remove('on');
    if (down) say('Your flashlight dies. One bulb is still burning.');
  }, wait + (calm ? 0 : 450)));
}
function random() {
  if (!store || mode === 'title') return;
  const here = store.here, film = draw(here.films, filter, seen, shown); // from the floor the visitor is on
  if (!film) return setMode('map'); // the panel says why, and has the filters to loosen
  const pick = here.slots.find(s => s.film === film && !here.picks.includes(s)); // not its framed cover
  stopRandom(); if (mode !== 'play') setMode('play');
  $('fade').classList.add('on');
  randomTimers.push(setTimeout(() => {
    pos.x = pick.x + Math.sin(pick.rotY) * 0.95; pos.z = pick.z + Math.cos(pick.rotY) * 0.95; collide(pos, here);
    yaw = Math.atan2(pos.x - pick.x, pos.z - pick.z); pitch = Math.atan2(pick.y - EYE, Math.hypot(pos.x - pick.x, pos.z - pick.z));
    $('fade').classList.remove('on');
  }, calm ? 0 : 170), setTimeout(() => { randomTimers = []; if (mode === 'play') showCard(pick.film); }, calm ? 500 : 1300));
}
const back = () => { if (mode === 'detail' || mode === 'map') setMode('play'); else if (mode === 'play') setMode('title'); };
const map = () => { if (mode === 'map') setMode('play'); else if (mode === 'play' || mode === 'detail') setMode('map'); };
let sayTimer, saying = '';
function say(msg) { saying = msg; clearTimeout(sayTimer); sayTimer = setTimeout(() => { saying = ''; }, 3500); }

// ---------- Input ----------
// Tank controls, the same for WASD, the arrow keys and the pad: up and down walk, left and right turn.
const MOVE = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'turnL', ArrowLeft: 'turnL', KeyD: 'turnR', ArrowRight: 'turnR', ShiftLeft: 'run', ShiftRight: 'run' };
const ACTIONS = { e: ['x', inspect], x: ['x', inspect], enter: ['x', inspect], escape: ['o', back], m: ['tri', map], r: ['sq', random] };
const lit = new Set();
function lightPad() {
  const on = new Set(lit);
  for (const [key, arm] of [['up', 'up'], ['down', 'down'], ['turnL', 'left'], ['turnR', 'right']]) if (keys.has(key)) on.add(arm);
  drawPad($('pad-art'), on);
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const move = MOVE[e.code];
  if (move && mode === 'play') { keys.add(move); lightPad(); e.preventDefault(); return; }
  const key = e.key.toLowerCase(), act = ACTIONS[key];
  if (e.target.closest?.('select') && key !== 'escape') return; // typing picks an option
  if (key === 'n' && !e.repeat) return toggleMusic();
  if (key === 'v' && !e.repeat) return toggleSeen();
  if (!act || e.repeat || mode === 'title') return;
  if (key === 'enter' && e.target.closest?.('button, a')) return; // let the focused control handle it
  e.preventDefault(); lit.add(act[0]); act[1](); lightPad();
});
addEventListener('keyup', e => {
  if (MOVE[e.code]) keys.delete(MOVE[e.code]);
  const act = ACTIONS[e.key.toLowerCase()]; if (act) lit.delete(act[0]);
  lightPad();
});
addEventListener('blur', () => { keys.clear(); lit.clear(); lightPad(); });

const look = (dx, dy, k) => { yaw -= dx * k; pitch = Math.max(-1.2, Math.min(1.2, pitch - dy * k)); };
addEventListener('mousemove', e => { if (mode === 'play' && locked()) look(e.movementX, e.movementY, 0.0022); });
let drag = null;
canvas.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  if (locked()) return inspect();
  drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!drag || locked()) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (mode === 'play') { look(dx, dy, 0.004); if (drag.moved > 60) { clearTimeout(hintTimer); $('hint').hidden = true; } }
});
canvas.addEventListener('pointerup', e => {
  const tap = drag && drag.moved < 5; drag = null;
  if (tap && mode === 'play') { if (e.pointerType === 'mouse') capture(); else inspect(); }
});
canvas.addEventListener('pointercancel', () => { drag = null; });

for (const [id, fn] of [['x', inspect], ['o', back], ['tri', map], ['sq', random]]) {
  const b = $(`btn-${id}`), up = () => { lit.delete(id); lightPad(); };
  b.addEventListener('pointerdown', () => { lit.add(id); lightPad(); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, up);
  b.addEventListener('click', fn);
}
$('pad').addEventListener('contextmenu', e => e.preventDefault()); // holding a button down is walking, not a menu
// The pad's arrows work as one cross, so a thumb can
// slide between them, or rest between two to walk and turn at once.
const CROSS = { x: 0.238, y: 0.27 }, ARMS = ['up', 'down', 'turnL', 'turnR'];
document.querySelectorAll('#pad [data-move]').forEach(d => {
  let held = null;
  const steer = e => {
    const r = $('pad-art').getBoundingClientRect(), x = e.clientX - r.left - r.width * CROSS.x, y = e.clientY - r.top - r.height * CROSS.y;
    if (mode !== 'play' || Math.hypot(x, y) < r.width * 0.02) return;
    const on = { up: -y > Math.abs(x) * 0.41, down: y > Math.abs(x) * 0.41, turnL: -x > Math.abs(y) * 0.41, turnR: x > Math.abs(y) * 0.41 };
    for (const k of ARMS) if (on[k]) keys.add(k); else keys.delete(k);
    lightPad();
  };
  const stop = e => { if (e.pointerId !== held) return; held = null; for (const k of ARMS) keys.delete(k); lightPad(); };
  d.addEventListener('pointerdown', e => { held = e.pointerId; d.setPointerCapture(held); steer(e); });
  d.addEventListener('pointermove', e => { if (e.pointerId === held) steer(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) d.addEventListener(ev, stop);
});

// ---------- Loop ----------
const dir = new THREE.Vector3(), right = new THREE.Vector3();
function aim() {
  const o = camera.position.toArray(), d = dir.toArray();
  let best = REACH, hit = null;
  for (const b of store.here.blockers) best = Math.min(best, rayBox(o, d, b) + 0.02);
  for (const s of store.here.slots) { const t = rayBox(o, d, s.box); if (t < best) { best = t; hit = s; } }
  for (const s of store.here.interact) { const t = rayBox(o, d, s.box); if (t < best) { best = t; hit = s; } }
  // Standing on the hatch, looking down is enough: it is too close to aim at.
  const u = store.here.underfoot;
  if (u && !hit?.film && pitch < -0.8 && pos.x > u.box.min[0] && pos.x < u.box.max[0] && pos.z > u.box.min[2] && pos.z < u.box.max[2]) return u;
  return hit;
}
const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
const timer = new THREE.Timer(); timer.connect(document);

function frame(step) {
  timer.update();
  const real = step ?? Math.min(timer.getDelta(), 0.25), dt = Math.min(real, 0.05), t = timer.getElapsed(); shared.uTime.value = calm ? 0 : t;
  if (!store) { view.render(scene, camera, calm); return; }
  if (mode === 'play') {
    yaw += ((keys.has('turnL') ? 1 : 0) - (keys.has('turnR') ? 1 : 0)) * 1.9 * dt;
    const ahead = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0);
    if (ahead && !climbing) {
      const v = ahead * (keys.has('run') ? 3.2 : 1.75) * dt;
      pos.x -= Math.sin(yaw) * v; pos.z -= Math.cos(yaw) * v;
      collide(pos, store.here); bob += dt * (keys.has('run') ? 11 : 7);
    }
  }
  const sway = mode === 'title' && !started && !calm ? Math.sin(t * 0.25) * 0.22 : 0;
  camera.position.set(pos.x, EYE + (calm ? 0 : Math.sin(bob) * 0.018), pos.z);
  camera.rotation.set(pitch, yaw + sway, 0); camera.updateMatrixWorld();
  camera.getWorldDirection(dir); right.set(Math.cos(yaw + sway), 0, -Math.sin(yaw + sway));
  shared.uFlashPos.value.copy(camera.position).addScaledVector(right, 0.14); shared.uFlashPos.value.y -= 0.22;
  shared.uFlashDir.value.copy(dir).multiplyScalar(2.2).addScaledVector(right, -0.14); shared.uFlashDir.value.y += 0.22; shared.uFlashDir.value.normalize();

  if (mode === 'play') {
    const next = aim(); if (next !== target) saying = '';
    target = next; store.here.hover(target?.film ? target : null);
    const film = target?.film;
    setText($('prompt'), saying || (film ? `${film.name}${film.year ? ` (${film.year})` : ''}${seen.has(film.id) ? ' · seen' : ''}` : target?.label ?? ''));
    $('crosshair').classList.toggle('on', !!target);
    if (store.here === store.floors.store) store.secrets.watch(real, target, camera.position, dir);
  }
  store.update(t, camera.position, calm, real);
  view.render(scene, camera, calm);
}

// Dev-only hook for playtesting from the console.
if (import.meta.env.DEV) window.__store = { get plan() { return store; }, get mode() { return mode; }, get target() { return target; }, get yaw() { return yaw; }, get keys() { return [...keys]; }, pos, info: view.renderer.info, music, frame, face(y, p = 0) { yaw = y; pitch = p; } };
setTimeout(() => { if (music.on) music.prepare(); }, 600); // synthesise while the title is up
boot().finally(() => view.renderer.setAnimationLoop(() => frame()));
