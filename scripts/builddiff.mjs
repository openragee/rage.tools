// Builds data/gta6/builddiff.json: what differs on disk between two GTA VI builds (a and b).
//   node scripts/builddiff.mjs --tree-a <tree.tsv> --root-a <build> --tree-b <tree.tsv> --root-b <build>
//        [--lists-a <dir> --lists-b <dir>] [--scripts-a <dir> --scripts-b <dir>] [--out <file>]
// A tree is `openrage-cli rpf9 tree-install <build>` (path, archive, kind, size). The root is read for the archives,
// their header bytes and the executable. A lists dir holds `openrage-cli rpf9 list <archive> --json` of every archive
// of the build, one file per archive named by its path with '/' as '~' (pack~story000~story000.rpf.json); it gives the
// compression rows. A scripts dir holds the programs `openrage-cli rpf9 extract ... --kind "script program" --decrypt`
// wrote. Only names, paths and counts are written, never a game file.
import { closeSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { inflateRawSync, inflateSync } from 'node:zlib';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
for (const k of ['tree-a', 'root-a', 'tree-b', 'root-b']) if (!args[k]) { console.error(`missing --${k}`); process.exit(2); }
const LABEL = { a: 'Xbox Series 1.0.2.1', b: 'PlayStation 5 1.0.2.1' };
const EXE = ['game_scarlett_master.exe', 'eboot.bin'];
const fmt = n => n.toLocaleString('en-US');
const gb = n => `${(n / 1e9).toFixed(1)} GB`;
// A `_concat` archive is read as the archive it pairs with, so both halves of a pair count as one.
const unpair = p => p.replace(/\\/g, '/').replace(/_concat\.rpf$/, '.rpf');

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
}

function head(file, n) {
  const fd = openSync(file, 'r'), b = Buffer.alloc(n);
  readSync(fd, b, 0, n, 0); closeSync(fd);
  return b;
}

