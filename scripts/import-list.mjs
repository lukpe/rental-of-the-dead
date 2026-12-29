// npm run import
// Builds public/data/films.json from data/selection.txt and data/basement.txt: facts from Wikidata (CC0), short
// descriptions from Wikipedia (CC BY-SA) or data/blurbs.json (our own).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { premise, tags, yearOf } from '../src/films.js';

const local = path => new URL(`../${path}`, import.meta.url);
const lines = async path => (await readFile(local(path), 'utf8')).split('\n').map(l => l.trim()).filter(Boolean);
const upstairs = [...new Set((await lines('data/selection.txt')).filter(l => !l.startsWith('#')))];
// In the basement list a one-word heading names the shelf.
const shelfOf = new Map(); let shelf = '';
for (const l of await lines('data/basement.txt')) { if (l.startsWith('#')) shelf = l.match(/^# (\w+)$/)?.[1] ?? shelf; else shelfOf.set(l, shelf); }
const wanted = [...upstairs, ...shelfOf.keys()];
const blurbs = JSON.parse(await readFile(local('data/blurbs.json'), 'utf8').catch(() => '{}'));

// Genres Wikidata does not have yet.
const extra = {
  'Night of the Demon': ['supernatural'], 'The Pit and the Pendulum (1961 film)': ['mystery'], 'Pulse (2001 film)': ['supernatural', 'ghost'], 'The Loved Ones (film)': ['splatter', 'teen'], 'The House of the Devil (2009 film)': ['supernatural'],
  'Bone Tomahawk': ['splatter', 'western drama'], 'The Void (2016 film)': ['monster', 'body horror'], 'A Dark Song': ['supernatural', 'occult'], 'A Quiet Place Part II': ['monster', 'science fiction'], 'The Sadness': ['splatter', 'zombie'],
  Skinamarink: ['supernatural', 'psychological'], 'Infested': ['monster'], 'A Quiet Place: Day One': ['monster', 'science fiction'], 'Until Dawn (film)': ['slasher', 'supernatural'], 'Faces of Death (2026 film)': ['slasher', 'thriller'],
  'Blue Sunshine (film)': ['slasher', 'thriller'], 'Evil Dead Trap': ['slasher', 'splatter'], 'Singapore Sling (1990 film)': ['splatter', 'crime thriller'], 'Dark Waters (1993 film)': ['supernatural'], 'Gozu': ['mystery', 'comedy'],
  'The Outwaters': ['found footage'], Hagazussa: ['folk horror', 'drama'], 'Mark of the Devil (1970 film)': ['exploitation', 'drama'],
};
// Directors Wikidata has wrong or not at all.
const directed = { 'Phase IV (1974 film)': 'Saul Bass', Hagazussa: 'Lukas Feigelfeld', 'Spider Baby': 'Jack Hill', 'The Human Centipede (First Sequence)': 'Tom Six' };

const headers = { 'User-Agent': 'video-store-list-importer/1.0', Accept: 'application/json' };
const sleep = ms => new Promise(done => setTimeout(done, ms));
const cacheDir = local('node_modules/.cache/film-list/');
await mkdir(cacheDir, { recursive: true });
// Replies are cached, requests spaced out, and Retry-After obeyed: these are shared public services.
async function get(url, options = {}) {
  const slot = new URL(`${createHash('sha1').update(url + (options.body ?? '')).digest('hex')}.json`, cacheDir);
  const cached = process.env.FRESH ? null : await readFile(slot, 'utf8').catch(() => null); if (cached) return JSON.parse(cached);
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { ...options, headers, signal: AbortSignal.timeout(40000) }).catch(e => ({ ok: false, status: e.message }));
    if (r.ok) { const text = await r.text(); await writeFile(slot, text); await sleep(1000); return JSON.parse(text); }
    if (attempt >= 5) throw new Error(`${new URL(url).host} answered ${r.status}. Try again later: finished requests are cached.`);
    await sleep(Math.max(Number(r.headers?.get('retry-after')) || 0, 2) * 1000 + 1000);
  }
}
const groups = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));

