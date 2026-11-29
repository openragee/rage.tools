// Builds data/gta6/scripts.json: every compiled script program of a GTA VI build, with the natives each one calls.
//   node scripts/scripts.mjs <openrage-cli> <programs-folder> <natives.json> <names-programs.tsv> <out.json>
// <programs-folder> holds the build's script archives deciphered with `openrage-cli rpf9 extract <archive> <folder>/<archive>/<inner> <inner> --decrypt`,
// one run per archive nested in script.rpf and pack/story000/story000_script.rpf, so a file's path under it is its path in the build.
// <natives.json> is ragetools/vi-natives' natives/natives.json; <names-programs.tsv> is openrage's assets/gta6_script_names/names-programs.tsv.
// A native is keyed by the handler address its research gives it.
import { execFileSync } from 'node:child_process';
import { openSync, readSync, closeSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const [cli, root, nativesFile, programsFile, out] = process.argv.slice(2);
if (!out) { console.error('usage: node scripts/scripts.mjs <openrage-cli> <programs-folder> <natives.json> <names-programs.tsv> <out.json>'); process.exit(2); }

function joaat(text) {
  let h = 0;
  for (const c of Buffer.from(text.toLowerCase())) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0;
  return (h + (h << 15)) >>> 0;
}
const hex8 = n => '0x' + n.toString(16).toUpperCase().padStart(8, '0');

const natives = JSON.parse(readFileSync(nativesFile, 'utf8'));
const byRva = new Map();
for (const [ns, rows] of Object.entries(natives)) {
  if (typeof rows !== 'object') continue;
  for (const [hash, n] of Object.entries(rows)) if (n.research?.rva) byRva.set(parseInt(n.research.rva, 16), hash);
}

// A name counts only when its joaat is the program's hash.
const names = new Map();
for (const line of readFileSync(programsFile, 'utf8').split('\n').slice(1)) {
  const [hash, , name] = line.split('\t');
  if (name && joaat(name) === parseInt(hash, 16)) names.set(parseInt(hash, 16), name);
}

// A deciphered program starts with eight zero bytes; the CLI says which of those read as one.
const files = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) { walk(path); continue; }
    const fd = openSync(path, 'r'), head = Buffer.alloc(8);
    readSync(fd, head, 0, 8, 0); closeSync(fd);
    if (head.every(b => b === 0)) files.push(path);
  }
})(root);
files.sort();

const run = (...args) => JSON.parse(execFileSync(cli, ['script', ...args, '--json'], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }));
const programs = [];
let refused = 0, unkeyed = 0, sites = 0, keyedSites = 0;
for (const [i, file] of files.entries()) {
  let info, called;
  try { info = run(file); called = run(file, '--natives'); } catch { refused++; continue; }
  if (info.decodes) { refused++; continue; }
  const hash = parseInt(info.program, 16), calls = [];
  for (const n of called) {
    const key = byRva.get(parseInt(n.rva, 16));
    sites += n.sites;
    if (!key) { unkeyed++; continue; }
    keyedSites += n.sites;
    calls.push([key, n.sites]);
  }
  calls.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const path = relative(root, file).replaceAll('\\', '/');
  programs.push([hex8(hash), names.get(hash) ?? '', path, info.size, info.functions, calls]);
  if (i % 50 === 0) console.log(`${i}/${files.length} ${path}`);
}
programs.sort((a, b) => a[2].localeCompare(b[2]));

const doc = {
  build: 'GTA VI Xbox 1.0.2.1',
  note: 'Every compiled script program of the build: its hash, its name where known, where it lies, its deciphered size in bytes, its function count, and each native it calls with the number of call sites.',
  programs,
};
writeFileSync(out, JSON.stringify(doc));
const named = programs.filter(p => p[1]).length;
console.log(`${programs.length} programs (${named} named), ${refused} files refused; native call sites ${keyedSites} of ${sites} keyed, ${unkeyed} handler(s) natives.json does not hold`);
