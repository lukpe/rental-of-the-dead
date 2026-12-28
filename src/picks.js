// What the random button may pick: filters, films marked as seen, and what came up already.
import { FAME, fame } from './films.js';

export const ANY = { genre: '', decade: '', fame: '' };

export const matches = (film, { genre, decade, fame: level }) =>
  (!genre || (film.genres ?? []).includes(genre)) && (!decade || film.section === decade) && (!level || fame(film) === level);

// The choices this list offers, most common genre first.
export function choices(films) {
  const count = {}; for (const f of films) for (const g of f.genres ?? []) count[g] = (count[g] ?? 0) + 1;
  return { genres: Object.keys(count).sort((a, b) => count[b] - count[a] || a.localeCompare(b)), decades: [...new Set(films.map(f => f.section))], fames: FAME.filter(l => films.some(f => fame(f) === l)) };
}
// Saved filters may be damaged, or come from another list.
export function cleanFilter(raw, films) {
  const c = choices(films), r = raw && typeof raw === 'object' ? raw : {};
  return { genre: c.genres.includes(r.genre) ? r.genre : '', decade: c.decades.includes(r.decade) ? r.decade : '', fame: c.fames.includes(r.fame) ? r.fame : '' };
}
export const describe = ({ genre, decade, fame: level }) => [genre, decade, level].filter(Boolean).join(', ');

export const pool = (films, filter, seen) => films.filter(f => matches(f, filter) && !seen.has(f.id));

// Every film in the pool comes up once before any comes up twice. `shown` is kept up to date.
export function draw(films, filter, seen, shown, random = Math.random) {
  const all = pool(films, filter, seen); if (!all.length) return null;
  let fresh = all.filter(f => !shown.has(f.id));
  if (!fresh.length) {
    const last = [...shown].at(-1);
    for (const f of all) shown.delete(f.id);
    fresh = all.length > 1 ? all.filter(f => f.id !== last) : all; // not the same film twice running
  }
  const pick = fresh[Math.floor(random() * fresh.length)];
  shown.delete(pick.id); shown.add(pick.id); return pick;
}

// Kept in this browser only. Storage can be blocked, full or hold junk: then it lasts for this visit.
// The project used to be called Letterbuster: marks saved under that name still count.
const read = key => { try { return JSON.parse(localStorage.getItem(key) ?? localStorage.getItem(key.replace('rental-', 'letterbuster-'))); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* this visit only */ } };
export const SEEN_KEY = 'rental-seen', FILTER_KEY = 'rental-filter';
export const loadSeen = () => { const v = read(SEEN_KEY); return new Set(Array.isArray(v) ? v.filter(id => typeof id === 'string') : []); };
export const saveSeen = seen => write(SEEN_KEY, [...seen]);
export const loadFilter = films => cleanFilter(read(FILTER_KEY), films);
export const saveFilter = filter => write(FILTER_KEY, filter);