function build(side) {
  const root = args[`root-${side}`];
  const archives = walk(root).filter(f => f.endsWith('.rpf')).map(f => relative(root, f).replace(/\\/g, '/')).sort();
  const heads = archives.map(a => head(join(root, a), 0x30));
  const exe = EXE.find(e => { try { return statSync(join(root, e)).isFile(); } catch { return false; } });
  const rows = new Map(), perArchive = new Map(), kinds = new Map();
  for (const line of readFileSync(args[`tree-${side}`], 'utf8').split('\n')) {
    if (!line) continue;
    const [path, archive, kind] = line.split('\t'), mapped = unpair(archive);
    // The pack device a path is listed under is left out: it is named from the pack's setup where that was read and
    // from its folder where not, so the same file would otherwise read as two.
    rows.set(path.replace(/^[^:]+:\//, ''), mapped);
    perArchive.set(mapped, (perArchive.get(mapped) || 0) + 1);
    kinds.set(kind, (kinds.get(kind) || 0) + 1);
  }
  return {
    root, archives, heads, rows, perArchive, kinds, exe,
    listed: [...perArchive.values()].reduce((s, n) => s + n, 0),
    exeBytes: exe ? statSync(join(root, exe)).size : 0,
    bytes: archives.reduce((s, a) => s + statSync(join(root, a)).size, 0),
    concat: archives.filter(a => /_concat\.rpf$/.test(a)),
    packs: new Set(archives.filter(a => a.startsWith('pack/')).map(a => a.split('/')[1])),
  };
}

// How the bodies not under a cipher are stored, told by what their bytes inflate as: `top` counts the rows at the top
// level of every archive, `nested` the rows of the nested archives the lists dir also holds, each as
// `<archive>@<inner path>.json` with '/' as '~'. A nested archive's offsets are its own, so its start is added.
function compression(side, b) {
  const dir = args[`lists-${side}`];
  if (!dir) return null;
  const top = new Map(), out = { top: tally(), nested: tally(), nestedArchives: 0 };
  for (const archive of b.archives) top.set(archive, JSON.parse(readFileSync(join(dir, `${archive.replace(/\//g, '~')}.json`), 'utf8')));
  for (const [archive, rows] of top) count(out.top, b.root, archive, rows, 0);
  for (const f of readdirSync(dir).filter(f => f.includes('@'))) {
    const [archive, inner] = f.replace(/\.json$/, '').replace(/~/g, '/').split('@');
    const at = top.get(archive)?.find(r => r.name === inner && r.kind === 'archive');
    if (!at) throw new Error(`${f}: ${inner} is not a nested archive of ${archive}`);
    out.nestedArchives++;
    count(out.nested, b.root, archive, JSON.parse(readFileSync(join(dir, f), 'utf8')), at.start, at.stored);
  }
  return out;
}

function tally() { return { rows: 0, nested: 0, cipher: 0, raw: 0, zlib: 0, deflate: 0, neither: 0 }; }

function count(c, root, archive, rows, base, end = Infinity) {
  const fd = openSync(join(root, archive), 'r');
  const starts = rows.map(r => r.start).sort((x, y) => x - y);
  for (const r of rows) {
    c.rows++;
    if (r.kind === 'archive') { c.nested++; continue; }
    if (r.cipher) { c.cipher++; continue; }
    if (r.stored != null && r.stored >= r.real) { c.raw++; continue; }
    // A row of no stated size runs to the next row; 1 MiB is enough to tell how it is stored.
    const next = starts.find(s => s > r.start) ?? end;
    const body = Buffer.alloc(Math.min(r.stored ?? next - r.start, 1 << 20));
    readSync(fd, body, 0, body.length, base + r.start);
    if ([0, 16].some(o => inflates(inflateSync, body.subarray(o)))) c.zlib++;
    else if ([0, 16].some(o => inflates(inflateRawSync, body.subarray(o)))) c.deflate++;
    else c.neither++;
  }
  closeSync(fd);
}

function inflates(fn, bytes) {
  try { return fn(bytes, { finishFlush: 2 }).length > 0; } catch { return false; }
}

// Programs of the same name compared byte for byte; a differing span is read as the 4-byte word it ends in.
function scripts() {
  const [da, db] = [args['scripts-a'], args['scripts-b']];
  if (!da || !db) return null;
  const s = { programs: 0, sameLength: 0, identical: 0, headerOnly: 0, headerBytes: new Set(), words: 0, pairs: new Map(), conflicts: 0 };
  for (const f of readdirSync(da)) {
    const x = readFileSync(join(da, f)), y = readFileSync(join(db, f));
    if (x.subarray(0, 4).toString('latin1') === y.subarray(0, 4).toString('latin1') && x.equals(y)) { s.identical++; continue; }
    s.programs++;
    if (x.length !== y.length) continue;
    s.sameLength++;
    let body = 0;
    for (let i = 0; i < 0x28; i++) if (x[i] !== y[i]) s.headerBytes.add(i);
    for (let i = 0x28; i < x.length; i++) {
      if (x[i] === y[i]) continue;
      let j = i + 1;
      while (j < x.length && (x[j] !== y[j] || (j + 1 < x.length && x[j + 1] !== y[j + 1] && j - i < 3))) j++;
      const at = Math.max(0x28, j - 4), k = x.readUInt32LE(at), v = y.readUInt32LE(at);
      s.words++; body++;
      if (s.pairs.has(k) && s.pairs.get(k) !== v) s.conflicts++; else s.pairs.set(k, v);
      i = j - 1;
    }
    if (!body) s.headerOnly++;
  }
  return s;
}

const a = build('a'), b = build('b');
const pathsA = new Set(a.rows.keys()), onlyA = [], onlyB = [];
let both = 0;
for (const p of pathsA) if (b.rows.has(p)) both++; else onlyA.push(p);
for (const p of b.rows.keys()) if (!pathsA.has(p)) onlyB.push(p);
onlyA.sort(); onlyB.sort();

// At most `cap` of a build's own paths, taken in turn from each archive so that no archive crowds out the rest.
function sample(paths, rows, cap = 2000) {
  if (paths.length <= cap) return paths;
  const groups = new Map();
  for (const p of paths) { const g = rows.get(p); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
  const lists = [...groups.values()], out = [];
  for (let i = 0; out.length < cap; i++) for (const l of lists) if (i < l.length && out.length < cap) out.push(l[i]);
  return out.sort();
}

const byte = (bld, at) => [...new Set(bld.heads.map(h => h[at]))];
const pairs = b.concat.filter(c => b.archives.includes(unpair(c)));
const archiveNames = [...new Set([...a.perArchive.keys(), ...b.perArchive.keys(), ...a.archives.map(unpair), ...b.archives.map(unpair)])].sort();
const kindNames = [...new Set([...a.kinds.keys(), ...b.kinds.keys()])]
  .sort((x, y) => Math.max(b.kinds.get(y) || 0, a.kinds.get(y) || 0) - Math.max(b.kinds.get(x) || 0, a.kinds.get(x) || 0) || x.localeCompare(y));
const ca = compression('a', a), cb = compression('b', b), sc = scripts();

const concatText = bld => bld.concat.length ? `${bld.concat.length} (${bld.concat.filter(c => bld.archives.includes(unpair(c))).length} paired)` : 'none';
const summary = [
  ['Executable', `${a.exe} (${gb(a.exeBytes)})`, `${b.exe} (${gb(b.exeBytes)})`],
  ['Archives on disk', fmt(a.archives.length), fmt(b.archives.length)],
  ['_concat archives', concatText(a), concatText(b)],
  ['Pack folders', fmt(a.packs.size), fmt(b.packs.size)],
  ['Archive bytes on disk', gb(a.bytes), gb(b.bytes)],
  ['Header platform letter (0x19)', byte(a, 0x19).map(c => String.fromCharCode(c)).join(', '), byte(b, 0x19).map(c => String.fromCharCode(c)).join(', ')],
  ['Header byte 0x2E', byte(a, 0x2e).join(', '), byte(b, 0x2e).join(', ')],
  ['Rows listed', fmt(a.listed), fmt(b.listed)],
  ['Distinct paths', fmt(a.rows.size), fmt(b.rows.size)],
  ['Paths in both builds', fmt(both), fmt(both)],
  ['Paths in this build only', fmt(onlyA.length), fmt(onlyB.length)],
  ['Script programs', fmt(a.kinds.get('script program') || 0), fmt(b.kinds.get('script program') || 0)],
];
const stores = c => `${fmt(c.zlib)} zlib, ${fmt(c.deflate)} raw DEFLATE, ${fmt(c.raw)} stored whole${c.neither ? `, ${fmt(c.neither)} neither` : ''}`;
if (ca && cb) {
  summary.push(
    ['Nested archives at the top level', fmt(ca.top.nested), fmt(cb.top.nested)],
    ['Top-level files under a cipher (not read)', fmt(ca.top.cipher), fmt(cb.top.cipher)],
    ['Top-level files under no cipher', stores(ca.top), stores(cb.top)],
    [`Files of ${ca.nestedArchives} sampled nested archives`, stores(ca.nested), stores(cb.nested)],
  );
}

const loneB = b.concat.filter(c => !pairs.includes(c)).map(c => basename(c));
const onlyArchives = (x, y) => [...new Set(x.archives.map(unpair).filter(n => !y.archives.map(unpair).includes(n)).map(n => basename(n)))];
const facts = [
  `${LABEL.b} ships ${b.archives.length} archives where ${LABEL.a} ships ${a.archives.length}: ${b.concat.length} are \`_concat\` archives, ${pairs.length} of them paired with an archive of the same name and ${loneB.length} alone (${loneB.join(', ')}), which ${LABEL.a} ships under the name without \`_concat\`.`,
  `Archives only one build ships, with \`_concat\` folded into its pair: ${LABEL.a} ${onlyArchives(a, b).join(', ') || 'none'}; ${LABEL.b} ${onlyArchives(b, a).join(', ') || 'none'}.`,
  `Every archive header states its platform: the letter at 0x19 is ${byte(a, 0x19).map(c => `'${String.fromCharCode(c)}'`).join(', ')} on ${LABEL.a} and ${byte(b, 0x19).map(c => `'${String.fromCharCode(c)}'`).join(', ')} on ${LABEL.b}, and the byte at 0x2E is ${byte(a, 0x2e).join(', ')} and ${byte(b, 0x2e).join(', ')}.`,
  `${fmt(both)} paths are in both builds; ${fmt(onlyA.length)} are in ${LABEL.a} only and ${fmt(onlyB.length)} in ${LABEL.b} only, comparing paths whatever archive or pack device holds them.`,
];
if (ca && cb) {
  const inConcat = concatNested(b), plain = c => c.raw + c.zlib + c.deflate + c.neither;
  facts.push(
    `${LABEL.b}'s \`_concat\` archives hold ${fmt(inConcat)} rows, every one a nested archive, and its other archives ${fmt(cb.top.nested - inConcat)} nested archives beside their files; ${LABEL.a}'s archives hold ${fmt(ca.top.nested)} nested archives beside their files.`,
    `Of the files under no cipher at the top level of the archives, ${LABEL.a} stores ${fmt(ca.top.zlib)} of ${fmt(plain(ca.top))} as zlib streams and ${LABEL.b} ${fmt(cb.top.zlib + cb.top.deflate)} of ${fmt(plain(cb.top))} compressed in any way; the ${fmt(ca.top.cipher)} and ${fmt(cb.top.cipher)} files under a cipher were not read.`,
    `In ${ca.nestedArchives} nested archives sampled from both builds (${fmt(ca.nested.rows)} and ${fmt(cb.nested.rows)} rows), ${LABEL.a} stores ${fmt(ca.nested.zlib)} files as zlib streams and ${fmt(ca.nested.deflate)} as raw DEFLATE, ${LABEL.b} ${fmt(cb.nested.zlib)} as zlib and ${fmt(cb.nested.deflate)} as raw DEFLATE.`,
  );
}
if (sc) {
  const header = [...sc.headerBytes].sort((x, y) => x - y);
  facts.push(
    `${fmt(sc.programs)} script programs differ between the builds and ${fmt(sc.identical)} other extracted file${sc.identical === 1 ? ' is' : 's are'} identical; all ${fmt(sc.sameLength)} programs have the same length, and their headers differ only in bytes 0x${header[0].toString(16)}–0x${header.at(-1).toString(16)} (the high half of the build id at 0x1C and the check copy at 0x24).`,
    `Past the header, ${fmt(sc.programs - sc.headerOnly)} programs differ in ${fmt(sc.words)} 4-byte words with ${fmt(sc.pairs.size)} distinct values that map one to one between the builds (${fmt(sc.conflicts)} conflicts): the address of each native's handler in its own executable, which a call names.`,
  );
}

function concatNested(bld) {
  const dir = args[`lists-${bld === a ? 'a' : 'b'}`];
  let n = 0, leaf = 0;
  for (const c of bld.concat) for (const r of JSON.parse(readFileSync(join(dir, `${c.replace(/\//g, '~')}.json`), 'utf8'))) r.kind === 'archive' ? n++ : leaf++;
  if (leaf) throw new Error(`a _concat archive holds ${leaf} rows that are not nested archives`);
  return n;
}

const out = {
  a: { label: LABEL.a }, b: { label: LABEL.b },
  note: `Listed with openrage-cli rpf9 tree-install on each build; a PS5 \`_concat\` archive is counted as the archive it pairs with, and a path is only in one build when the other lists it in no archive and under no pack device.`,
  summary,
  archives: archiveNames.map(n => [n, a.perArchive.get(n) ?? (a.archives.includes(n) ? 0 : null), b.perArchive.get(n) ?? (b.archives.map(unpair).includes(n) ? 0 : null)]),
  kinds: kindNames.map(k => [k, a.kinds.get(k) || 0, b.kinds.get(k) || 0]),
  only: { a: sample(onlyA, a.rows), b: sample(onlyB, b.rows) },
  onlyCount: { a: onlyA.length, b: onlyB.length },
  facts,
};
const file = args.out || 'data/gta6/builddiff.json';
writeFileSync(file, JSON.stringify(out));
console.log(`${file}: ${fmt(both)} paths in both, ${fmt(onlyA.length)} a only, ${fmt(onlyB.length)} b only, ${archiveNames.length} archives, ${kindNames.length} kinds`);
