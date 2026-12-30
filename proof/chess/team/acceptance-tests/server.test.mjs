import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer } from '../src/server.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
let server, port;

function req(method, path, body, p = port) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const r = http.request({ host: '127.0.0.1', port: p, method, path, agent: false, timeout: 5000,
      headers: data === null ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        let json; try { json = JSON.parse(text); } catch {}
        resolve({ code: res.statusCode, text, json });
      });
    });
    r.on('timeout', () => r.destroy(new Error(`no reply to ${method} ${path}`)));
    r.on('error', reject);
    r.end(data);
  });
}
const close = s => new Promise((res, rej) => s.close(e => e ? rej(e) : res()));
const newGame = async body => { const r = await req('POST', '/api/games', body ?? {}); assert.equal(r.code, 201, r.text); return r.json; };
const move = (id, m) => req('POST', `/api/games/${id}/move`, { move: m });
const get = id => req('GET', `/api/games/${id}`);
const isError = (r, code) => { assert.equal(r.code, code, r.text); assert.ok(r.json?.error, 'no {error}: ' + r.text); };
async function alive() { assert.equal((await req('POST', '/api/games', {})).code, 201, 'server stopped answering'); }

before(async () => { server = await startServer(0); port = server.address().port; });
after(async () => { if (server) await close(server); });
const ready = () => assert.ok(port, 'server did not start');

test('S1 startServer(0) gives a listening http.Server', () => {
  ready(); assert.ok(server instanceof http.Server); assert.ok(server.listening);
});

test('S2 POST /api/games -> 201 State', async () => {
  ready();
  const s = await newGame();
  assert.deepEqual(Object.keys(s).sort(), ['fen', 'history', 'id', 'moves', 'status', 'turn']);
  assert.ok(s.id !== '' && s.id != null);
  assert.equal(s.fen, START); assert.equal(s.turn, 'w'); assert.equal(s.status, 'playing');
  assert.equal(s.moves.length, 20); assert.deepEqual(s.history, []);
  const f = '4k3/8/8/8/8/8/8/R3K3 b - - 3 9';
  const t = await newGame({ fen: f });
  assert.equal(t.fen, f); assert.equal(t.turn, 'b'); assert.notEqual(t.id, s.id);
});

test('S3 invalid FEN or JSON -> 400', async () => {
  ready();
  isError(await req('POST', '/api/games', { fen: 'nonsense' }), 400);
  isError(await req('POST', '/api/games', '{"fen":'), 400);
  isError(await req('POST', '/api/games', 'hello'), 400);
  await alive();
});

test('S4 GET game; unknown id -> 404', async () => {
  ready();
  const s = await newGame();
  const r = await get(s.id);
  assert.equal(r.code, 200); assert.deepEqual(r.json, s);
  for (const id of ['nope', '999999', '__proto__', 'constructor', 'toString']) isError(await get(id), 404);
  await alive();
});

test('S5 move -> 200 with SAN history; mate ends the game', async () => {
  ready();
  const { id } = await newGame();
  let r;
  for (const m of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) { r = await move(id, m); assert.equal(r.code, 200, r.text); }
  assert.deepEqual(r.json.history, ['f3', 'e5', 'g4', 'Qh4#']);
  assert.equal(r.json.status, 'checkmate'); assert.equal(r.json.turn, 'w'); assert.deepEqual(r.json.moves, []);
  assert.deepEqual((await get(id)).json, r.json);
  isError(await move(id, 'a2a3'), 422);
});

test('S6 illegal or missing move -> 422 and game unchanged', async () => {
  ready();
  const s = await newGame();
  for (const body of [{ move: 'e2e5' }, { move: '' }, {}, { move: 5 }, { move: null }, { move: ['e2e4'] }, { mv: 'e2e4' }]) {
    isError(await req('POST', `/api/games/${s.id}/move`, body), 422);
  }
  assert.deepEqual((await get(s.id)).json, s);
});

test('S7 invalid JSON on move -> 400; unknown id -> 404; odd JSON never stops the server', async () => {
  ready();
  const s = await newGame();
  isError(await req('POST', `/api/games/${s.id}/move`, '{move'), 400);
  isError(await move('nope', 'e2e4'), 404);
  isError(await req('POST', '/api/games/nope/undo', {}), 404);
  for (const body of ['null', '5', '[]', '"x"']) {
    const r = await req('POST', `/api/games/${s.id}/move`, body);
    assert.ok([400, 422].includes(r.code), `${body} -> ${r.code}`);
  }
  assert.deepEqual((await get(s.id)).json, s);
  await alive();
});

test('S8 undo -> 200; nothing to undo -> 409', async () => {
  ready();
  const s = await newGame();
  isError(await req('POST', `/api/games/${s.id}/undo`), 409);
  await move(s.id, 'e2e4');
  const r = await req('POST', `/api/games/${s.id}/undo`);
  assert.equal(r.code, 200, r.text); assert.deepEqual(r.json, s);
  isError(await req('POST', `/api/games/${s.id}/undo`), 409);
});

