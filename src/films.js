// The film list: genres, descriptions, decades and how well known a film is.

// Wikidata's many genre names → the ones on offer here. Subgenres come first.
const TAGS = [
  ['Slasher', /slasher|giallo/], ['Zombies', /zombie/], ['Vampires', /vampire/], ['Monsters', /monster|kaiju|werewol|\bnatural horror|creature/], ['Supernatural', /supernatural|ghost|haunted|demon|occult|religious horror/],
  ['Psychological', /psychological/], ['Body horror', /body horror/], ['Folk horror', /folk horror/], ['Found footage', /found.footage/], ['Splatter', /splatter|gore|exploitation|torture/],
  ['Comedy', /comed|parody|satir/], ['Sci-fi', /science fiction|sci-fi|dystopia|alien/], ['Mystery', /mystery|detective|whodunit/], ['Thriller', /thriller|suspense/], ['Fantasy', /fantas/], ['Action', /action|adventure|martial/],
  ['Teen', /teen|coming.of.age/], ['Drama', /drama|romance|romantic|tragedy/], ['Musical', /music/], ['Animated', /animat|anime|stop.motion/], ['Silent', /silent/],
];
export function tags(genres, intro = '') {
  const first = intro.split(/(?<=[a-z)])\.\s/)[0], text = [...genres, (first.match(/\b(?:is|was) an? (.*?)\b(?:film|movie)\b/)?.[1] ?? '')].join(' | ').toLowerCase();
  return TAGS.filter(([, re]) => re.test(text)).map(([name]) => name);
}

// The year in the article's title or first sentence, else that of the first release.
export function yearOf(title, intro, released) {
  const said = Number(title.match(/\((\d{4}) /)?.[1] ?? intro.slice(0, 400).match(/\b(?:is|was) an? (?:upcoming )?(\d{4})\b/)?.[1]);
  return said || released;
}

// The sentences of an encyclopedia introduction that say what a film is about, rather than who
// made it or how it sold. Returns { text, sure }: `sure` is false when none really does.
const PLOT = /\b(follows|tells the (?:story|tale)|cent(?:er|re)s (?:on|around)|(?:the|its|film's) (?:plot|story|storyline|premise|narrative)|about an?\b|in which|revolves around|concerns|focus(?:es|ing) on|depicts|chronicles|portrays|is set (?:in|on|during|after))/i;
const EVENT = /\b(who|when|after|while|discovers?|finds?|becomes?|must|terrori[sz]e[sd]?|stalk(?:s|ed|ing)?|haunt(?:s|ed|ing)?|trapped|survive|survivors?|encounters?|killers?|murder(?:s|ed|er)?|moves? (?:in|to)|family|friends|couple|group|attack(?:s|ed)?|possessed|kidnap\w*|escape|mysterious|strange)\b/gi;
const DULL = /\b(box office|gross(?:ed|ing)|critics?|critical|reviews?|premiered|sequels?|prequel|remake|franchise|budget|awards?|nominat\w+|festival|filmed|filming|screenplay|produced by|soundtrack|theatrical\w*|streaming|reception|cult (?:film|following|classic)|considered|regarded|influen\w+|directorial debut|distributed|DVD|MPAA|censor\w*|banned|principal photography|installment|instalment)\b/gi;
export function premise(intro, limit = 340) {
  const text = intro.replace(/\s+/g, ' ').replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, '').replace(/ ([,.;])/g, '$1').trim();
  const all = text.replace(/\b(Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|No|Vol|[A-Z])\.\s/g, '$1.\uE000').match(/[^.!?]+(?:[.!?](?!\s|$|["”'])[^.!?]*)*[.!?]+["”']?(?=\s|$)/g)?.map(s => s.replaceAll('\uE000', ' ').trim()) ?? [];
  if (!all.length) return { text: text.slice(0, limit), sure: false };
  const rate = s => (PLOT.test(s) ? 3 : 0) + Math.min(3, (s.match(EVENT) ?? []).length) - 2 * (s.match(DULL) ?? []).length - (/\b(?:directed|written) (?:and \w+ )?by\b/i.test(s) ? 2 : 0);
  const rated = all.map(rate); let at = rated.indexOf(Math.max(...rated));
  const sure = rated[at] >= 3;
  while (at > 0 && /^(?:He|She|They|His|Her|Their|There|This|When they|However|But|Soon)\b/.test(all[at]) && rated[at - 1] > 0) at--;
  let out = all[at];
  for (let k = at + 1; k < all.length && rated[k] >= 2 && out.length + all[k].length < limit; k++) out += ` ${all[k]}`;
  // "Starring A, B and C, the film follows…" → "The film follows…"
  out = out.replace(/^(?:Starring|Based on|Loosely based on|Directed by|Adapted by|Presented as|Filmed as|Borrowing|Picking up|An? [\w-]+ co-production)\b.*?, ((?:the|its|it) (?:film|plot|story|screenplay|film's plot|focuses|follows|centers|tells|stars)\b)/i, (_, rest) => rest[0].toUpperCase() + rest.slice(1));
  return { text: out, sure };
}

// Shelf order: oldest decade first, then by year, best known first.
// Films with a `shelf` are kept in the basement and come last.
export function shelve(records) {
  return records.map(f => ({ ...f, section: f.year ? `${Math.floor(f.year / 10) * 10}s` : 'Undated', uri: `https://www.imdb.com/title/${f.id}/` }))
    .sort((a, b) => !!a.shelf - !!b.shelf || (a.year ?? 9999) - (b.year ?? 9999) || (b.reach ?? 0) - (a.reach ?? 0));
}

// How well known a film is, going by how many Wikipedia languages have an article on it.
export const FAME = ['Hidden gem', 'Well known', 'Famous'];
export const fame = ({ reach = 0 }) => FAME[reach >= 40 ? 2 : reach >= 20 ? 1 : 0];
export const runtime = m => (m ? [m >= 60 && `${Math.floor(m / 60)}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(' ') : '');
