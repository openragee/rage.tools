// Builds data/gta6/parser.json, the GTA VI parser schema browser's data, from a rage::par dump and a name table.
//   node scripts/parser.mjs <par-tree.json> <names.tsv> <out.json> [<source label> <source url>]...
// <par-tree.json> is the JSON object the cfx.su rage::par page embeds (the xz blob in its <script id="par-tree">,
// decompressed). <names.tsv> holds `0xHHHHHHHH<TAB>name` rows; other rows are ignored, and a row names a hash only
// when joaat(name) == hash: the dump's own clear names show this build hashes parser names as spelled, not lowered.
// Each trailing label/url pair becomes an entry of "sources".
import { readFileSync, writeFileSync } from 'node:fs';

const [treePath, namesPath, outPath, ...sourceArgs] = process.argv.slice(2);
if (!outPath || sourceArgs.length % 2) {
  console.error('usage: node scripts/parser.mjs <par-tree.json> <names.tsv> <out.json> [<label> <url>]...');
  process.exit(1);
}

const joaat = (s) => {
  let h = 0;
  for (const c of Buffer.from(s, 'utf8')) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0; return (h + (h << 15)) >>> 0;
};
const hex = (h) => '0x' + h.toString(16).toUpperCase().padStart(8, '0');
const HASHED = /^_0x([0-9A-Fa-f]{8})$/;
// A dump name is either `_0xHHHHHHHH` or the clear name, whose hash is computed.
const hashOf = (name) => { const m = HASHED.exec(name); return m ? parseInt(m[1], 16) : joaat(name); };
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

const tree = JSON.parse(readFileSync(treePath, 'utf8'));
const recovered = new Map();
let rows = 0, refused = 0;
for (const line of readFileSync(namesPath, 'utf8').split(/\r?\n/)) {
  const [key, name] = line.split('\t');
  if (!/^0x[0-9A-Fa-f]{8}$/.test(key) || !name) continue;
  rows++;
  const h = parseInt(key, 16);
  // Paths and file names in the table are archive entries, never parser names.
  if (joaat(name) !== h || !IDENT.test(name)) { refused++; continue; }
  recovered.set(h, name);
}

const stats = { structs: [0, 0], members: [0, 0], enums: [0, 0], values: [0, 0] };
// Returns [hash text, name or ''], counting it under `kind`.
const named = (dumpName, kind) => {
  const h = hashOf(dumpName);
  const name = HASHED.test(dumpName) ? recovered.get(h) ?? '' : dumpName;
  stats[kind][0]++; if (name) stats[kind][1]++;
  return [hex(h), name];
};
const ref = (dumpName) => { const [h, name] = named(dumpName, 'refs'); return name || h; };
stats.refs = [0, 0];
stats.parents = [0, 0];

const structs = [];
const visit = (s, parent) => {
  const [hash, name] = named(s.name, 'structs');
  const fields = s.fields ?? [];
  // The markup declares the same members as `fields`, in an order that differs for a few structures.
  const declared = new Map(s.markup.split(/\r?\n/).filter((l) => l.startsWith('\t')).map((l) => {
    const m = /^\t(.*) (\S+);$/.exec(l);
    if (!m) throw new Error(`${s.name}: member declared as ${l}`);
    return [m[2], m[1]];
  }));
  if (declared.size !== fields.length) throw new Error(`${s.name}: ${declared.size} declared members, ${fields.length} fields`);
  const members = fields.map((f) => {
    if (!declared.has(f.name)) throw new Error(`${s.name}: member ${f.name} is not declared`);
    const type = declared.get(f.name).replace(/ \/\*.*?\*\//g, '').replace(/\$([^$]+)\$/g, '$1').replace(/@([^@]+)@/g, (_, r) => ref(r));
    return [...named(f.name, 'members'), type, f.offset];
  });
  const row = [hash, name, s.size ?? 0, members];
  // A derived structure is nested under its base in the dump.
  if (parent) { const [h, n] = named(parent, 'parents'); row.push(n || h); }
  structs.push(row);
  for (const c of s.children ?? []) visit(c, s.name);
};
tree.structs.forEach((s) => visit(s));

const enums = tree.enums.map((e) => {
  const values = e.markup.split(/\r?\n/).filter((l) => l.startsWith('\t')).map((l) => {
    const m = /^\t(\S+) = (-?\d+),$/.exec(l);
    if (!m) throw new Error(`${e.name}: value declared as ${l}`);
    return [...named(m[1], 'values'), Number(m[2])];
  });
  return [...named(e.name, 'enums'), values];
});

structs.sort((a, b) => a[0].localeCompare(b[0]));
enums.sort((a, b) => a[0].localeCompare(b[0]));
const sources = [];
for (let i = 0; i < sourceArgs.length; i += 2) sources.push({ label: sourceArgs[i], url: sourceArgs[i + 1] });

writeFileSync(outPath, JSON.stringify({
  build: 'GTA VI Xbox 1.0.2.1',
  sources,
  note: 'The schema is the game\'s parser reflection data as the rage::par dump of the executable states it, with the names the executable carries in clear; every other name shown was recovered by hashing candidate names until one matched the stored hash, and the rest stay hashes.',
  structs,
  enums,
}));
console.error(`name rows ${rows}, refused ${refused}, kept ${recovered.size}`);
for (const [k, [n, c]] of Object.entries(stats)) console.error(`${k}: ${n}, named ${c}`);
