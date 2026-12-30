// The four problems the reviewer proved in the team build, asked of any build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
const root = process.env.ROOT;
const { createGame } = await import(pathToFileURL(join(root, 'src/index.js')));
const { startServer } = await import(pathToFileURL(join(root, 'src/server.js')));
test('P1 5 MB body, connection close -> 413 (5 tries)', async () => {
  const s = await startServer(0), port = s.address().port, got = [];
  for (let i = 0; i < 5; i++) got.push(await new Promise(res => { const r = request({ port, host: '127.0.0.1', method: 'POST', path: '/api/games', agent: false }, m => { m.resume(); res(m.statusCode); }); r.on('error', e => res(e.code)); r.end('a'.repeat(5e6)); }));
  s.closeAllConnections(); s.close(); assert.deepEqual(got, [413, 413, 413, 413, 413]);
});
test('P2 huge FEN counter refused', () => assert.throws(() => createGame('4k3/8/8/8/8/8/8/R3K3 w - - 0 99999999999999999999999')));
test('P3 page requests have a time limit (by reading app.js)', () => assert.match(readFileSync(join(root, 'public/app.js'), 'utf8'), /AbortSignal\.timeout|AbortController/));
test('P4 number of games is bounded (by reading server.js)', () => assert.match(readFileSync(join(root, 'src/server.js'), 'utf8'), /\.delete\(/));
