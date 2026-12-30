import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server.js';

let server;
let base;
test.before(async () => {
  server = await startServer(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => {
  server.closeAllConnections();
  server.close();
});

async function api(method, path, body) {
  const response = await fetch(base + path, { method, body: typeof body === 'object' ? JSON.stringify(body) : body });
  return { status: response.status, data: await response.json() };
}

// fetch cleans up paths; this sends them exactly as written.
function raw(path, { method = 'GET', body, headers } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ port: server.address().port, host: '127.0.0.1', path, method, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, text, type: res.headers['content-type'] }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

test('create, read, move, undo', async () => {
  const created = await api('POST', '/api/games', {});
  assert.equal(created.status, 201);
  const { id } = created.data;
  assert.deepEqual(Object.keys(created.data).sort(), ['fen', 'history', 'id', 'moves', 'status', 'turn']);
  assert.equal(created.data.turn, 'w');
  assert.equal(created.data.moves.length, 20);
  assert.deepEqual(created.data.history, []);

  const moved = await api('POST', `/api/games/${id}/move`, { move: 'e2e4' });
  assert.equal(moved.status, 200);
  assert.equal(moved.data.turn, 'b');
  assert.deepEqual(moved.data.history, ['e4']);
  assert.deepEqual((await api('GET', `/api/games/${id}`)).data, moved.data);

  const undone = await api('POST', `/api/games/${id}/undo`);
  assert.equal(undone.status, 200);
  assert.deepEqual(undone.data, created.data);
  assert.equal((await api('POST', `/api/games/${id}/undo`)).status, 409);
});

test('games are separate and can start from a FEN', async () => {
  const fen = '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1';
  const a = await api('POST', '/api/games', { fen });
  const b = await api('POST', '/api/games', {});
  assert.notEqual(a.data.id, b.data.id);
  assert.equal(a.data.fen, fen);
  assert.equal(a.data.status, 'stalemate');
  assert.deepEqual(a.data.moves, []);
});

test('errors', async () => {
  const { id, fen } = (await api('POST', '/api/games', {})).data;
  const cases = [
    ['POST', '/api/games', '{', 400],
    ['POST', '/api/games', { fen: 'bad' }, 400],
    ['POST', '/api/games', { fen: '' }, 400],
    ['POST', '/api/games', { fen: 5 }, 400],
    ['POST', '/api/games', 'null', 400],
    ['POST', '/api/games', '[1]', 400],
    ['POST', `/api/games/${id}/move`, { move: 'e2e5' }, 422],
    ['POST', `/api/games/${id}/move`, {}, 422],
    ['POST', `/api/games/${id}/move`, { move: 12 }, 422],
    ['POST', `/api/games/${id}/move`, '', 422],
    ['POST', `/api/games/${id}/move`, 'e2e4', 400],
    ['GET', '/api/games/nope', undefined, 404],
    ['GET', '/api/games/__proto__', undefined, 404],
    ['POST', '/api/games/nope/move', { move: 'e2e4' }, 404],
    ['POST', '/api/games/nope/undo', undefined, 404],
    ['GET', '/api/games', undefined, 404],
    ['GET', `/api/games/${id}/move`, undefined, 404],
    ['DELETE', `/api/games/${id}`, undefined, 404],
    ['GET', '/api/other', undefined, 404],
  ];
  for (const [method, path, body, status] of cases) {
    const result = await api(method, path, body);
    assert.equal(result.status, status, `${method} ${path} ${JSON.stringify(body)}`);
    assert.equal(typeof result.data.error, 'string');
  }
  assert.equal((await api('GET', `/api/games/${id}`)).data.fen, fen);
});

test('body limit', async () => {
  const exact = `{"x":"${'a'.repeat(10 * 1024 - 8)}"}`;
  assert.equal(Buffer.byteLength(exact), 10240);
  assert.equal((await api('POST', '/api/games', exact)).status, 201);
  assert.equal((await api('POST', '/api/games', `${exact} `)).status, 413);
  assert.equal((await api('POST', '/api/games', 'a'.repeat(5_000_000))).status, 413);
  // without Content-Length (chunked)
  const chunked = await raw('/api/games', { method: 'POST', body: 'a'.repeat(20000), headers: { 'Transfer-Encoding': 'chunked' } });
  assert.equal(chunked.status, 413);
  assert.equal((await api('POST', '/api/games', {})).status, 201);
});

test('static files', async () => {
  for (const [path, type] of [['/', 'text/html'], ['/index.html', 'text/html'], ['/app.js?v=1', 'text/javascript'], ['/style.css', 'text/css']]) {
    const result = await raw(path);
    assert.equal(result.status, 200, path);
    assert.ok(result.type.startsWith(type), path);
  }
});

test('nothing outside public/ is served, and bad requests do not stop the server', async () => {
  const paths = [
    '/../src/server.js', '/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/..%5cpackage.json',
    '/..\\package.json', '/%2e%2e%2f%2e%2e%2fSPEC.md', '//etc/passwd', '/C:/Windows/win.ini', '/c%3a%5cwindows%5cwin.ini',
    '/%00', '/%', '/%zz', '/index.html::$DATA', '/nope', '/public/index.html', '/.', '/..', '*', 'http://x/../package.json',
  ];
  for (const path of paths) {
    const result = await raw(path);
    assert.equal(result.status, 404, path);
    assert.ok(!result.text.includes('"type": "module"'), path);
  }
  assert.equal((await raw('/index.html', { method: 'POST' })).status, 404);
  assert.equal((await raw('/')).status, 200);
});

test('node src/server.js listens on PORT', async () => {
  const script = fileURLToPath(new URL('../src/server.js', import.meta.url));
  const child = spawn(process.execPath, [script], { env: { ...process.env, PORT: '0' } });
  try {
    const line = await new Promise((resolve, reject) => {
      child.stdout.once('data', (d) => resolve(String(d)));
      child.once('exit', () => reject(new Error('server exited')));
    });
    const port = /localhost:(\d+)/.exec(line)[1];
    assert.equal((await fetch(`http://127.0.0.1:${port}/`)).status, 200);
  } finally {
    child.kill();
  }
});
