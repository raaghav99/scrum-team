// Which tests does a change need? Example for Dart and Flutter: copy it to tools/
// in the project. For other languages build the same idea with their own tools.
//   node tools/affected.mjs                 changes not committed yet
//   node tools/affected.mjs --since master  everything since a commit or branch
//   node tools/affected.mjs lib/ui/x.dart   these files
//   node tools/affected.mjs --criteria      each acceptance criterion and its tests
//   add --run to run them, --json for programs
//
// The answer comes from the imports: a test is needed if it reaches a changed
// file. tools/test-map.json can narrow that for screens (kept by the test
// reviewer). A file nobody knows means: run everything. Never guess "nothing".
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.AFFECTED_ROOT ?? resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = n => args.includes(n);
const since = flag('--since') ? args[args.indexOf('--since') + 1] : null;
const read = f => readFileSync(join(root, f), 'utf8');
const walk = d => existsSync(join(root, d)) ? readdirSync(join(root, d), { withFileTypes: true })
  .flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]) : [];
const dart = ['lib', 'test', 'tools'].flatMap(walk).filter(f => f.endsWith('.dart'));
const tests = dart.filter(f => f.startsWith('test/') && f.endsWith('_test.dart'));
const pkg = read('pubspec.yaml').match(/^name:\s*(\S+)/m)[1];

const usedBy = new Map();
for (const f of dart) {
  // Whole statement up to the semicolon: conditional imports name several files.
  for (const [, line] of read(f).matchAll(/^\s*(?:import|export|part)\s+(['"][^;]+);/gm)) for (const [, , uri] of line.matchAll(/(['"])([^'"]+)\1/g)) {
    const to = uri.startsWith(`package:${pkg}/`) ? 'lib/' + uri.slice(pkg.length + 9)
      : /^[a-z]+:/.test(uri) ? null : posix.normalize(posix.join(posix.dirname(f), uri));
    if (to) (usedBy.get(to) ?? usedBy.set(to, new Set()).get(to)).add(f);
  }
}
function reaches(file) {
  const seen = new Set([file]), todo = [file];
  while (todo.length) for (const u of usedBy.get(todo.pop()) ?? []) if (!seen.has(u)) { seen.add(u); todo.push(u); }
  return tests.filter(t => seen.has(t));
}

if (flag('--criteria')) {
  const of = {}, dup = [];
  // A criterion line may start with a list marker or be bold: "- 1.2 x", "**1.3** x".
  for (const d of walk('docs/criteria')) for (const [, n, text] of read(d).matchAll(/^[-*#>\s]*\*{0,2}(\d+\.\d+)\*{0,2}[.):\s]+(.+)$/gm))
    if (of[n]) dup.push(`${n} (${d})`); else of[n] = { text, tests: [] };
  for (const t of tests) for (const [, , name] of read(t).matchAll(/\b(?:test|testWidgets)\(\s*(['"])((?:\\.|(?!\1).)*)\1/gs))
    for (const n of (name.match(/^[\d., ]+/)?.[0] ?? '').match(/\d+\.\d+/g) ?? []) of[n]?.tests.push(`${t}: ${name}`);
  const none = Object.entries(of).filter(([, c]) => !c.tests.length);
  for (const [n, c] of Object.entries(of)) console.log(`${n} ${c.text.slice(0, 70)}\n${c.tests.map(t => '    ' + t).join('\n') || '    NO TEST'}`);
  console.log(`\n${Object.keys(of).length} criteria, ${none.length} without a test: ${none.map(([n]) => n).join(' ')}`);
  if (dup.length) console.log(`! same number used twice (one hides the other): ${dup.join(' ')}`);
  process.exit(0);
}

const git = (...a) => execFileSync('git', ['-C', root, '-c', 'core.quotepath=off', ...a], { encoding: 'utf8' }).split('\n').filter(Boolean);
let changed = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--since').map(f => f.replaceAll('\\', '/'));
// --no-renames: a renamed file shows as delete + add, so the old name is still seen (a test
// that imported it must run). --relative: paths come out relative to the project root even when
// the git repo sits above it (a monorepo), so they line up with the files walked below.
if (!changed.length) changed = [...new Set([...git('diff', '--no-renames', '--relative', '--name-only', since ?? 'HEAD'), ...git('ls-files', '--others', '--exclude-standard')])];

const map = existsSync(join(root, 'tools/test-map.json')) ? JSON.parse(read('tools/test-map.json')) : {};
const need = new Map(), why = [], also = new Set();   // test file -> null (all of it) or a set of name patterns
const add = (t, names) => { if (!need.has(t)) need.set(t, names && new Set(names)); else if (!names) need.set(t, null); else need.get(t)?.forEach && names.forEach(n => need.get(t).add(n)); };
for (const f of changed) {
  if (/\.md$/.test(f) || /^(docs\/|\.claude\/|\.git|tools\/(affected|test-map)\.)/.test(f)) { why.push(`${f}: no test`); continue; }
  if (/^(android|ios)\//.test(f)) { also.add('Build the app and start it on a phone or emulator: no test here covers native files.'); why.push(`${f}: only on a device`); continue; }
  const narrow = map[f];
  if (narrow && Object.keys(narrow).every(t => tests.includes(t))) {
    for (const [t, names] of Object.entries(narrow)) add(t, names === '*' ? null : names);
    why.push(`${f}: ${Object.keys(narrow).length} test files, narrowed by the map`); continue;
  }
  // An asset is tied to a test only when the test names that asset (its path or its file name).
  // Matching on the parent folder name alone ("assets") pulled in every unrelated asset test.
  const hit = dart.includes(f) || usedBy.has(f) ? reaches(f) : f.startsWith('test/files') || f.startsWith('test/vectors') || f.startsWith('assets/')
    ? tests.filter(t => read(t).includes(f) || read(t).includes(f.split('/').pop())) : [];
  const known = hit.length || dart.includes(f);
  (known ? hit : tests).forEach(t => add(t, null));
  why.push(`${f}: ${known ? hit.length + ' test files' + (hit.length ? '' : ' (NOT TESTED by anything)') : 'unknown kind of file, so everything'}`);
}
const out = { changed: changed.length, tests: [...need].map(([file, n]) => ({ file, names: n && [...n] })), of: tests.length, why, also: [...also] };
const esc = s => s.replace(/["$`\\]/g, '\\$&');
const whole = out.tests.filter(t => !t.names).map(t => t.file), cmds = [];
if (whole.length) cmds.push(`flutter test --no-pub -j 1 ${whole.join(' ')}`);
// On Windows flutter is a .bat file, and "|" in an argument breaks there: one command for each name.
for (const t of out.tests.filter(t => t.names)) for (const n of process.platform === 'win32' ? t.names : [t.names.join('|')])
  cmds.push(`flutter test --no-pub -j 1 ${t.file} --name "${esc(n)}"`);
// --json prints the machine form; otherwise the human form. --run then runs, with either one.
if (flag('--json')) console.log(JSON.stringify(out, null, 1));
else {
  why.forEach(w => console.log(w)); also.forEach(a => console.log('! ' + a));
  console.log(`\n${out.tests.length} of ${tests.length} test files needed:`);
  cmds.forEach(c => console.log('  ' + c));
}
if (flag('--run')) for (const c of cmds) {
  const r = spawnSync(c, { cwd: root, stdio: 'inherit', shell: true });
  if (r.status) process.exit(r.status);
}
