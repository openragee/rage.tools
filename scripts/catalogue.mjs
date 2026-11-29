// Builds the catalogue files under data/gta6/ from listings of a GTA VI install.
//   node scripts/catalogue.mjs <tree.tsv> [archetypes.tsv] [clips.tsv]
// The three listings are the output of `openrage-cli rpf9 tree-install <build>`, `rpf9 catalogue archetypes <build>`
// and `rpf9 catalogue clips <build>`. Each file is { groups, archives, rows: [[name, group, archive, kind, parts, archetype]] },
// kept small for the browser. An animation row holds its clip count in place of parts; its clips are in data/gta6/clips/.
import { createReadStream, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [treeFile, archetypeFile, clipFile] = process.argv.slice(2);
const LOD = /(_hi|_mid|_lo|_batchlod|\+hi)$/;
const rows = readFileSync(treeFile, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));
const named = name => !/^hash_[0-9a-f]{16}$/.test(name);
const linesOf = file => createInterface({ input: createReadStream(file), crlfDelay: Infinity });
const round = (x, places = 3) => +(+x).toFixed(places);

function joaat(text) {
  let h = 0;
  for (const c of Buffer.from(text.toLowerCase())) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0;
  return (h + (h << 15)) >>> 0;
}

// joaat -> [LOD distance, HD texture distance, box min x y z, box max x y z, sphere radius, flags, asset type]; the first stated wins.
const ASSET = { ASSET_TYPE_UNINITIALIZED: 0, ASSET_TYPE_FRAGMENT: 1, ASSET_TYPE_DRAWABLE: 2, ASSET_TYPE_DRAWABLEDICTIONARY: 3 };
const archetypes = new Map();
if (archetypeFile) {
  let head = true;
  for await (const line of linesOf(archetypeFile)) {
    if (head) { head = false; continue; }
    const c = line.split('\t'), hash = parseInt(c[0], 16);
    if (archetypes.has(hash)) continue;
    archetypes.set(hash, [round(c[4], 2), round(c[5], 2), ...c[6].split(',').map(x => round(x)), ...c[7].split(',').map(x => round(x)), round(c[9]), parseInt(c[10], 16), ASSET[c[3]] ?? 0]);
  }
  console.log(`archetypes: ${archetypes.size} distinct names`);
}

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
function withParts(out) {
  const bases = new Map();
  for (const name of [...out.keys()].sort()) {
    const words = name.split('_'); let base = null;
    for (let i = 1; i < words.length && !base; i++) { const head = words.slice(0, i).join('_'); if (bases.has(head)) base = head; }
    if (base) bases.get(base).parts.push(name.slice(base.length + 1));
    else bases.set(name, { ...out.get(name), parts: [] });
  }
  return bases;
}

// Writes one kind's file and returns its groups in the order the rows index them.
function write(file, list, note, withArchetype = true) {
  note = note.replace(/ ?\b0 [^.]*are left out\./, '').trim();
  const groups = [...new Set(list.map(r => r.group))].sort(), archives = [...new Set(list.map(r => r.archive))].sort();
  const data = { note, groups, archives, rows: list.sort((a, b) => a.name.localeCompare(b.name)).map(r => {
    const row = [r.name, groups.indexOf(r.group), archives.indexOf(r.archive), r.kind || '', r.extra ?? [], withArchetype ? archetypes.get(joaat(r.name)) || null : null];
    while (row.length > 1 && (row.at(-1) === '' || row.at(-1) === null || (Array.isArray(row.at(-1)) && !row.at(-1).length))) row.pop();
    return row; }) };
  const text = JSON.stringify(data);
  writeFileSync(`data/gta6/${file}.json`, text);
  console.log(`${file}: ${list.length} rows, ${groups.length} groups, ${data.rows.filter(r => r[5]).length} with an archetype, ${(text.length / 1e6).toFixed(2)} MB. ${note}`);
  return groups;
}
const rowsOf = (map, extra) => [...map].map(([name, m]) => ({ name, group: m.group, archive: m.archive.replaceAll('\\', '/'), kind: m.kind, extra: extra(m) }));

{ // Vehicles: one fragment per model in a class folder, its parts beside it.
  const { out, unnamed } = models('levels/americas/vehicles/', ['fragment', 'drawable'], g => !/^vehicles_/.test(g) || /_bvh$|^vehicles_(mods_common|wheels)$/.test(g));
  write('vehicles', rowsOf(withParts(out), m => m.parts), `${unnamed} model files in these folders have no name yet and are left out.`);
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
  write('peds', list, `Each row is a character kit, the set of parts a ped is built from. ${unnamed} kits have no name yet and are left out.`, false);
}
{ // Objects: every prop model, in its set.
  const { out, unnamed } = models('levels/americas/props/', ['fragment', 'drawable'], g => /_bvh$/.test(g));
  write('objects', rowsOf(out, m => [...m.lods].sort()), `${unnamed} unnamed files are left out.`);
}
{ // Animations: every clip dictionary, in its folder, and the clips of each in one file per folder.
  const clips = new Map();
  if (clipFile) {
    let head = true;
    for await (const line of linesOf(clipFile)) {
      if (head) { head = false; continue; }
      const c = line.split('\t'), row = [c[1].replace(/^pack:\/+/, '').replace(/\.clip$/, ''), round(c[8] || 0)];
      if (c[9]) row.push(+c[9]);
      if (!clips.has(c[0])) clips.set(c[0], []);
      clips.get(c[0]).push(row);
    }
  }
  const list = []; let unnamed = 0;
  for (const [path, archive, kind] of rows) if (kind === 'clip dictionary') {
    const at = path.lastIndexOf('/'), name = path.slice(at + 1);
    if (!named(name)) { unnamed++; continue; }
    list.push({ name, group: path.slice(0, at), archive: archive.replaceAll('\\', '/'), extra: clipFile ? (clips.get(name) || []).length : [] });
  }
  const groups = write('animations', list, `Each row is a clip dictionary${clipFile ? '' : '; the clips inside one are not listed yet'}. ${unnamed} dictionaries have no name yet and are left out.`, false);
  if (clipFile) { // data/gta6/clips/<group index>.json: { dictionary: [[clip, seconds, frames]] }
    rmSync('data/gta6/clips', { recursive: true, force: true });
    mkdirSync('data/gta6/clips');
    const byGroup = Object.groupBy(list, r => r.group); let bytes = 0, count = 0;
    for (const [i, group] of groups.entries()) {
      const text = JSON.stringify(Object.fromEntries(byGroup[group].map(r => [r.name, clips.get(r.name) || []])));
      writeFileSync(`data/gta6/clips/${i}.json`, text);
      bytes += text.length; count += byGroup[group].reduce((n, r) => n + (clips.get(r.name) || []).length, 0);
    }
    console.log(`clips: ${count} clips in ${groups.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
  }
}
