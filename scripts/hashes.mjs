// Builds data/gta6/hashes/, a reverse index from a hash to the names known to hash to it, sharded by the hash's first two hex digits.
//   node scripts/hashes.mjs <tree.tsv> <names-programs.tsv> <resolved-names.tsv> <natives.json> <structs/b930.json> <enums/b930.json>
// <tree.tsv> is `openrage-cli rpf9 tree-install <build>` (path, archive, kind); <names-programs.tsv> is OpenRage's
// assets/gta6_script_names list of script program names; <resolved-names.tsv> is the app's name table (`0xHASH<TAB>name`),
// of which only the 32-bit rows are read, as parser names. The catalogue comes from data/gta6/; the natives and the parser
// schema from ragetools/vi-natives: natives.json from its dist branch, structs/latest.json and enums/latest.json from main.
// Each shard is { "<HEX>": [[name, kind], ...] }: kind is entry (64-bit name hash of an archive leaf), model (joaat of
// a catalogue name), native, script (joaat of a program name), parser, or joaat (joaat of a named leaf's stem).
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// joaat of the text, lower-cased unless `asSpelled`.
export function joaat(text, asSpelled = false) {
  let h = 0;
  for (const c of Buffer.from(asSpelled ? text : text.toLowerCase())) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0;
  return (h + (h << 15)) >>> 0;
}

// The game's 64-bit name hash: the low 64 bits of MurmurHash3 x64-128, seed 0, of the lower-cased name, as a BigInt.
export function murmur64(text) {
  const M = (1n << 64n) - 1n, C1 = 0x87c37b91114253d5n, C2 = 0x4cf5ad432745937fn;
  const rotl = (x, r) => ((x << r) | (x >> (64n - r))) & M, mul = (a, b) => (a * b) & M;
  const fmix = k => { k ^= k >> 33n; k = mul(k, 0xff51afd7ed558ccdn); k ^= k >> 33n; k = mul(k, 0xc4ceb9fe1a85ec53n); return k ^ (k >> 33n); };
  const src = Buffer.from(text.toLowerCase()), n = src.length, b = Buffer.alloc(n + 16);
  src.copy(b);
  const mix1 = k => mul(rotl(mul(k, C1), 31n), C2), mix2 = k => mul(rotl(mul(k, C2), 33n), C1);
  let h1 = 0n, h2 = 0n, i = 0;
  for (; i + 16 <= n; i += 16) {
    h1 ^= mix1(b.readBigUInt64LE(i)); h1 = (mul((rotl(h1, 27n) + h2) & M, 5n) + 0x52dce729n) & M;
    h2 ^= mix2(b.readBigUInt64LE(i + 8)); h2 = (mul((rotl(h2, 31n) + h1) & M, 5n) + 0x38495ab5n) & M;
  }
  if (n - i > 8) h2 ^= mix2(b.readBigUInt64LE(i + 8));
  if (n - i > 0) h1 ^= mix1(b.readBigUInt64LE(i));
  h1 ^= BigInt(n); h2 ^= BigInt(n);
  h1 = (h1 + h2) & M; h2 = (h2 + h1) & M;
  return (fmix(h1) + fmix(h2)) & M;
}

export const hex64 = h => h.toString(16).toUpperCase().padStart(16, '0');
export const hex32 = h => h.toString(16).toUpperCase().padStart(8, '0');
export const UNNAMED_LEAF = /^hash_([0-9a-f]{16})$/;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), DATA = join(ROOT, 'data/gta6');
const MAX_TOTAL = 40e6, MAX_SHARD = 400e3;

