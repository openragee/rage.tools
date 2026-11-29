// Builds data/gta6/progress.json: how many GTA VI natives and archive entries were named, day by day, from openrage's history.
//   node scripts/progress.mjs <openrage-checkout> <tree.tsv> <out.json>
// Reads origin/main of the checkout, never its working tree. <tree.tsv> is `openrage-cli rpf9 tree-install <build>` of the
// Xbox build: its rows are the entries counted. An entry counts as named on a day when that day's shipped names list holds
// its name, or holds a name whose hash an unnamed row (hash_<16 hex>) carries. One row per day: its last commit.
import { execFileSync } from 'node:child_process';
import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [repo, treeFile, out] = process.argv.slice(2);
if (!out) { console.error('usage: node scripts/progress.mjs <openrage-checkout> <tree.tsv> <out.json>'); process.exit(2); }
const NATIVES = 'assets/gta6_script_names/natives-gta6-merged.json';
const NAMES = 'assets/gta6_names/vocabulary.txt';
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 30 });

// The last commit of each day that changed `path`, oldest first: [date, short commit].
function days(path) {
  const rows = git('log', '--format=%cd %h', '--date=short', 'origin/main', '--', path).trim().split('\n').map(l => l.split(' '));
  const last = new Map();
  for (const [date, commit] of rows) if (!last.has(date)) last.set(date, commit); // log is newest first
  return [...last].reverse();
}

// The site's tiers: see tierOf in index.html.
const tierOf = c => c === 'unnamed' ? 'unnamed' : /medium|guess|inferred|differs|layout|context/.test(c) ? 'tentative' : 'named';
const natives = days(NATIVES).map(([date, commit]) => {
  const doc = JSON.parse(git('show', `${commit}:${NATIVES}`));
  let total = 0, named = 0, tentative = 0;
  for (const rows of Object.values(doc)) {
    if (typeof rows !== 'object') continue;
    for (const n of Object.values(rows)) {
      total++;
      const t = tierOf(n.confidence);
      if (t === 'named') named++; else if (t === 'tentative') tentative++;
    }
  }
  return [date, commit, total, named, tentative];
});

// name_hash64: the low half of MurmurHash3 x64-128 of the lower-cased name, seed 0.
const M = (1n << 64n) - 1n, C1 = 0x87C37B91114253D5n, C2 = 0x4CF5AD432745937Fn;
const rotl = (x, r) => ((x << BigInt(r)) | (x >> BigInt(64 - r))) & M;
const fmix = k => { k ^= k >> 33n; k = (k * 0xFF51AFD7ED558CCDn) & M; k ^= k >> 33n; k = (k * 0xC4CEB9FE1A85EC53n) & M; return k ^ (k >> 33n); };
const word = (b, at, n) => { let w = 0n; for (let i = n - 1; i >= 0; i--) w = (w << 8n) | BigInt(b[at + i]); return w; };
const mix1 = k => (rotl((k * C1) & M, 31) * C2) & M, mix2 = k => (rotl((k * C2) & M, 33) * C1) & M;
function nameHash64(text) {
  const b = Buffer.from(text.toLowerCase());
  let h1 = 0n, h2 = 0n, at = 0;
  for (; at + 16 <= b.length; at += 16) {
    h1 ^= mix1(word(b, at, 8)); h1 = (((rotl(h1, 27) + h2) & M) * 5n + 0x52DCE729n) & M;
    h2 ^= mix2(word(b, at + 8, 8)); h2 = (((rotl(h2, 31) + h1) & M) * 5n + 0x38495AB5n) & M;
  }
  const tail = b.length - at;
  if (tail > 8) h2 ^= mix2(word(b, at + 8, tail - 8));
  if (tail > 0) h1 ^= mix1(word(b, at, Math.min(tail, 8)));
  const len = BigInt(b.length);
  h1 ^= len; h2 ^= len; h1 = (h1 + h2) & M; h2 = (h2 + h1) & M;
  h1 = fmix(h1); h2 = fmix(h2);
  return ((h1 + h2) & M).toString(16).padStart(16, '0');
}
console.assert(nameHash64('levels/americas/script/parseddata_final') === 'abca4118fff70722', 'name_hash64 matches an archive table');

// Each row: the lower-cased '/'-suffixes of a named path (one of them is its entry's name), or the hash of an unnamed one.
const named = [], unnamed = [];
for await (const line of createInterface({ input: createReadStream(treeFile), crlfDelay: Infinity })) {
  const path = line.split('\t')[0].toLowerCase();
  if (!path) continue;
  const hashed = /(?:^|\/)hash_([0-9a-f]{16})$/.exec(path);
  if (hashed) { unnamed.push(hashed[1]); continue; }
  const parts = path.split('/');
  named.push(parts.map((_, i) => parts.slice(i).join('/')));
}
const total = named.length + unnamed.length;

const entries = days(NAMES).map(([date, commit]) => {
  const list = git('show', `${commit}:${NAMES}`).split('\n').map(l => l.trim().toLowerCase()).filter(l => l && !l.startsWith('//'));
  const names = new Set(list), hashes = new Set(list.map(nameHash64));
  const count = named.filter(s => s.some(x => names.has(x))).length + unnamed.filter(h => hashes.has(h)).length;
  return [date, commit, count, total];
});

writeFileSync(out, JSON.stringify({ natives, entries }));
console.log(`natives: ${natives.length} rows, entries: ${entries.length} rows of ${total} tree paths`);
for (const r of [...natives, ...entries]) console.log(r.join(' '));
