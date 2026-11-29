// For each weapon weapons.json lists: its parts table (slot, part model, the mod that selects it, material id) and its statistics,
// from the game's weapon documents decoded to XML (openrage-cli meta to-xml).
// usage: node scripts/weapon-parts.mjs <wxml dir> <tree.tsv> [--names names.tsv] [--words vocabulary.txt] [--weapons weapons.json] [--out out.json]
//   tree.tsv: the build's file listing, path<TAB>archive<TAB>kind (model names); --names: 0xHASH<TAB>name rows, each kept only if it hashes back;
//   --words: a brute-force word list ('xx word' lines), used for slot names only: few enough targets that a collision is unlikely.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const { values: opt, positionals: [dir, treeTsv] } = parseArgs({ allowPositionals: true, options: { names: { type: 'string' }, words: { type: 'string' }, weapons: { type: 'string' }, out: { type: 'string' } } });
if (!dir || !treeTsv) { console.error('usage: node scripts/weapon-parts.mjs <wxml dir> <tree.tsv> [--names names.tsv] [--words vocabulary.txt] [--weapons weapons.json] [--out out.json]'); process.exit(2); }
const weaponsJson = opt.weapons || new URL('../data/gta6/weapons.json', import.meta.url), out = opt.out || new URL('../data/gta6/weapon-parts.json', import.meta.url);

const joaat = s => { let h = 0; for (const c of Buffer.from(s.toLowerCase())) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h ^= h >>> 6; } h = (h + (h << 3)) >>> 0; h ^= h >>> 11; h = (h + (h << 15)) >>> 0; return h >>> 0; };
const names = new Map(), others = new Map(); // 32-bit hash -> name; the build's other files name only a part's model
for (const line of readFileSync(treeTsv, 'utf8').split('\n')) {
  const path = line.split('\t')[0], n = path.split('/').pop().replace(/(_hi|_mid)$/, '');
  if (n) (path.startsWith('models/weapons/') ? names : others).set(joaat(n), n);
}
let tableRows = 0;
if (opt.names) for (const line of readFileSync(opt.names, 'utf8').split('\n')) {
  const [h, n] = line.trim().split('\t');
  if (h?.length === 10 && n && joaat(n) === parseInt(h, 16) && !names.has(joaat(n))) { names.set(joaat(n), n); tableRows++; }
}
const words = new Map();
if (opt.words) for (const line of readFileSync(opt.words, 'utf8').split('\n')) { const w = line.trim().slice(3); if (/^[a-z]+$/.test(w)) words.set(joaat(w), w); }
// 'hash_1234ABCD' -> its name when known, else '0x1234ABCD'; any other text is already a name
const nm = (s, more) => { const m = /^hash_([0-9A-F]{8})$/i.exec(s || ''); if (!m) return s || ''; const h = parseInt(m[1], 16); return names.get(h) || more?.get(h) || '0x' + m[1].toUpperCase(); };
const isHash = s => /^0x[0-9A-F]+$/.test(s);

