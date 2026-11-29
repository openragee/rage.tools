// Builds data/gta6/unnamed.json, the archive entries of a GTA VI build whose leaf name is still unknown.
//   node scripts/unnamed.mjs <tree.tsv>
// <tree.tsv> is `openrage-cli rpf9 tree-install <build>` (path, archive, kind), where an unknown leaf shows as hash_<16 hex>.
// Each row is [hash, group, kind]: hash is the 64-bit name hash of the leaf as "0x" and 16 upper-case hex digits, group an
// index into groups (the folder holding it) and kind what the build's tables say it is. Rows are sorted by group, then hash.
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UNNAMED_LEAF } from './hashes.mjs';

const [treeFile] = process.argv.slice(2);
if (!treeFile) { console.error('usage: node scripts/unnamed.mjs <tree.tsv>'); process.exit(2); }
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../data/gta6/unnamed.json');

// A path listed twice (a later archive over an earlier one) is one entry.
const seen = new Set(), rows = [];
for await (const line of createInterface({ input: createReadStream(treeFile), crlfDelay: Infinity })) {
  const [path, , kind = ''] = line.split('\t');
  if (!path || seen.has(path)) continue;
  seen.add(path);
  const cut = path.lastIndexOf('/'), m = UNNAMED_LEAF.exec(path.slice(cut + 1));
  if (m) rows.push([path.slice(0, Math.max(cut, 0)), '0x' + m[1].toUpperCase(), kind]);
}
rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
const groups = [...new Set(rows.map(r => r[0]))], at = new Map(groups.map((g, i) => [g, i]));
const text = JSON.stringify({
  note: 'Archive entries whose leaf name is not known yet, by folder. The hash is the game\'s 64-bit name hash of the leaf name, ' +
    'lower-cased (a plain file keeps its extension); a name whose hash matches one here can be submitted and is accepted on the hash alone.',
  total: seen.size,
  named: seen.size - rows.length,
  groups,
  rows: rows.map(([g, h, k]) => [h, at.get(g), k]),
});
writeFileSync(OUT, text + '\n');
console.error(`entries ${seen.size}, unnamed ${rows.length} in ${groups.length} folders, ${(text.length / 1e6).toFixed(1)} MB`);
