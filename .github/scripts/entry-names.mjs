// Checks submitted names of archive entries. Run by the workflows from the base branch only: a submission is read as data, never run.
//   node entry-names.mjs pr <merged names.json> <author> <changed-files list>
//   node entry-names.mjs issue <issue body file> <author>      appends the names that are accepted
//   node entry-names.mjs selftest
// A name is accepted when the game's 64-bit hash of it is an entry ragetools/vi-data's unnamed.json lists and nobody has named yet:
// the hash is the proof, so no person reviews it. Prints the comment to post, and exits 0 when something is accepted, 1 when not.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { murmur64, hex64 } from '../../scripts/hashes.mjs';

const LIST = 'data/gta6/names.json', UNNAMED = 'https://raw.githubusercontent.com/ragetools/vi-data/main/unnamed.json';
const HASH = /^0x[0-9A-F]{16}$/, NAME = /^[a-z0-9_@.+\-[\]]{1,200}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEYS = ['hash', 'name', 'by', 'date'];
const MAX_NEW = 500, MAX_BYTES = 1_000_000;

export const hashOf = name => '0x' + hex64(murmur64(name));
export const unnamedHashes = json => new Set(Object.values(json.folders || {}).flatMap(entries => entries.map(e => e.hash)));

// The problem with one entry, or null when it can be accepted.
export function problemWith(entry, unnamed, taken, author) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 'an entry is not an object';
  const extra = Object.keys(entry).filter(k => !KEYS.includes(k));
  if (extra.length) return `unknown field ${JSON.stringify(extra[0])}`;
  for (const k of KEYS) if (k in entry && typeof entry[k] !== 'string') return `${k} is not text`;
  const { hash = '', name = '', by, date } = entry;
  if (!NAME.test(name)) return `${JSON.stringify(name.slice(0, 60))} is not an entry name: lower-case letters, digits and _ @ . + - [ ], at most 200 characters, no folder`;
  if (!HASH.test(hash)) return `${JSON.stringify(hash)} is not a hash written like 0xC5DFEB180225A12A (upper case)`;
  if (hashOf(name) !== hash) return `\`${name}\` hashes to ${hashOf(name)}, not ${hash}`;
  if (!unnamed.has(hash)) return `\`${name}\` (${hash}) is not an unnamed entry of this build`;
  if (taken.has(hash)) return `\`${name}\` (${hash}) already has an accepted name`;
  if (by !== undefined) {
    if (by.length > 40 || /[\u0000-\u001f<>]/.test(by)) return 'the credit is over 40 characters or holds a character that is not allowed';
    if (by.startsWith('@') && by.toLowerCase() !== '@' + author.toLowerCase()) return `the credit ${by} is not the account that submitted it (@${author}); use your own username, a plain name, or anon`;
  }
  if (date !== undefined && !DATE.test(date)) return 'the date is not written YYYY-MM-DD';
  return null;
}

// A pull request may only append entries to the list: every earlier entry stays as it was.
export function reviewList(base, text, unnamed, author) {
  let next;
  try { next = JSON.parse(text); } catch (e) { return { problems: ['the list is not valid JSON: ' + e.message], added: [] }; }
  if (!Array.isArray(next)) return { problems: ['the list is not a JSON array'], added: [] };
  if (next.length <= base.length || JSON.stringify(next.slice(0, base.length)) !== JSON.stringify(base))
    return { problems: ['entries may only be added at the end of the list; an earlier entry was changed, moved or removed, or nothing was added'], added: [] };
  const added = next.slice(base.length), taken = new Set(base.map(e => e.hash)), problems = [];
  if (added.length > MAX_NEW) problems.push(`one pull request may add at most ${MAX_NEW} names; this one adds ${added.length}`);
  for (const entry of added) {
    const problem = problemWith(entry, unnamed, taken, author);
    if (problem) problems.push(problem); else taken.add(entry.hash);
  }
  return { problems, added };
}

