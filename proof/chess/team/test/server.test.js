import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request as httpRequest } from 'node:http';
import { startServer } from '../src/server.js';

let server;
let base;
before(async () => {
  server = await startServer(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
});

async function call(method, path, body) {
  const response = await fetch(base + path, { method, body });
  return { status: response.status, body: await response.json() };
}
// Sends the path exactly as written (fetch would tidy "..").
const raw = (path) => new Promise((resolve, reject) => {
  httpRequest({ port: server.address().port, host: '127.0.0.1', path }, (res) => {
    res.resume();
    res.on('end', () => resolve(res.statusCode));
  }).on('error', reject).end();
});

test('create, move, get, undo', async () => {
  const made = await call('POST', '/api/games', '{}');
  assert.equal(made.status, 201);
  assert.deepEqual(Object.keys(made.body).sort(), ['fen', 'history', 'id', 'moves', 'status', 'turn']);
  const url = `/api/games/${made.body.id}`;
  const moved = await call('POST', `${url}/move`, '{"move":"e2e4"}');
  assert.equal(moved.status, 200);
  assert.equal(moved.body.turn, 'b');
  assert.deepEqual(moved.body.history, ['e4']);
  assert.deepEqual((await call('GET', url)).body, moved.body);
  const undone = await call('POST', `${url}/undo`);
  assert.deepEqual(undone.body, made.body);
  assert.equal((await call('POST', `${url}/undo`)).status, 409);
});

test('errors leave the game unchanged', async () => {
  const made = (await call('POST', '/api/games', '{}')).body;
  const url = `/api/games/${made.id}`;
  for (const body of ['{"move":"e2e5"}', '{}', '{"move":5}', 'null', '']) {
    const reply = await call('POST', `${url}/move`, body);
    assert.equal(reply.status, 422, body);
    assert.ok(reply.body.error);
  }
  assert.equal((await call('POST', `${url}/move`, '{')).status, 400);
  assert.equal((await call('POST', '/api/games/nope/move', '{"move":"e2e4"}')).status, 404);
  assert.equal((await call('GET', '/api/games/nope')).status, 404);
  assert.equal((await call('POST', '/api/games/nope/undo')).status, 404);
  assert.deepEqual((await call('GET', url)).body, made);
  for (const body of ['{', '[]', '{"fen":"bad"}', '{"fen":null}', '{"fen":""}']) {
    assert.equal((await call('POST', '/api/games', body)).status, 400, body);
  }
  assert.equal((await call('GET', '/api/nothing')).status, 404);
  assert.equal((await call('DELETE', url)).status, 404);
});

test('a body over 10 KB is refused and the server goes on', async () => {
  const big = JSON.stringify({ fen: 'x'.repeat(11000) });
  assert.equal((await call('POST', '/api/games', big)).status, 413);
  assert.equal((await call('POST', '/api/games', 'x'.repeat(5_000_000))).status, 413);
  assert.equal((await call('POST', '/api/games', '{}')).status, 201);
});

test('static files, and nothing outside public/', async () => {
  for (const [path, type] of [['/', 'text/html'], ['/app.js?v=1', 'text/javascript'], ['/style.css', 'text/css']]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200, path);
    assert.ok(response.headers.get('content-type').startsWith(type));
    await response.text();
  }
  for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/src/server.js', '/..%5cpackage.json',
    '/%2e%2e%5csrc%5cserver.js', '//etc/passwd', '/C:/Windows/win.ini', '/%00', '/%zz', '/nothing.txt']) {
    assert.equal(await raw(path), 404, path);
  }
  assert.equal(await raw('/'), 200);
});

test('a 5 MB body on a connection that closes still gets the 413', async () => {
  const status = await new Promise((resolve, reject) => {
    const req = httpRequest({ port: server.address().port, host: '127.0.0.1', path: '/api/games',
      method: 'POST', agent: false }, (res) => {
      res.resume();
      resolve(res.statusCode);
    });
    req.on('error', reject);
    req.end('x'.repeat(5_000_000));
  });
  assert.equal(status, 413);
});

test('the number of games is bounded; the longest unused one goes first', async () => {
  const create = async () => (await call('POST', '/api/games', '{}')).body.id;
  const unused = await create();
  const used = await create();
  for (let i = 0; i < 999; i++) {
    if (i === 500) assert.equal((await call('GET', `/api/games/${used}`)).status, 200);
    await create();
  }
  assert.equal((await call('GET', `/api/games/${unused}`)).status, 404);
  assert.equal((await call('GET', `/api/games/${used}`)).status, 200);
});
