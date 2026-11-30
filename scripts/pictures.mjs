// Writes, for each kind in img/gta6/:
//   data/gta6/pictures/<kind>.json  the names that have a picture, in the order the page lists them
//   img/gta6/sheets/<kind>/<n>.webp  those pictures 64 to a sheet, in that order, so a list asks for a sheet and not 64 files
// The picture at place i of the list is cell i % 64 (rows of 8) of sheet floor(i / 64). The page reads CELLS and SIDE as 64 and 8.
//   node scripts/pictures.mjs        (needs ImageMagick's `magick` on the path)
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);

const SIDE = 8, CELLS = SIDE * SIDE, PIXELS = 192;
const hashOnly = name => /^(hash_|0x)[0-9a-f]+$/i.test(name);

mkdirSync('data/gta6/pictures', { recursive: true });
for (const kind of readdirSync('img/gta6').filter(k => k !== 'sheets')) {
  const have = new Set(readdirSync(`img/gta6/${kind}`).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)));
  // The page's order: the data file's rows, the ones known only by a hash last. A picture of no row goes after them.
  const file = `data/gta6/${kind}.json`;
  const rows = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')).rows || []).map(r => String(r[0]).toLowerCase()) : [];
  const listed = [...new Set(rows)].filter(n => have.has(n));
  const names = [...listed.filter(n => !hashOnly(n)), ...listed.filter(hashOnly)];
  const seen = new Set(names);
  names.push(...[...have].filter(n => !seen.has(n)).sort());
  writeFileSync(`data/gta6/pictures/${kind}.json`, JSON.stringify(names));

  const out = `img/gta6/sheets/${kind}`;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const sheet = async n => {
    const list = `${out}/${n}.txt`;
    writeFileSync(list, names.slice(n * CELLS, (n + 1) * CELLS).map(f => `img/gta6/${kind}/${f}.webp`).join('\n'));
    // Windows now and then refuses the write of a file in a folder just made: asked again, it takes it.
    for (let tries = 3; ; tries--) {
      try {
        await run('magick', ['montage', `@${list}`, '-tile', `${SIDE}x${SIDE}`, '-geometry', `${PIXELS}x${PIXELS}+0+0`, '-background', 'none',
          '-quality', '72', `${out}/${n}.webp`]);
        break;
      } catch (e) { if (tries <= 1) throw e; }
    }
    rmSync(list);
  };
  const todo = Array.from({ length: Math.ceil(names.length / CELLS) }, (_, n) => n);
  await Promise.all(Array.from({ length: 8 }, async () => { for (let n; (n = todo.shift()) !== undefined;) await sheet(n); }));
  console.log(kind, names.length, 'pictures,', Math.ceil(names.length / CELLS), 'sheets');
}