// The fields of the "Submit names of archive entries" issue form: the names, one a line, and the credit.
// A line may hold a path; its leaf is the name. Case and surrounding spaces or backticks do not matter.
export function namesFromIssue(body) {
  const field = label => { const m = new RegExp(`### ${label}\\s*\\n+([\\s\\S]*?)(?=\\n### |$)`).exec(body); const v = m ? m[1].trim() : ''; return v === '_No response_' ? '' : v; };
  const names = field('Names').replace(/^```\w*$/gm, '').split('\n')
    .map(l => l.trim().replace(/^`+|`+$/g, '').trim()).filter(Boolean)
    .map(l => l.slice(Math.max(l.lastIndexOf('/'), l.lastIndexOf('\\')) + 1).toLowerCase());
  return { names: [...new Set(names)], credit: field('Credit'), other: field('Name to credit') };
}

// Splits an issue's names into accepted entries and refused lines.
export function judgeIssue(body, author, unnamed, base, today) {
  const { names, credit, other } = namesFromIssue(body);
  const by = credit.startsWith('My GitHub') ? '@' + author : credit.startsWith('Another') && other ? other : 'anon';
  const taken = new Set(base.map(e => e.hash)), accepted = [], refused = [];
  if (!names.length) refused.push('no name was given: write one name a line under "Names"');
  if (names.length > MAX_NEW) { refused.push(`one submission may hold at most ${MAX_NEW} names; this one holds ${names.length}`); return { accepted, refused }; }
  for (const name of names) {
    const entry = { hash: NAME.test(name) ? hashOf(name) : '', name, by, date: today };
    const problem = problemWith(entry, unnamed, taken, author);
    if (problem) refused.push(problem); else { taken.add(entry.hash); accepted.push(entry); }
  }
  return { accepted, refused };
}

const bullets = list => list.map(p => `- ${p}`).join('\n');
const table = list => ['| Hash | Name | Credit |', '|---|---|---|', ...list.map(e => `| \`${e.hash}\` | \`${e.name}\` | ${(e.by || 'anon').replace(/[|`]/g, '')} |`)].join('\n');
// A submitted file is capped; the repository's own files are read whole.
const read = (path, submitted = false) => { const text = readFileSync(path, 'utf8'); if (submitted && text.length > MAX_BYTES) throw new Error(path + ' is too large'); return text; };
const listOf = () => { try { return JSON.parse(read(LIST)); } catch (e) { if (e.code === 'ENOENT') return []; throw e; } };

async function main([mode, file, author, changed]) {
  if (mode === 'selftest') return selftest();
  const response = await fetch(UNNAMED);
  if (!response.ok) throw new Error(`${UNNAMED}: HTTP ${response.status}`);
  const unnamed = unnamedHashes(await response.json()), base = listOf();
  if (mode === 'pr') {
    const others = read(changed).split('\n').map(s => s.trim()).filter(s => s && s !== LIST);
    const { problems, added } = others.length
      ? { problems: [`an entry names pull request may change only \`${LIST}\`; this one also changes ${others.slice(0, 5).map(s => `\`${s}\``).join(', ')}. A maintainer will look at it`], added: [] }
      : reviewList(base, read(file, true), unnamed, author);
    if (problems.length) { console.log(`This pull request was checked automatically and cannot be merged yet:\n\n${bullets(problems.slice(0, 50))}\n\nPush a fix and it is checked again. [CONTRIBUTING.md](../blob/main/CONTRIBUTING.md) has the rules.`); return 1; }
    console.log(`Checked automatically and accepted, thank you: every name hashes to an unnamed entry. ${added.length === 1 ? 'This name is' : `These ${added.length} names are`} merged:\n\n${table(added)}`);
    return 0;
  }
  if (mode === 'issue') {
    const { accepted, refused } = judgeIssue(read(file, true), author, unnamed, base, new Date().toISOString().slice(0, 10));
    const notes = refused.length ? `\n\n${refused.length === 1 ? 'One line was' : `${refused.length} lines were`} not accepted:\n\n${bullets(refused.slice(0, 50))}${refused.length > 50 ? `\n- and ${refused.length - 50} more` : ''}` : '';
    if (!accepted.length) { console.log(`This submission was checked automatically and nothing in it can be accepted yet.${notes}\n\nEdit the issue to fix it and it is checked again.`); return 1; }
    writeFileSync(LIST, JSON.stringify([...base, ...accepted], null, 2) + '\n');
    console.log(`Checked automatically and accepted, thank you: ${accepted.length === 1 ? 'this name hashes' : `these ${accepted.length} names hash`} to unnamed entries and ${accepted.length === 1 ? 'is' : 'are'} now in the list.\n\n${table(accepted)}${notes}${refused.length ? '\n\nOpen a new issue for those once they are fixed.' : ''}`);
    return 0;
  }
  console.error('usage: entry-names.mjs pr|issue|selftest …');
  return 2;
}

function selftest() {
  const assert = (ok, what) => { if (!ok) { console.error('FAILED: ' + what); process.exitCode = 1; } };
  assert(hashOf('tempesta') === '0xC5DFEB180225A12A', 'the 64-bit name hash');
  const [a, b, c] = ['tempesta', 'prop_thing_01a', 'speech.awc'], unnamed = new Set([hashOf(a), hashOf(b), hashOf(c)]);
  const good = { hash: hashOf(a), name: a, by: '@Someone', date: '2026-01-02' };
  const bad = (change, author = 'someone') => problemWith({ ...good, ...change }, unnamed, new Set(), author);
  assert(bad({}) === null, 'a good entry passes, and the username check ignores case');
  assert(bad({ hash: hashOf(a).toLowerCase() }) && bad({ hash: hashOf(b) }) && bad({ name: 'adder', hash: hashOf('adder') }), 'the hash must be upper case, of the name, and unnamed');
  assert(bad({ name: 'Tempesta' }) && bad({ name: 'a/tempesta' }) && bad({ name: 'x<b>' }) && bad({ name: '' }), 'a name is a lower-case leaf');
  assert(bad({ by: '@other' }) && bad({ by: 'x'.repeat(41) }) && bad({ by: '<b>' }) && bad({ by: 'Plain Name' }) === null, 'a credit cannot claim another account');
  assert(bad({ extra: 'x' }) && bad({ date: 'today' }), 'fields and date are checked');
  assert(problemWith(good, unnamed, new Set([good.hash]), 'someone'), 'a hash is accepted once');
  const base = [good], more = { ...good, hash: hashOf(b), name: b };
  assert(reviewList(base, JSON.stringify([good, more]), unnamed, 'someone').problems.length === 0, 'appending is accepted');
  assert(reviewList(base, JSON.stringify([more, good]), unnamed, 'someone').problems.length === 1, 'reordering is refused');
  assert(reviewList(base, JSON.stringify([{ ...good, name: 'other' }, more]), unnamed, 'someone').problems.length === 1, 'editing an earlier entry is refused');
  assert(reviewList(base, JSON.stringify([good]), unnamed, 'x').problems.length === 1 && reviewList(base, '{', unnamed, 'x').problems.length === 1, 'nothing added, and broken JSON, are refused');
  assert(reviewList(base, JSON.stringify([good, more, more]), unnamed, 'someone').problems.length === 1, 'the same hash twice in one pull request is refused');
  const body = '### Names\n\n```text\nTempesta\n  `stream/props/prop_thing_01a`  \nnot_a_real_name\ntempesta\n```\n\n### Credit\n\nMy GitHub username\n\n### Name to credit\n\n_No response_';
  const { accepted, refused } = judgeIssue(body, 'Someone', unnamed, [], '2026-01-02');
  assert(accepted.length === 2 && accepted[0].name === a && accepted[1].name === b && accepted[0].by === '@Someone' && accepted[0].date === '2026-01-02', 'an issue\'s names become entries, folders and case dropped, a repeat ignored');
  assert(refused.length === 1 && /not an unnamed entry/.test(refused[0]), 'a name that hashes to no unnamed entry is refused');
  assert(judgeIssue(body, 'x', unnamed, [good], '2026-01-02').accepted.length === 1, 'an entry already named is not accepted again');
  assert(judgeIssue(body.replace('My GitHub username', 'Anonymous'), 'x', unnamed, [], '2026-01-02').accepted[0].by === 'anon', 'an anonymous credit');
  assert(judgeIssue(body.replace('My GitHub username', 'Another name (write it below)').replace('_No response_', 'Plain Name'), 'x', unnamed, [], '2026-01-02').accepted[0].by === 'Plain Name', 'another name');
  assert(judgeIssue('### Names\n\n_No response_', 'x', unnamed, [], '2026-01-02').accepted.length === 0, 'an empty submission accepts nothing');
  for (const e of accepted) assert(problemWith(e, unnamed, new Set(), 'Someone') === null, 'an entry from an issue passes the pull request check');
  if (!process.exitCode) console.log('selftest passed');
  return process.exitCode || 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
