// Writes data/gta6/pictures/<kind>.json, the names that have a picture in img/gta6/<kind>/, so the page asks only for those.
//   node scripts/pictures.mjs
import { readdirSync, writeFileSync, mkdirSync } from 'node:fs';

mkdirSync('data/gta6/pictures', { recursive: true });
for (const kind of readdirSync('img/gta6')) {
  const names = readdirSync(`img/gta6/${kind}`).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)).sort();
  writeFileSync(`data/gta6/pictures/${kind}.json`, JSON.stringify(names));
  console.log(kind, names.length);
}
