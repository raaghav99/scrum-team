import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { request } from 'node:http';
const root = process.env.ROOT;
const { createGame } = await import(pathToFileURL(join(root, 'src/index.js')));
const { startServer } = await import(pathToFileURL(join(root, 'src/server.js')));

const perft = (g, d) => { const m = g.moves(); if (d === 1) return m.length; let n = 0;
  for (const x of m) { assert.ok(g.move(x), 'listed move refused ' + x); n += perft(g, d - 1); g.undo(); } return n; };
const P = [
  ['start', undefined, [20, 400, 8902]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['endgame', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['promo', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['pos5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]]];
for (const [name, fen, want] of P) test('perft ' + name, { timeout: 120000 }, () => {
  const g = createGame(fen), before = g.fen(); want.forEach((w, i) => assert.equal(perft(g, i + 1), w, 'depth ' + (i + 1)));
  assert.equal(g.fen(), before, 'undo restores'); });

const play = (g, s) => { for (const m of s.split(' ')) assert.equal(g.move(m), true, 'move ' + m); return g; };
test('fen after e2e4', () => assert.equal(play(createGame(), 'e2e4').fen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1'));
test('illegal move changes nothing', () => { const g = createGame(), f = g.fen(); for (const m of ['e2e5', 'e7e5', 'zz', '', 'e2e4q']) assert.equal(g.move(m), false, m); assert.equal(g.fen(), f); assert.equal(g.undo(), false); assert.equal(g.san('e2e5'), null); });
for (const bad of ['', 'x', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1', 'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1'])
  test('invalid fen "' + bad.slice(0, 30) + '"', () => assert.throws(() => createGame(bad)));
const san = (fen, m, w) => assert.equal(createGame(fen).san(m), w);
test('san basics', () => { san(undefined, 'e2e4', 'e4'); san(undefined, 'g1f3', 'Nf3'); san('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1', 'O-O'); san('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1c1', 'O-O-O'); });
test('san file disambiguation', () => san('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', 'b1d2', 'Nbd2'));
test('san rank disambiguation', () => san('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1', 'a1a3', 'R1a3'));
test('san both disambiguation', () => san('1k6/8/8/8/4Q2Q/8/8/1K5Q w - - 0 1', 'h4e1', 'Qh4e1'));
test('san pinned piece needs no disambiguation', () => san('4r1k1/8/8/8/8/8/N3N3/4K3 w - - 0 1', 'a2c3', 'Nc3'));
test('san promotion with check', () => san('7k/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q', 'e8=Q+'));
test('san en passant', () => san('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6', 'exd6'));
test('mate', () => { const g = play(createGame(), 'f2f3 e7e5 g2g4'); assert.equal(g.san('d8h4'), 'Qh4#'); play(g, 'd8h4'); assert.equal(g.status(), 'checkmate'); assert.deepEqual(g.moves(), []); assert.equal(g.move('a2a3'), false); assert.equal(g.undo(), true); assert.equal(g.status(), 'playing'); });
test('stalemate', () => assert.equal(createGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status(), 'stalemate'));
for (const [f, w] of [['4k3/8/8/8/8/8/8/4K3', 'draw-material'], ['4k3/8/8/8/8/8/8/4KB2', 'draw-material'], ['4k3/8/8/8/8/8/8/4KN2', 'draw-material'], ['2b1k3/8/8/8/8/8/8/4KB2', 'draw-material'], ['5b1k/8/8/8/8/8/8/2B1K3', 'draw-material'], ['4k3/8/8/8/8/8/8/3NKN2', 'playing'], ['2b1k3/8/8/8/8/8/8/2B1K3', 'playing'], ['4k3/8/8/8/8/8/4P3/4K3', 'playing']])
  test('material ' + f, () => assert.equal(createGame(f + ' w - - 0 1').status(), w));
test('repetition and undo', () => { const g = play(createGame(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'); assert.equal(g.status(), 'playing'); play(g, 'f6g8'); assert.equal(g.status(), 'draw-repetition'); assert.deepEqual(g.moves(), []); g.undo(); assert.equal(g.status(), 'playing'); play(g, 'f6g8'); assert.equal(g.status(), 'draw-repetition'); });
test('repetition ignores an impossible en passant', () => assert.equal(play(createGame(), 'e2e4 g8f6 g1f3 f6g8 f3g1 g8f6 g1f3 f6g8 f3g1').status(), 'draw-repetition'));
test('repetition respects castling rights', () => { const g = play(createGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'h1g1 h8g8 g1h1 g8h8 h1g1 h8g8 g1h1 g8h8'); assert.equal(g.status(), 'playing'); });
test('fifty', () => { const g = createGame('4k3/8/8/8/8/8/8/R3K3 w - - 99 80'); assert.equal(g.status(), 'playing'); play(g, 'a1a2'); assert.equal(g.status(), 'draw-fifty'); });
test('mate beats fifty', () => assert.equal(play(createGame('7k/8/6K1/8/8/8/8/R7 w - - 99 80'), 'a1a8').status(), 'checkmate'));

let server, port;
const call = (method, path, body) => new Promise((res, rej) => { const r = request({ port, host: '127.0.0.1', method, path }, s => { let d = ''; s.on('data', c => d += c); s.on('end', () => { let j; try { j = JSON.parse(d); } catch {} res({ code: s.statusCode, j, d }); }); }); r.on('error', rej); r.setTimeout(5000, () => r.destroy(new Error('timeout'))); if (body !== undefined) r.write(body); r.end(); });
test('server', async (t) => {
  server = await startServer(0); port = server.address().port;
  t.after(() => { server.closeAllConnections(); server.close(); });
  let id;
  await t.test('create', async () => { const r = await call('POST', '/api/games', '{}'); assert.equal(r.code, 201); assert.equal(r.j.moves.length, 20); assert.equal(r.j.turn, 'w'); assert.equal(r.j.status, 'playing'); assert.deepEqual(r.j.history, []); id = r.j.id; });
  await t.test('move and history', async () => { const r = await call('POST', `/api/games/${id}/move`, '{"move":"e2e4"}'); assert.equal(r.code, 200); assert.deepEqual(r.j.history, ['e4']); assert.equal(r.j.turn, 'b'); });
  for (const [n, m, p, b, c] of [['illegal', 'POST', 'move', '{"move":"e2e4"}', 422], ['no move', 'POST', 'move', '{}', 422], ['null body', 'POST', 'move', 'null', 422], ['number move', 'POST', 'move', '{"move":5}', 422], ['bad json', 'POST', 'move', '{', 400]])
    await t.test(n, async () => assert.equal((await call(m, `/api/games/${id}/${p}`, b)).code, c));
  await t.test('undo', async () => { assert.equal((await call('POST', `/api/games/${id}/undo`)).code, 200); assert.equal((await call('POST', `/api/games/${id}/undo`)).code, 409); });
  await t.test('unknown ids', async () => { for (const i of ['nope', '__proto__', 'constructor', 'toString']) assert.equal((await call('GET', '/api/games/' + i)).code, 404, i); });
  await t.test('bad fen', async () => { assert.equal((await call('POST', '/api/games', '{"fen":"junk"}')).code, 400); assert.equal((await call('POST', '/api/games', '{"fen":5}')).code, 400); assert.equal((await call('POST', '/api/games', 'null')).code < 500, true); });
  await t.test('too big', async () => assert.equal((await call('POST', '/api/games', JSON.stringify({ fen: 'a'.repeat(20000) }))).code, 413));
  await t.test('static + traversal', async () => { assert.equal((await call('GET', '/')).code, 200); for (const p of ['/app.js', '/style.css']) assert.equal((await call('GET', p)).code, 200, p);
    for (const p of ['/../src/server.js', '/..%2fsrc%2fserver.js', '/%2e%2e/src/server.js', '/..%5csrc%5cserver.js', '/SPEC.md']) { const r = await call('GET', p); assert.ok(r.code >= 400 && r.code < 500, p + ' ' + r.code); } });
  await t.test('survives garbage', async () => { for (const p of ['/%', '/%E0%A4%A', '/%00', '//x', '/api', '/api/games/']) await call('GET', p); assert.equal((await call('GET', `/api/games/${id}`)).code, 200); });
});