async function main([treeFile, programFile, resolvedFile, nativesFile, structsFile, enumsFile, viDataDir = join(ROOT, '../ragetools/vi-data')]) {
  if (!enumsFile) { console.error('usage: node scripts/hashes.mjs <tree.tsv> <names-programs.tsv> <resolved-names.tsv> <natives.json> <structs/b930.json> <enums/b930.json> [vi-data-dir]'); return 2; }
  const index = new Map(), counts = {};
  const add = (key, name, kind) => {
    let list = index.get(key);
    if (!list) index.set(key, list = []);
    // A stem's joaat adds nothing where the same name is already filed under that hash.
    if (list.some(([n, k]) => n === name && (k === kind || kind === 'joaat'))) return;
    list.push([name, kind]);
    counts[kind] = (counts[kind] || 0) + 1;
  };

  const leaves = new Set();
  for await (const line of createInterface({ input: createReadStream(treeFile), crlfDelay: Infinity })) {
    const path = line.split('\t', 1)[0], leaf = path.slice(path.lastIndexOf('/') + 1);
    if (leaf && !UNNAMED_LEAF.test(leaf)) leaves.add(leaf);
  }
  for (const leaf of leaves) add(hex64(murmur64(leaf)), leaf, 'entry');

  const modelLists = [
    ['vehicles', d => d.vehicles.map(v => v.name)],
    ['weapons', d => d.weapons.map(w => w.model).filter(Boolean)],
    ['peds', d => d.kits.map(k => k.name)],
    ['objects', d => d.objects.map(o => o.name)],
    ['animations', d => d.dictionaries.map(a => a.name)],
  ];
  for (const [kind, namesOf] of modelLists)
    for (const name of namesOf(JSON.parse(readFileSync(join(viDataDir, kind + '.json'), 'utf8'))))
      if (!/^hash_/.test(name)) add(hex32(joaat(name)), name, 'model');
  const isPlayerWeapon = w => w.name === 'WEAPON_UNARMED' || (w.loadouts > 0 && !!w.model && !/^VEHICLE_WEAPON_/i.test(w.name || ''));
  for (const w of JSON.parse(readFileSync(join(viDataDir, 'weapons.json'), 'utf8')).weapons) {
    if (w.name && !/^hash_/.test(w.name)) add(hex32(joaat(w.name)), w.name, isPlayerWeapon(w) ? 'weapon' : 'joaat');
    for (const sl of Object.keys(w.slots || {})) if (!/^0x/i.test(sl)) add(hex32(joaat(sl)), sl, 'joaat');
  }
  for (const v of JSON.parse(readFileSync(join(viDataDir, 'vehicles.json'), 'utf8')).vehicles) {
    const m = v.model || {};
    if (m.vehicleClass && !/^0x/i.test(m.vehicleClass)) add(hex32(joaat(m.vehicleClass, true)), m.vehicleClass, 'parser');
    for (const f of ['vehicleMakeName', 'gameName', 'handlingId'])
      if (m[f] && typeof m[f] === 'string' && !/^0x/i.test(m[f])) add(hex32(joaat(m[f])), m[f], 'joaat');
    if (v.handling?.ParentName && !/^0x/i.test(v.handling.ParentName)) add(hex32(joaat(v.handling.ParentName)), v.handling.ParentName, 'joaat');
  }
  const worldLists = [
    ['locations', d => d.locations.map(x => x.name), 'location'],
    ['interiors', d => d.interiors.map(x => x.name), 'interior'],
    ['weather', d => d.weathers.map(x => x.name), 'weather'],
    ['timecycles', d => d.modifiers.map(x => x.name), 'timecycle'],
    ['explosions', d => d.explosions.map(x => x.tag), 'explosion'],
    ['ptfx', d => d.assets.map(x => x.name), 'ptfx'],
    ['colors', d => d.colors.filter(x => x.named).map(x => x.name), 'color'],
    ['blips', d => d.blips.filter(x => x.named).map(x => x.name), 'blip'],
    ['scenarios', d => d.scenarios.filter(x => x.name_resolved).map(x => x.name), 'scenario'],
    ['crimes', d => d.crimes.filter(x => x.name_resolved).map(x => x.name), 'crime'],
    ['radio', d => d.stations.map(x => x.name), 'radio'],
  ];
  for (const [file, namesOf, kind] of worldLists) {
    const p = join(viDataDir, file + '.json');
    if (!existsSync(p)) continue;
    for (const name of namesOf(JSON.parse(readFileSync(p, 'utf8'))))
      if (name && !/^(0x|hash_)/i.test(name)) add(hex32(joaat(name)), name, kind);
  }
  const ptfxPath = join(viDataDir, 'ptfx.json');
  if (existsSync(ptfxPath))
    for (const a of JSON.parse(readFileSync(ptfxPath, 'utf8')).assets)
      for (const fx of (a.effects || [])) if (fx.name && !/^(0x|hash_)/i.test(fx.name)) add(hex32(joaat(fx.name)), fx.name, 'joaat');
  for (const k of JSON.parse(readFileSync(join(viDataDir, 'peds.json'), 'utf8')).kits)
    for (const tk of Object.keys(k.tags || {})) if (!/^(0x|hash_)/i.test(tk)) add(hex32(joaat(tk)), tk, 'joaat');
  for (const p of JSON.parse(readFileSync(join(viDataDir, 'scripts.json'), 'utf8')).programs)
    if (p.name && !/^(0x|hash_)/i.test(p.name)) add(hex32(joaat(p.name)), p.name, 'script');

  const natives = JSON.parse(readFileSync(nativesFile, 'utf8'));
  for (const [space, group] of Object.entries(natives)) if (group && typeof group === 'object')
    for (const [hash, n] of Object.entries(group)) if (n.confidence !== 'unnamed' && !n.confidence.startsWith('rage.tools estimate'))
      add(hash.slice(2).toUpperCase(), space === 'UNKNOWN' ? n.name : `${space}::${n.name}`, 'native');

  for (const line of readFileSync(programFile, 'utf8').split(/\r?\n/).slice(1)) {
    const name = (line.split('\t')[2] || '').trim();
    if (name) add(hex32(joaat(name)), name.toLowerCase(), 'script');
  }

  // This build hashes parser names as spelled, so a 32-bit row is kept only when joaat of the name as spelled is its key.
  let parserRows = 0;
  for (const line of readFileSync(resolvedFile, 'utf8').split(/\r?\n/)) {
    const [key, name] = line.split('\t');
    if (!/^0x[0-9A-Fa-f]{8}$/.test(key) || !name) continue;
    parserRows++;
    const h = parseInt(key, 16);
    if (joaat(name, true) === h) add(hex32(h), name, 'parser');
  }
  // The structs' and enums' names are already checked against their hashes.
  const parser = JSON.parse(readFileSync(structsFile, 'utf8'));
  const named = (hash, { name }) => { if (name) add(hash.slice(2).toUpperCase(), name, 'parser'); };
  for (const [h, s] of Object.entries(parser.structs)) { named(h, s); s.fields.forEach(f => named(f.hash, f)); }
  for (const [h, e] of Object.entries(JSON.parse(readFileSync(enumsFile, 'utf8')).enums)) { named(h, e); e.values.forEach(v => named(v.hash, v)); }

  for (const leaf of leaves) { const stem = leaf.replace(/\.[^.]*$/, ''); if (stem) add(hex32(joaat(stem)), stem, 'joaat'); }

  const render = drop => {
    const shards = new Map();
    for (const [key, list] of index) {
      const kept = list.filter(([, k]) => !drop.includes(k));
      if (!kept.length) continue;
      const id = key.slice(0, 2).toLowerCase();
      if (!shards.has(id)) shards.set(id, []);
      shards.get(id).push([key, kept]);
    }
    return [...shards].map(([id, rows]) => [id, JSON.stringify(Object.fromEntries(rows.sort((a, b) => a[0] < b[0] ? -1 : 1)))]);
  };
  // Stems are the least useful kind and are dropped when the index does not fit. Entries alone pass the total
  // (about 56 MB for 888,000 leaves), and they are what the index is for, so the total is a warning and the shard size a limit.
  const drop = [];
  let shards = render(drop);
  const size = () => shards.reduce((s, [, t]) => s + t.length, 0);
  if (size() > MAX_TOTAL) { drop.push('joaat'); shards = render(drop); }
  if (size() > MAX_TOTAL) console.error(`warning: ${(size() / 1e6).toFixed(1)} MB is over the ${MAX_TOTAL / 1e6} MB target`);
  if (shards.some(([, t]) => t.length > MAX_SHARD)) { console.error(`a shard is over ${MAX_SHARD / 1e3} KB`); return 1; }

  const out = join(DATA, 'hashes');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [id, text] of shards) writeFileSync(join(out, id + '.json'), text);
  for (const k of drop) delete counts[k];
  const total = shards.reduce((s, [, t]) => s + t.length, 0), largest = Math.max(...shards.map(([, t]) => t.length));
  writeFileSync(join(out, 'index.json'), JSON.stringify({
    build: natives.build || 'GTA VI Xbox',
    counts,
    note: 'A hash\'s file is <first two hex digits>.json, keyed by the hash in upper-case hex (8 digits for 32-bit, 16 for 64-bit). ' +
      'entry: the 64-bit name hash of an archive entry\'s leaf name; model: joaat of a catalogue name; native: a named script native; ' +
      'script: joaat of a script program name; parser: a parser schema name, joaat as spelled (not lower-cased); joaat: joaat of a named entry\'s leaf without its extension.' +
      (drop.length ? ` Left out to keep the index small: ${drop.join(', ')}.` : ''),
  }) + '\n');
  console.error(`leaves ${leaves.size}, parser rows ${parserRows}, shards ${shards.length}, ${(total / 1e6).toFixed(1)} MB, largest ${(largest / 1e3).toFixed(0)} KB`);
  console.error('counts ' + JSON.stringify(counts) + (drop.length ? ', dropped ' + drop.join(', ') : ''));
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === 'selftest') {
    const ok = murmur64('tempesta') === 0xC5DFEB180225A12An && joaat('adder') === 0xB779A091 && joaat('Adder') === 0xB779A091 && joaat('Adder', true) !== 0xB779A091;
    console.log(ok ? 'selftest passed' : 'FAILED: a hash function is wrong');
    process.exitCode = ok ? 0 : 1;
  } else process.exitCode = await main(process.argv.slice(2));
}
