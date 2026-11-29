// Builds data/gta6/vehicle-info.json: per vehicle, the numbers its definition, its handling entry, its performance
// row and its ratings state, as the game's own documents state them.
//   node scripts/vehicle-info.mjs <vehicles.json> <out.json> <vehicle-xml-dir> <handling.xml> [performance.meta ...]
// <vehicle-xml-dir> holds the XML of the documents of packs/base/data/vehicles/vehicle_metadata in packs.rpf, each written
// by `openrage-cli meta to-xml` from what `rpf9 extract ... --decrypt` writes; <handling.xml> is data/vehiclehandling of
// data.rpf through the same two commands; the performance files are common.rpf's data/vehicles/performance/*.meta, plain
// XML. A field the parser names keeps its name, any other is its 32-bit hash as 0xHHHHHHHH. No unit is converted.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [siteFile, outFile, xmlDir, handlingFile, ...perfFiles] = process.argv.slice(2);
if (!handlingFile) throw new Error('usage: vehicle-info.mjs <vehicles.json> <out.json> <vehicle-xml-dir> <handling.xml> [performance.meta ...]');

const MODEL = 'hash_E59AA857';
const field = tag => tag.replace(/^hash_([0-9A-F]{8})$/, '0x$1');
// A float32 the XML prints at double precision, in the fewest digits that read back to the same float32.
const num = text => {
  const x = Number(text);
  if (!Number.isFinite(x)) return text;
  if (Number.isInteger(x)) return Number.isSafeInteger(x) ? x : text;
  for (let p = 1; p < 17; p++) if (Math.fround(+x.toPrecision(p)) === Math.fround(x)) return +x.toPrecision(p);
  return x;
};
const value = v => v === 'true' ? true : v === 'false' ? false : num(v);
const joaat = s => {
  let h = 0;
  for (const c of Buffer.from(s.toLowerCase())) { h = (h + c) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0; }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0;
  return (h + (h << 15)) >>> 0;
};
// A name as its 32-bit hash, which is what an unnamed one is written as.
const key = n => /^(hash_|0x)[0-9a-f]{8}$/i.test(n) ? parseInt(n.slice(-8), 16) : joaat(n);
const text = t => /^hash_[0-9A-F]{8}$/.test(t) ? field(t) : t;

// The fields of the element whose children sit at `indent` spaces from `lines[from]` to its closing line: a value, a
// vector as "x y z", a short text, and a list of values as one text; a nested structure or a list of texts is left out.
function fields(lines, from, indent) {
  const pad = ' '.repeat(indent), out = [];
  let i = from;
  for (; i < lines.length; i++) {
    const l = lines[i], depth = l.length - l.trimStart().length;
    if (depth < indent) break;
    if (depth > indent) continue;
    let m;
    if ((m = /^\s*<([\w.]+) value="([^"]*)"\s*\/>$/.exec(l))) out.push([field(m[1]), value(m[2])]);
    else if ((m = /^\s*<([\w.]+) x="([^"]*)" y="([^"]*)"(?: z="([^"]*)")?(?: w="([^"]*)")?\s*\/>$/.exec(l)))
      out.push([field(m[1]), m.slice(2).filter(v => v !== undefined).map(num).join(' ')]);
    else if ((m = /^\s*<([\w.]+)>([^<]{1,48})<\/\1>$/.exec(l))) out.push([field(m[1]), text(m[2])]);
    else if ((m = /^\s*<([\w.]+)>$/.exec(l))) {
      const items = [];
      let j = i + 1;
      for (; j < lines.length && !lines[j].startsWith(pad + '</'); j++) {
        const v = /^\s*<Item value="([^"]*)"\/>$/.exec(lines[j]);
        if (lines[j].startsWith(pad + '  <') && !lines[j].startsWith(pad + '   ')) items.push(v ? num(v[1]) : null);
      }
      if (items.length && items.every(v => v !== null)) out.push([field(m[1]), items.join(' ')]);
      i = j;
    }
  }
  return [out, i];
}

