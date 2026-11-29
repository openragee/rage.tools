// Checks submitted native names. Run by the workflows from the base branch only: a submission is read as data, never run.
//   node contributions.mjs pr <merged contributions.json> <author> <changed-files list>
//   node contributions.mjs issue <issue body file> <author>      appends the entry when it is valid
//   node contributions.mjs selftest
// Prints the comment to post, and exits 0 when the submission is accepted, 1 when it is refused.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const LIST = 'data/gta6/contributions.json', NATIVES = 'https://raw.githubusercontent.com/ragetools/vi-natives/main/natives/natives.json';
const HASH = /^0x[0-9A-F]{16}$/, NAME = /^_?[A-Z][A-Z0-9_]{2,79}$/, SPACE = /^[A-Z]{2,24}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEYS = ['hash', 'name', 'namespace', 'by', 'evidence', 'date'];
const MAX_NEW = 50, MAX_BYTES = 1_000_000;

// hash -> whether the research already names it (vi-natives' natives.json; an estimate is not a name)
export function researchNames(json) {
  const out = new Map();
  for (const group of Object.values(json)) if (group && typeof group === 'object')
    for (const [hash, n] of Object.entries(group)) out.set(hash, n.confidence !== 'unnamed' && !n.confidence.startsWith('rage.tools estimate'));
  return out;
}

// The problem with one entry, or null when it can be accepted.
export function problemWith(entry, named, taken, author) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 'an entry is not an object';
  const extra = Object.keys(entry).filter(k => !KEYS.includes(k));
  if (extra.length) return `unknown field ${JSON.stringify(extra[0])}`;
  for (const k of KEYS) if (k in entry && typeof entry[k] !== 'string') return `${k} is not text`;
  const { hash = '', name = '', namespace, by, evidence = '', date } = entry;
  if (!HASH.test(hash)) return `${JSON.stringify(hash)} is not a hash written like 0x004EEA922F2370BD (upper case)`;
  if (!named.has(hash)) return `${hash} is not a native of this build`;
  if (named.get(hash)) return `${hash} already has a name from the research`;
  if (taken.has(hash)) return `${hash} already has an accepted submission`;
  if (!NAME.test(name) || /^_?0X/.test(name)) return `${JSON.stringify(name)} is not a native name: upper case letters, digits and underscores, 3 to 80 characters`;
  if (namespace !== undefined && !SPACE.test(namespace)) return `${JSON.stringify(namespace)} is not a namespace: upper case letters only`;
  if (evidence.trim().length < 20 || evidence.length > 2000) return 'the evidence must say how the name was found, in 20 to 2,000 characters';
  if (by !== undefined) {
    if (by.length > 40 || /[\u0000-\u001f<>]/.test(by)) return 'the credit is over 40 characters or holds a character that is not allowed';
    if (by.startsWith('@') && by.toLowerCase() !== '@' + author.toLowerCase()) return `the credit ${by} is not the account that submitted it (@${author}); use your own username, a plain name, or anon`;
  }
  if (date !== undefined && !DATE.test(date)) return 'the date is not written YYYY-MM-DD';
  return null;
}

// A pull request may only append entries to the list: every earlier entry stays as it was.
export function reviewList(base, text, named, author) {
  let next;
  try { next = JSON.parse(text); } catch (e) { return { problems: ['the list is not valid JSON: ' + e.message], added: [] }; }
  if (!Array.isArray(next)) return { problems: ['the list is not a JSON array'], added: [] };
  if (next.length <= base.length || JSON.stringify(next.slice(0, base.length)) !== JSON.stringify(base))
    return { problems: ['entries may only be added at the end of the list; an earlier entry was changed, moved or removed, or nothing was added'], added: [] };
  const added = next.slice(base.length), taken = new Set(base.map(e => e.hash)), problems = [];
  if (added.length > MAX_NEW) problems.push(`one pull request may add at most ${MAX_NEW} names; this one adds ${added.length}`);
  for (const entry of added) {
    const problem = problemWith(entry, named, taken, author);
    if (problem) problems.push(problem); else taken.add(entry.hash);
  }
  return { problems, added };
}

// The fields of the "Submit a native's name" issue form, as an entry.
export function entryFromIssue(body, author, today) {
  const field = label => { const m = new RegExp(`### ${label}\\s*\\n+([\\s\\S]*?)(?=\\n### |$)`).exec(body); const v = m ? m[1].trim() : ''; return v === '_No response_' ? '' : v; };
  const credit = field('Credit'), other = field('Name to credit');
  const entry = { hash: field('Native hash').replace(/^0X/i, '0x').replace(/[0-9a-f]+$/i, h => h.toUpperCase()), name: field('Proposed name').toUpperCase() };
  if (field('Namespace')) entry.namespace = field('Namespace').toUpperCase();
  entry.by = credit.startsWith('My GitHub') ? '@' + author : credit.startsWith('Another') && other ? other : 'anon';
  entry.evidence = field('How you found it');
  entry.date = today;
  return entry;
}