// the documents are one element per line; a tag stack is enough
const parse = xml => {
  const root = { tag: '', a: {}, t: '', kids: [] }, st = [root];
  for (const [, close, tag, attrs, self, text] of xml.matchAll(/<(\/?)([\w.-]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>([^<]*)/g)) {
    if (close) { st.pop(); continue; }
    const n = { tag, a: Object.fromEntries([...attrs.matchAll(/([\w:-]+)="([^"]*)"/g)].map(x => [x[1], x[2]])), t: text.trim(), kids: [] };
    st.at(-1).kids.push(n); if (!self) st.push(n);
  }
  return root;
};
const kid = (n, tag) => n?.kids.find(k => k.tag === tag);
const all = (n, tag, acc = []) => { for (const k of n.kids) { if (k.tag === tag) acc.push(k); all(k, tag, acc); } return acc; };
// a float32 printed as a double (0.07999999821186066) back to its shortest form (0.08): the same value, not a conversion
const num = v => {
  if (v === 'true' || v === 'false') return v;
  const x = Number(v); if (!Number.isFinite(x) || Math.fround(x) !== x) return Number.isFinite(x) ? x : v;
  for (let p = 1; p < 10; p++) { const y = Number(x.toPrecision(p)); if (Math.fround(y) === x) return y; }
  return x;
};

// what is drawn, posed, animated or heard rather than how the weapon behaves
const SKIP = new Set(['Score', 'ScoreMP', 'WeaponCamera', 'WeaponReticule', 'WeaponAimOffsets', 'WeaponIkOffset', 'WeaponAdditiveWeight', 'WeaponNM',
  'ShortArmHolsterDOF', 'ExpandPedCapsuleRadius', 'LightRadiusMult', 'LightRadiusMultLerpTime', 'TorsoIKAngleLimit', 'WindDisturbance', 'WeaponFlags',
  'AnimationLookupHash', 'Explosion', 'NmShotTuningSet', 'RecoilShakeAmplitude', 'RecoilShakeAmplitudeFirstPerson', 'hash_D156D788', 'hash_2D3B55EB', 'hash_D2D84C6F']);
const TEXT = new Set(['Caliber', 'DamageType']);
const scalars = (n, prefix, acc) => {
  for (const k of n.kids) {
    if (SKIP.has(k.tag)) continue;
    const name = prefix + nm(k.tag);
    if (Object.keys(k.a).length === 1 && 'value' in k.a) acc.push([name, num(k.a.value)]);
    else if (TEXT.has(k.tag) && k.t) acc.push([name, k.t]);
    else if (k.tag === 'ClipInfos') k.kids.forEach((c, i) => scalars(c, `ClipInfos${k.kids.length > 1 ? `[${i}]` : ''}.`, acc));
    else if (k.kids.length && !k.kids.some(c => c.tag === 'Item')) scalars(k, name + '.', acc);
  }
  return acc;
};

const docs = readdirSync(dir).filter(f => f.endsWith('.xml')).map(f => kid(kid(parse(readFileSync(join(dir, f), 'utf8')), 'hash_70A06C31'), 'Data')?.kids || []);
const byName = new Map(); // records are found across documents: an accuracy record is shared
for (const recs of docs) for (const r of recs) { const k = r.a.type + '/' + kid(r, 'Name')?.t; if (!byName.has(k)) byName.set(k, r); }
const rec = (type, name, recs) => recs.find(r => r.a.type === type && kid(r, 'Name')?.t === name) || byName.get(type + '/' + name);

// a slot option's condition as text: a mod, a + b (all), a | b (any), !a (not), expr <hash>. The four types' roles are read
// from how they are used (a rail under 'any' of two torches, a rear sight under 'not' the scope), not from their names.
const cond = (c, top) => {
  const t = c.a.type, parts = () => (kid(c, 'Entries')?.kids || []).map(e => cond(e));
  const wrap = s => (top ? s : `(${s})`);
  if (t === 'hash_38D9AD3A') return nm(kid(c, 'Mod')?.t);
  if (t === 'hash_E6B9CF20') return wrap(parts().join(' + '));
  if (t === 'hash_FED5F24B') return wrap(parts().join(' | '));
  if (t === 'hash_53EB52D6') return '!' + cond(kid(c, 'Condition'));
  if (t === 'hash_F91DF340') return 'expr ' + nm(kid(c, 'Expression')?.t);
  unresolved.conditions.add(t); return nm(t);
};

const site = JSON.parse(readFileSync(weaponsJson, 'utf8'));
const rowOf = new Map(site.rows.map(r => [r[6]?.weapon, r[0]]));
const weapons = {}, unresolved = { slots: new Set(), parts: new Set(), mods: new Set(), conditions: new Set() };
let parts = 0, named = 0, hashed = 0;
for (const recs of docs) for (const info of recs.filter(r => r.a.type === 'hash_454C2E3B')) {
  const row = rowOf.get(kid(info, 'Name').t.replace('hash_', '0x'));
  if (!row || weapons[row]) continue;
  const w = {};

  // slots: every slot set of the document (a document holds one weapon), merged by slot, each part once
  const slots = new Map();
  for (const set of recs.filter(r => r.a.type === 'hash_5AD6772F')) for (const e of kid(set, 'Entries').kids) {
    const slot = nm(kid(e, 'Slot')?.t, words); const list = slots.get(slot) || slots.set(slot, []).get(slot);
    for (const o of kid(e, 'Options')?.kids || []) {
      const comp = rec('hash_85492DC3', kid(o, 'hash_CAC8083D')?.t, recs);
      const part = comp ? nm(kid(comp, 'hash_873EF899')?.t, others) : nm(kid(o, 'hash_CAC8083D')?.t);
      const mat = kid(comp, 'MaterialId')?.a.value;
      const opt = [part, kid(o, 'Condition')?.a.type ? cond(kid(o, 'Condition'), true) : '', mat ? '0x' + BigInt(mat).toString(16).toUpperCase().padStart(16, '0') : ''];
      if (!list.some(x => x[0] === opt[0] && (x[1] === opt[1] || !opt[1]))) list.push(opt);
    }
  }
  w.slots = [...slots].filter(([, l]) => l.length);
  for (const [s, l] of w.slots) { if (isHash(s)) unresolved.slots.add(s); for (const [p, m] of l) { parts++; if (isHash(p)) unresolved.parts.add(p); for (const x of m.replace(/expr 0x\w+/g, '').match(/0x[0-9A-F]{8}/g) || []) unresolved.mods.add(x); } }

  const liveries = recs.filter(r => r.a.type === 'hash_6724161C').map(r => kid(r, 'Livery')?.t).filter(Boolean).map(nm);
  if (liveries.length) w.liveries = [...new Set(liveries)];
  const vert = rec('CWeaponVertData', kid(info, 'VertData')?.t, recs);
  const engr = vert ? all(vert, 'components').flatMap(c => c.kids.flatMap(i => i.kids.filter(k => /^engravingMaterial\d$/.test(k.tag) && k.t))).map(k => nm(k.t)) : [];
  if (engr.length) w.engravings = [...new Set(engr)];

  const stats = scalars(info, '', []);
  const dm = kid(info, 'DamageModes')?.kids || [];
  dm.forEach((d, i) => {
    const mode = rec('hash_F6FF3137', d.t, recs); if (!mode) return;
    const p = `DamageModes[${i}].`;
    stats.push(...scalars(mode, p, []));
    const fall = rec('hash_01FF1E21', kid(mode, 'hash_5EE7C3F9')?.t, recs);
    const pts = (kid(fall, 'Distances')?.kids || []).map(it => `${num(kid(it, 'Distance').a.value)}:${num(kid(it, 'Damage').a.value)}`);
    if (pts.length) stats.push([p + 'Distances', pts.join(' ')]);
  });
  const acc = rec('CWeaponAccuracyInfo', kid(info, 'AccuracyInfo')?.t, recs);
  if (acc) stats.push(...scalars(acc, 'AccuracyInfo.', []));
  for (const at of kid(info, 'hash_112F8D30')?.kids || []) {
    const v = kid(at, 'Value'); const val = v?.a.value !== undefined ? num(v.a.value) : v?.t && !v.t.startsWith('hash_') ? v.t : undefined;
    if (val !== undefined) stats.push(['Attributes.' + nm(kid(at, 'Name')?.t), val]);
  }
  for (const [k] of stats) (k.split('.').some(isHash) ? hashed++ : named++);
  w.stats = stats;
  for (const k of Object.keys(w)) if (!w[k].length) delete w[k];
  weapons[row] = w;
}

writeFileSync(out, JSON.stringify({ note: "Each weapon's parts by slot (part model, the mod that selects it, material id) and its statistics, as the game's own weapon documents state them.", weapons }));
const u = Object.fromEntries(Object.entries(unresolved).map(([k, v]) => [k, v.size]));
console.log(`${Object.keys(weapons).length} of ${site.rows.length} weapons; ${parts} parts; stats ${named} named, ${hashed} hashed; ${tableRows} names from the table; unresolved ${JSON.stringify(u)}`);
if (unresolved.conditions.size) console.log('conditions with no mod:', [...unresolved.conditions].join(' '));
