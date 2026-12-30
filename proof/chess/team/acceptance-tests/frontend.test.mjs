import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = new URL('../public/', import.meta.url);
const read = f => readFileSync(new URL(f, dir), 'utf8');
const all = () => ['index.html', 'app.js', 'style.css'].map(read).join('\n');

test('F1 the three files exist and are linked', () => {
  const h = read('index.html');
  assert.match(h, /src\s*=\s*["']\.?\/?app\.js["']/);
  assert.match(h, /href\s*=\s*["']\.?\/?style\.css["']/);
  assert.ok(read('app.js').length > 0 && read('style.css').length > 0);
});

test('F2 app.js parses', () => {
  execFileSync(process.execPath, ['--check', fileURLToPath(new URL('app.js', dir))], { stdio: 'pipe' });
});

test('F3 no libraries and no outside requests', () => {
  const t = all().replace(/https?:\/\/www\.w3\.org\/[^"')\s]*/g, '');
  assert.doesNotMatch(t, /https?:\/\/|wss?:\/\//i);
  assert.doesNotMatch(t, /(src|href)\s*=\s*["']\/\/|url\(\s*["']?\/\/|@import\s+["']\/\//i);
});

test('F4 #status, #moves, #new, #undo', () => {
  const h = read('index.html');
  for (const id of ['status', 'moves', 'new', 'undo']) assert.match(h, new RegExp(`\\bid\\s*=\\s*["']?${id}\\b`), id);
});

test('F5 squares, pieces and target class are produced', () => {
  const t = all();
  assert.match(t, /data-square|dataset\.square/);
  assert.match(t, /data-piece|dataset\.piece/);
  assert.match(t, /["'`.\s]target\b/);
});

test('F6 promotion chooser with q, r, b, n', () => {
  const t = read('index.html') + read('app.js');
  assert.match(t, /data-promo|dataset\.promo/);
  const literal = ['q', 'r', 'b', 'n'].every(p => new RegExp(`data-promo\\s*=\\s*["']${p}["']`).test(t));
  const generated = /['"`]qrbn['"`]|\[\s*['"]q['"]\s*,\s*['"]r['"]\s*,\s*['"]b['"]\s*,\s*['"]n['"]/.test(t);
  assert.ok(literal || generated, 'no buttons for q, r, b, n found');
});

test('F7 plays through the backend only', () => {
  const js = read('app.js');
  assert.match(js, /fetch\s*\(|XMLHttpRequest/);
  assert.match(js, /api\/games/);
  assert.match(js, /\/move/);
  assert.match(js, /\/undo/);
  assert.match(js, /\.error\b|\berror\b/, 'server errors are not handled');
  assert.doesNotMatch(js, /from\s+['"][^'"]*src\/|import\s*\(\s*['"][^'"]*src\//, 'engine imported into the browser');
});

test('F8 usable at 360 px: viewport set, no fixed width over 360 px', () => {
  assert.match(read('index.html'), /<meta[^>]+name=["']viewport["'][^>]+width=device-width/i);
  const css = read('style.css').replace(/@media[^{]*\{/g, '{');
  for (const m of css.matchAll(/(?<![\w-])(?:min-)?width\s*:\s*(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) <= 360, m[0]);
});