const bullets = list => list.map(p => `- ${p}`).join('\n');
const table = list => ['| Hash | Name | Credit |', '|---|---|---|', ...list.map(e => `| \`${e.hash}\` | \`${e.namespace ? e.namespace + '::' : ''}${e.name}\` | ${(e.by || 'anon').replace(/[|`]/g, '')} |`)].join('\n');
// A submitted file is capped; the repository's own files are read whole.
const read = (path, submitted = false) => { const text = readFileSync(path, 'utf8'); if (submitted && text.length > MAX_BYTES) throw new Error(path + ' is too large'); return text; };

async function main([mode, file, author, changed]) {
  if (mode === 'selftest') return selftest();
  const response = await fetch(NATIVES);
  if (!response.ok) throw new Error(`${NATIVES}: HTTP ${response.status}`);
  const named = researchNames(await response.json()), base = JSON.parse(read(LIST));
  if (mode === 'pr') {
    const others = read(changed).split('\n').map(s => s.trim()).filter(s => s && s !== LIST);
    const { problems, added } = others.length
      ? { problems: [`a names pull request may change only \`${LIST}\`; this one also changes ${others.slice(0, 5).map(s => `\`${s}\``).join(', ')}. A maintainer will look at it`], added: [] }
      : reviewList(base, read(file, true), named, author);
    if (problems.length) { console.log(`This pull request was checked automatically and cannot be merged yet:\n\n${bullets(problems)}\n\nPush a fix and it is checked again. [CONTRIBUTING.md](../blob/main/CONTRIBUTING.md) has the rules.`); return 1; }
    console.log(`Checked automatically and accepted, thank you. ${added.length === 1 ? 'This name is' : `These ${added.length} names are`} merged and will show on the site as tentative, community names:\n\n${table(added)}`);
    return 0;
  }
  if (mode === 'issue') {
    const entry = entryFromIssue(read(file, true), author, new Date().toISOString().slice(0, 10));
    const problem = problemWith(entry, named, new Set(base.map(e => e.hash)), author);
    if (problem) { console.log(`This submission was checked automatically and cannot be accepted yet:\n\n- ${problem}\n\nEdit the issue to fix it and it is checked again.`); return 1; }
    writeFileSync(LIST, JSON.stringify([...base, entry], null, 2) + '\n');
    console.log(`Checked automatically and accepted, thank you. This name is now in the list and will show on the site as a tentative, community name:\n\n${table([entry])}`);
    return 0;
  }
  console.error('usage: contributions.mjs pr|issue|selftest …');
  return 2;
}

function selftest() {
  const assert = (ok, what) => { if (!ok) { console.error('FAILED: ' + what); process.exitCode = 1; } };
  const named = new Map([['0x00000000000000AA', false], ['0x00000000000000BB', true], ['0x00000000000000CC', false]]);
  const good = { hash: '0x00000000000000AA', name: 'GET_THING', by: '@Someone', evidence: 'Called with a ped in the intro script.' };
  const bad = (change, author = 'someone') => problemWith({ ...good, ...change }, named, new Set(), author);
  assert(bad({}) === null, 'a good entry passes, and the username check ignores case');
  assert(bad({ hash: '0x00000000000000aa' }) && bad({ hash: '0x00000000000000DD' }) && bad({ hash: '0x00000000000000BB' }), 'a hash must be upper case, known and unnamed');
  assert(bad({ name: 'get_thing' }) && bad({ name: 'A' }) && bad({ name: '_0XAB12' }) && bad({ name: 'X<SCRIPT>' }), 'a name must look like a native name');
  assert(bad({ by: '@other' }) && bad({ by: 'x'.repeat(41) }) && bad({ by: '<b>' }) && bad({ by: 'Plain Name' }) === null, 'a credit cannot claim another account');
  assert(bad({ evidence: 'short' }) && bad({ extra: 'x' }) && bad({ namespace: 'Misc' }) && bad({ date: 'today' }), 'evidence, fields, namespace and date are checked');
  assert(problemWith(good, named, new Set([good.hash]), 'someone'), 'a hash is accepted once');
  const base = [good], more = { ...good, hash: '0x00000000000000CC', name: 'SET_THING' };
  assert(reviewList(base, JSON.stringify([good, more]), named, 'someone').problems.length === 0, 'appending is accepted');
  assert(reviewList(base, JSON.stringify([more, good]), named, 'someone').problems.length === 1, 'reordering is refused');
  assert(reviewList(base, JSON.stringify([{ ...good, name: 'OTHER' }, more]), named, 'someone').problems.length === 1, 'editing an earlier entry is refused');
  assert(reviewList(base, JSON.stringify([good]), named, 'someone').problems.length === 1 && reviewList(base, '{', named, 'x').problems.length === 1, 'nothing added, and broken JSON, are refused');
  assert(reviewList(base, JSON.stringify([good, more, more]), named, 'someone').problems.length === 1, 'the same hash twice in one pull request is refused');
  const body = '### Native hash\n\n0x00000000000000aa\n\n### Proposed name\n\nget_thing\n\n### Namespace\n\n_No response_\n\n### How you found it\n\nCalled with a ped in the intro script.\n\n### Credit\n\nMy GitHub username\n\n### Name to credit\n\n_No response_';
  const entry = entryFromIssue(body, 'Someone', '2026-01-02');
  assert(entry.hash === good.hash && entry.name === 'GET_THING' && entry.by === '@Someone' && !('namespace' in entry) && entry.date === '2026-01-02', 'an issue form becomes an entry');
  assert(entryFromIssue(body.replace('My GitHub username', 'Anonymous'), 'x', 'd').by === 'anon', 'an anonymous credit');
  assert(problemWith(entry, named, new Set(), 'Someone') === null, 'the entry from an issue passes');
  if (!process.exitCode) console.log('selftest passed');
  return process.exitCode || 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
