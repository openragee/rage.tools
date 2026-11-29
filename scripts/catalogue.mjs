// Builds the catalogue files under data/gta6/ from a listing of a GTA VI install.
//   node scripts/catalogue.mjs <tree.tsv>
// The listing is the output of `openrage-cli rpf9 tree-install <build>`: path, archive, kind, size, tab-separated.
// Each file is { groups: [...], archives: [...], rows: [[name, group, archive, kind, parts]] }, kept small for the browser.
import { readFileSync, writeFileSync } from 'node:fs';

const LOD = /(_hi|_mid|_lo|_batchlod|\+hi)$/;
const rows = readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));
const named = name => !/^hash_[0-9a-f]{16}$/.test(name);

// name -> { group, archive, kind, lods } for the models under one folder, with level-of-detail variants folded in.
function models(prefix, kinds, skipGroup = () => false) {
  const out = new Map(); let unnamed = 0;
  for (const [path, archive, kind] of rows) {
    if (!path.startsWith(prefix) || !kinds.includes(kind)) continue;
    const rest = path.slice(prefix.length).split('/'), raw = rest.pop(), group = rest.join('/');
    if (skipGroup(group)) continue;
    if (!named(raw)) { unnamed++; continue; }
    const name = raw.replace(LOD, ''), lod = raw.slice(name.length);
    const m = out.get(name) || { group, archive, kind, lods: new Set() };
    if (lod) m.lods.add(lod.replace(/^[_+]/, '')); else { m.group = group; m.archive = archive; m.kind = kind; }
    out.set(name, m);
  }
  return { out, unnamed };
}

// Folds "<base>_<part>" names into their base: a name is a part when a shorter name of the set is its prefix up to an underscore.
function withParts(out, isBase = () => true) {
  const bases = new Map();
  for (const name of [...out.keys()].sort()) {
    const words = name.split('_'); let base = null;
    for (let i = 1; i < words.length && !base; i++) { const head = words.slice(0, i).join('_'); if (bases.has(head)) base = head; }
    if (base) bases.get(base).parts.push(name.slice(base.length + 1));
    else if (isBase(name)) bases.set(name, { ...out.get(name), parts: [] });
  }
  return bases;
}

function write(file, list, note) {
  note = note.replace(/ ?\b0 [^.]*are left out\./, '').trim();
  const groups = [...new Set(list.map(r => r.group))].sort(), archives = [...new Set(list.map(r => r.archive))].sort();
  const data = { note, groups, archives, rows: list.sort((a, b) => a.name.localeCompare(b.name)).map(r => {
    const row = [r.name, groups.indexOf(r.group), archives.indexOf(r.archive), r.kind || '', r.extra || []];
    while (row.length > 1 && (row.at(-1) === '' || (Array.isArray(row.at(-1)) && !row.at(-1).length))) row.pop();
    return row; }) };
  writeFileSync(`data/gta6/${file}.json`, JSON.stringify(data));
  console.log(`${file}: ${list.length} rows, ${groups.length} groups, ${(JSON.stringify(data).length / 1e6).toFixed(2)} MB. ${note}`);
}
const rowsOf = (map, extra) => [...map].map(([name, m]) => ({ name, group: m.group, archive: m.archive.replaceAll('\\', '/'), kind: m.kind, extra: extra(m) }));

{ // Vehicles: one fragment per model in a class folder, its parts beside it.
  const { out, unnamed } = models('levels/americas/vehicles/', ['fragment', 'drawable'], g => !/^vehicles_/.test(g) || /_bvh$|^vehicles_(mods_common|wheels)$/.test(g));
  const bases = withParts(out);
  write('vehicles', rowsOf(bases, m => m.parts), `${unnamed} model files in these folders have no name yet and are left out.`);
}
{ // Weapons: w_<class>_<make>_<number>, with its magazines, sights and other parts.
  const { out, unnamed } = models('models/', ['fragment', 'drawable'], g => g !== 'weapons');
  const bases = withParts(out);
  for (const [name, m] of bases) m.group = (/^w_([a-z0-9]+)_/.exec(name) || [, 'other'])[1];
  write('weapons', rowsOf(bases, m => m.parts), `These are weapon models, not the game's weapon names. ${unnamed} unnamed files are left out.`);
}
{ // Peds: the character kits a ped is assembled from.
  const prefix = 'packs/base/data/character_kits_streamed/', list = []; let unnamed = 0;
  for (const [path, archive, kind] of rows) if (path.startsWith(prefix) && kind === 'headerless metadata') {
    const name = path.slice(prefix.length);
    if (!named(name)) { unnamed++; continue; }
    list.push({ name, group: (/^([a-z]+)_/.exec(name) || [, 'other'])[1], archive });
  }
  write('peds', list, `Each row is a character kit, the set of parts a ped is built from. ${unnamed} kits have no name yet and are left out.`);
}
{ // Objects: every prop model, in its set.
  const { out, unnamed } = models('levels/americas/props/', ['fragment', 'drawable'], g => /_bvh$/.test(g));
  write('objects', rowsOf(out, m => [...m.lods].sort()), `${unnamed} unnamed files are left out.`);
}
{ // Animations: every clip dictionary, in its folder.
  const list = []; let unnamed = 0;
  for (const [path, archive, kind] of rows) if (kind === 'clip dictionary') {
    const at = path.lastIndexOf('/'), name = path.slice(at + 1);
    if (!named(name)) { unnamed++; continue; }
    list.push({ name, group: path.slice(0, at).replace(/^anim\//, ''), archive: archive.replaceAll('\\', '/') });
  }
  write('animations', list, `Each row is a clip dictionary; the clips inside one are not listed yet. ${unnamed} dictionaries have no name yet and are left out.`);
}