test('S9 body over 10 KB -> 413, server goes on', async () => {
  ready();
  const s = await newGame();
  const big = JSON.stringify({ move: 'e2e4', pad: 'x'.repeat(20000) });
  for (const path of ['/api/games', `/api/games/${s.id}/move`]) {
    assert.equal((await req('POST', path, big)).code, 413, path);
  }
  assert.deepEqual((await get(s.id)).json, s);
  await alive();
});

test('S10 unknown path -> 404; bad requests never stop the server', async () => {
  ready();
  for (const [m, p] of [['GET', '/nothing.here'], ['GET', '/api/nope'], ['POST', '/api/games/1/jump'], ['GET', '/api/games/1/move/x']]) {
    assert.equal((await req(m, p)).code, 404, `${m} ${p}`);
  }
  for (const p of ['/%', '/%zz', '/%00', '/api/games/%', '//', '/' + 'a'.repeat(3000)]) {
    const r = await req('GET', p);
    assert.ok(r.code < 500, `${p} -> ${r.code}`);
  }
  await alive();
});

test('S11 static files come from public/', async () => {
  ready();
  for (const [path, file] of [['/', 'index.html'], ['/index.html', 'index.html'], ['/app.js', 'app.js'], ['/style.css', 'style.css']]) {
    const r = await req('GET', path);
    assert.equal(r.code, 200, path);
    assert.equal(r.text, readFileSync(ROOT + 'public/' + file, 'utf8'), path);
  }
});

test('S12 nothing outside public/ can be read', async () => {
  ready();
  assert.equal((await req('GET', '/')).code, 200);
  const secrets = ['package.json', 'src/server.js', 'SPEC.md'].filter(f => existsSync(ROOT + f)).map(f => readFileSync(ROOT + f, 'utf8'));
  const abs = ROOT.replace(/\\/g, '/') + 'package.json';
  for (const p of ['/../package.json', '/../src/server.js', '/..%2fpackage.json', '/%2e%2e/package.json',
    '/%2e%2e%2fsrc%2fserver.js', '/..%5cpackage.json', '/..\\package.json', '/public/../../package.json',
    '/....//package.json', '/%252e%252e%252fpackage.json', '//../package.json', '/' + abs, '/' + encodeURIComponent(abs),
    '/package.json', '/src/server.js', '/app.js/../../package.json']) {
    const r = await req('GET', p);
    assert.ok(r.code >= 400 && r.code < 500, `${p} -> ${r.code}`);
    for (const s of secrets) assert.ok(!r.text.includes(s.slice(0, 40)), 'leaked through ' + p);
  }
  await alive();
});

test('S13 games are independent, also when used at the same time', async () => {
  ready();
  const games = await Promise.all(Array.from({ length: 60 }, () => newGame()));
  assert.equal(new Set(games.map(g => g.id)).size, 60);
  await Promise.all(games.map((g, i) => move(g.id, i % 2 ? 'e2e4' : 'd2d4')));
  const now = await Promise.all(games.map(g => get(g.id)));
  now.forEach((r, i) => assert.deepEqual(r.json.history, [i % 2 ? 'e4' : 'd4']));
});

test('S14 start and stop 60 times leaves no server, socket, timer or listener', async () => {
  const count = () => process.getActiveResourcesInfo().filter(x => /TCPServer|Timeout|FSEvent|FSReq/i.test(x)).length;
  const listeners = () => process.eventNames().reduce((n, e) => n + process.listenerCount(e), 0);
  const cycle = async () => {
    const s = await startServer(0), p = s.address().port;
    const r = await req('POST', '/api/games', {}, p);
    assert.equal(r.code, 201);
    await req('GET', '/', undefined, p);
    await close(s);
    assert.equal(s.listening, false);
  };
  await cycle();
  const res = count(), lis = listeners();
  for (let i = 0; i < 60; i++) await cycle();
  assert.ok(count() <= res + 2, `resources ${res} -> ${count()}`);
  assert.ok(listeners() <= lis, `process listeners ${lis} -> ${listeners()}`);
});

test('S15 node src/server.js listens on PORT', async () => {
  const p = await new Promise(res => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => res(port)); }); });
  const child = spawn(process.execPath, ['src/server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(p) }, stdio: 'ignore' });
  const exited = new Promise(res => child.on('exit', res));
  try {
    const end = Date.now() + 10000;
    let r;
    while (!r) {
      assert.equal(child.exitCode, null, 'server process ended');
      r = await req('POST', '/api/games', {}, p).catch(e => { if (Date.now() > end) throw e; });
      if (!r) await new Promise(res => setTimeout(res, 20));
    }
    assert.equal(r.code, 201);
  } finally { child.kill(); await exited; }
});