// Article → Wikidata item and introduction, twenty at a time
async function articles() {
  const found = new Map();
  for (const part of [...groups(upstairs, 20), ...groups([...shelfOf.keys()], 20)]) {
    const params = new URLSearchParams({ action: 'query', prop: 'extracts|pageprops', ppprop: 'wikibase_item', exintro: 1, explaintext: 1, exlimit: 20, redirects: 1, format: 'json', formatversion: 2, titles: part.join('|') });
    const { query: q } = await get(`https://en.wikipedia.org/w/api.php?${params}`);
    const next = new Map([...(q.normalized ?? []), ...(q.redirects ?? [])].map(r => [r.from, r.to])), page = new Map(q.pages.map(p => [p.title, p]));
    for (const t of part) { let to = t; for (let i = 0; i < 3 && next.has(to); i++) to = next.get(to); const p = page.get(to); if (p?.extract && p.pageprops?.wikibase_item) found.set(t, { title: p.title, intro: p.extract, item: p.pageprops.wikibase_item }); }
  }
  return found;
}
const pages = await articles(), items = [...new Set([...pages.values()].map(p => p.item))], facts = new Map(items.map(i => [i, { ids: [], dates: [], minutes: [], directors: [], genres: [], reach: 0 }]));
for (const part of groups(items, 120)) {
  const query = `SELECT ?item ?key ?value WHERE { VALUES ?item { ${part.map(i => `wd:${i}`).join(' ')} }
    { ?item wdt:P345 ?value . BIND("ids" AS ?key) } UNION { ?item wdt:P577 ?value . BIND("dates" AS ?key) }
    UNION { ?item p:P2047/psv:P2047 [ wikibase:quantityAmount ?value ; wikibase:quantityUnit wd:Q7727 ] . BIND("minutes" AS ?key) }
    UNION { ?item wdt:P57/rdfs:label ?value . FILTER(LANG(?value) IN ("en", "mul")) BIND("directors" AS ?key) }
    UNION { ?item wdt:P136/rdfs:label ?value . FILTER(LANG(?value) = "en") BIND("genres" AS ?key) }
    UNION { ?item wikibase:sitelinks ?value . BIND("reach" AS ?key) } }`;
  const { results } = await get('https://query.wikidata.org/sparql', { method: 'POST', body: new URLSearchParams({ query, format: 'json' }) });
  for (const b of results.bindings) { const f = facts.get(b.item.value.split('/').pop()), v = b.value.value; if (b.key.value === 'reach') f.reach = Number(v); else if (!f[b.key.value].includes(v)) f[b.key.value].push(v); }
}

// Some items also carry a name in its original script: keep it only if there is no other.
const names = list => { const latin = list.filter(n => !/[^\u0000-\u024f\u1e00-\u1eff\u2010-\u201f]/.test(n)); return (latin.length ? latin : list).join(', '); };
const films = [], problems = [], unsure = [], today = new Date().toISOString();
for (const t of wanted) {
  const p = pages.get(t); if (!p) { problems.push(`no article: ${t}`); continue; }
  const f = facts.get(p.item), id = f.ids.find(i => /^tt\d+$/.test(i)), out = f.dates.sort()[0];
  if (!id || !out) { problems.push(`no ${id ? 'date' : 'IMDb link'}: ${t}`); continue; }
  if (out > today || /\bupcoming\b/.test(p.intro.slice(0, 200))) { problems.push(`not out yet: ${t} (${out.slice(0, 10)})`); continue; }
  if (films.some(o => o.id === id)) { problems.push(`twice: ${t}`); continue; }
  const lengths = f.minutes.map(Number).filter(m => m > 30 && m < 400), film = {
    id, name: p.title.replace(/\s*\([^()]*\b(?:film|movie|miniseries|video|series)\b[^()]*\)$/i, ''), year: yearOf(p.title, p.intro, Number(out.slice(0, 4))),
    reach: f.reach, minutes: lengths.length ? Math.round(Math.min(...lengths)) : null, director: directed[t] ?? names(f.directors), genres: tags([...f.genres, ...(extra[t] ?? [])], p.intro),
  };
  if (shelfOf.has(t)) film.shelf = shelfOf.get(t); // kept in the basement
  if (blurbs[id]) film.about = blurbs[id]; // written for this project where the introduction has no plot
  else { const s = premise(p.intro); film.about = s.text; film.wiki = p.title; if (!s.sure) unsure.push(film); }
  films.push(film);
}
films.sort((a, b) => a.year - b.year || b.reach - a.reach);
await mkdir(local('public/data/'), { recursive: true });
await writeFile(local('public/data/films.json'), `[\n${films.map(f => JSON.stringify(f)).join(',\n')}\n]\n`);
console.log(`${films.length} films, ${films[0].year} to ${films.at(-1).year}, written to public/data/films.json`);
if (problems.length) console.log(`Left out:\n  ${problems.join('\n  ')}`);
if (process.env.REVIEW) for (const f of unsure) console.log(`? ${f.id} ${f.name} (${f.year}): ${f.about}`);