// modelName -> the definition's fields; the first document that defines a model wins.
const models = new Map();
for (const file of readdirSync(xmlDir).filter(f => f.endsWith('.xml'))) {
  const lines = readFileSync(join(xmlDir, file), 'utf8').split('\n').map(l => l.trimEnd());
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== `    <Item type="${MODEL}">`) continue;
    const [got, end] = fields(lines, i + 1, 6);
    const name = got.find(([k]) => k === 'modelName')?.[1];
    if (name && !models.has(name.toLowerCase())) models.set(name.toLowerCase(), got);
    i = end;
  }
}

// handling name's hash -> its parent's name and the fields of each block of its data.
const handling = new Map();
{
  const lines = readFileSync(handlingFile, 'utf8').split('\n').map(l => l.trimEnd());
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] !== '    <Item type="CHandlingEntry">') continue;
    const name = /<HandlingName>([^<]*)</.exec(lines[i + 1])?.[1];
    const parent = /<ParentName>([^<]*)</.exec(lines[i + 2])?.[1];
    const out = parent ? [['ParentName', text(parent)]] : [];
    let j = i + 1;
    for (; j < lines.length && lines[j] !== '    </Item>'; j++) {
      const m = /^        <Item type="([^"]*)">$/.exec(lines[j]);
      if (!m) continue;
      const [got, end] = fields(lines, j + 1, 10);
      for (const [k, v] of got) out.push([out.some(([o]) => o === k) ? `${field(m[1])}.${k}` : k, v]);
      j = end;
    }
    if (name && !handling.has(key(name))) handling.set(key(name), out);
    i = j;
  }
}

// handling name, lowercased -> the performance and ratings rows the files state for it, a group's fields as group.field.
const performance = new Map();
for (const file of perfFiles) {
  const lines = readFileSync(file, 'utf8').split('\n').map(l => l.trimEnd());
  for (let i = 0; i < lines.length; i++) {
    const name = /^    <Item key="([^"]*)">$/.exec(lines[i])?.[1]?.toLowerCase();
    if (!name) continue;
    const out = performance.get(name) || [];
    let j = i + 1, group = '';
    for (; j < lines.length && lines[j] !== '    </Item>'; j++) {
      const open = /^      <(\w+)>$/.exec(lines[j]), m = /^\s*<(\w+) value\s*=\s*"([^"]*)"\s*\/>$/.exec(lines[j]);
      if (open) group = open[1] + '.';
      else if (/^      <\//.test(lines[j])) group = '';
      else if (m) out.push([group + m[1], Number.isFinite(+m[2]) ? +m[2] : m[2]]); // plain text: its digits as written
    }
    performance.set(name, out);
    i = j;
  }
}

const site = JSON.parse(readFileSync(siteFile, 'utf8'));
const vehicles = {};
let defined = 0, handled = 0, rated = 0, named = 0, hashed = 0;
for (const row of site.rows) {
  const model = models.get(row[0].toLowerCase()) || [];
  const id = (model.find(([k]) => k === 'handlingId')?.[1] || row[6]?.handling || '').toLowerCase();
  const hid = key(id);
  const entry = [
    ...model.map(([k, v]) => ['model.' + k, v]),
    ...(handling.get(hid) || []).map(([k, v]) => ['handling.' + k, v]),
    ...(performance.get(id) || []).map(([k, v]) => ['performance.' + k, v]),
  ];
  if (!entry.length) continue;
  defined += model.length > 0; handled += handling.has(hid); rated += performance.has(id);
  for (const [k] of entry) /(^|\.)0x[0-9A-F]{8}$/.test(k) ? hashed++ : named++;
  vehicles[row[0]] = entry;
}
writeFileSync(outFile, JSON.stringify({
  note: 'Each vehicle\'s definition, handling entry and performance and ratings rows as the game\'s own metadata states them, in its units; a field the parser does not name is its hash.',
  vehicles,
}));
console.log(`${Object.keys(vehicles).length} of ${site.rows.length} vehicles: ${defined} with a definition, ${handled} with a handling entry, ` +
  `${rated} with performance rows; ${named} fields named, ${hashed} hashed (${models.size} definitions, ${handling.size} handling entries, ${performance.size} performance keys read)`);
