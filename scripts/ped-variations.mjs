// Builds data/gta6/ped-variations.json: per character kit of peds.json, the looks it holds and what they wear per slot.
//   node scripts/ped-variations.mjs <peds.tsv> [peds.json]
// <peds.tsv> is the output of `openrage-cli rpf9 catalogue peds <build>/packs.rpf`: a line per character set of a kit,
// with its tags and each asset kit it wears as slot/kit/state/drawable. A slot's parts are its distinct drawables (the
// kit's own name where it states none), its variants the distinct kit-and-state pairs worn, each a texture or tint set.
import { readFileSync, writeFileSync } from 'node:fs';

const [tsvFile, pedsFile = 'data/gta6/peds.json'] = process.argv.slice(2);
if (!tsvFile) { console.error('usage: node scripts/ped-variations.mjs <peds.tsv> [peds.json]'); process.exit(1); }
const listed = new Set(JSON.parse(readFileSync(pedsFile, 'utf8')).rows.map(r => r[0]));
const [header, ...lines] = readFileSync(tsvFile, 'utf8').split(/\r?\n/).filter(Boolean);
const col = Object.fromEntries(header.split('\t').map((name, i) => [name, i]));

const byKit = new Map();
for (const line of lines) {
  const c = line.split('\t'), kit = c[col.kit];
  if (!listed.has(kit)) continue;
  const k = byKit.get(kit) || { characters: 0, slots: new Map(), tags: new Map() };
  k.characters++;
  for (const tag of c[col.tags].split(';').filter(Boolean)) {
    const [key, values] = tag.split('=');
    const set = k.tags.get(key) || new Set();
    for (const v of values.split('|')) set.add(v);
    k.tags.set(key, set);
  }
  for (const part of c[col.parts].split(',').filter(Boolean)) {
    const [slot, worn, state, drawable] = part.split('/');
    const s = k.slots.get(slot) || { parts: new Set(), variants: new Set() };
    s.parts.add(drawable === 'none' ? worn : drawable);
    s.variants.add(`${worn}/${state}`);
    k.slots.set(slot, s);
  }
  byKit.set(kit, k);
}

function joaat(text) {
  let h = 0;
  for (const c of Buffer.from(text.toLowerCase())) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0;
  return (h + (h << 15)) >>> 0;
}
// A hash the listing left unnamed is named only where a word's own hash equals it: a tag word below, or for a slot
// the leading word of a drawable it holds, or a prefix of that word ("eyecapsgeneric" -> "eyecaps").
const WORDS = ['kitType', 'PedType', 'pedAppearance', 'Style', 'Gender', 'Sex', 'Age', 'Ethnicity', 'Race', 'BodyType', 'Build', 'Role'];
const proved = new Map(WORDS.map(w => [`hash_${joaat(w).toString(16).toUpperCase().padStart(8, '0')}`, w]));
const named = (hash, words = []) => {
  if (proved.has(hash)) return proved.get(hash);
  for (const word of words) for (let n = word.length; n >= 3; n--) {
    const w = word.slice(0, n);
    if (`hash_${joaat(w).toString(16).toUpperCase().padStart(8, '0')}` === hash) return w;
  }
  return hash;
};
for (const k of byKit.values()) {
  for (const [slot, s] of [...k.slots]) if (slot.startsWith('hash_')) {
    const name = named(slot, [...s.parts].filter(p => !p.startsWith('hash_')).map(p => p.split('_')[0]));
    if (name !== slot) { k.slots.delete(slot); k.slots.set(name, s); }
  }
  for (const [key, v] of [...k.tags]) {
    const name = named(key);
    k.tags.delete(key); k.tags.set(name, new Set([...v].map(x => named(x))));
  }
}

const hashed = name => name.startsWith('hash_');
const order = (a, b) => hashed(a) - hashed(b) || a.localeCompare(b);
const kits = {};
for (const kit of [...byKit.keys()].sort()) {
  const k = byKit.get(kit);
  const slots = [...k.slots].sort(([a], [b]) => order(a, b))
    .map(([slot, s]) => [slot, s.parts.size, s.variants.size, [...s.parts].sort(order)]);
  const facts = [['characters', k.characters], ...[...k.tags].sort(([a], [b]) => order(a, b)).map(([key, v]) => [key, [...v].sort(order).join(', ')])];
  kits[kit] = { slots, facts };
}
const n = Object.keys(kits).length;
const note = `For ${n} of the ${listed.size} kits listed, read from each kit's own catalogue: the characters it holds (whole looks, `
  + 'Character or AnimalCharacter sets) and, per slot they wear, the drawables (parts) and the kit-and-state variants among them.';
const text = JSON.stringify({ note, kits });
writeFileSync('data/gta6/ped-variations.json', text);
console.log(`ped-variations: ${n} kits of ${listed.size}, ${(text.length / 1e6).toFixed(2)} MB.`);
