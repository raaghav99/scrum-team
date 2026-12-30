import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/index.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const play = (g, list) => { for (const m of list.split(' ')) assert.equal(g.move(m), true, `move ${m} in ${g.fen()}`); return g; };
const sorted = a => [...a].sort();

test('E1 default start position, 20 moves, status playing', () => {
  const g = createGame();
  assert.equal(g.fen(), START);
  assert.equal(g.moves().length, 20);
  assert.ok(g.moves().includes('e2e4') && g.moves().includes('g1f3'));
  assert.equal(g.status(), 'playing');
  assert.equal(g.undo(), false);
});

test('E2 invalid FEN throws Error', () => {
  createGame(START); // a valid one must work, else the throws below mean nothing
  for (const bad of ['abc', 'not a fen at all x y',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1',
    'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    'rnbqkbnr/pppppppp/7/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNX w KQkq - 0 1',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1']) {
    assert.throws(() => createGame(bad), Error, bad);
  }
});

test('E3 en passant field after every double push, counters', () => {
  const g = createGame();
  g.move('e2e4');
  assert.equal(g.fen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  g.move('c7c5');
  assert.equal(g.fen(), 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2');
  g.move('g1f3');
  assert.equal(g.fen(), 'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
});

test('E4 illegal or malformed moves return false and change nothing', () => {
  const g = createGame();
  for (const m of ['e2e5', 'e7e5', 'e1g1', 'e2e4q', '', 'zz', 'e4', 'a1a1', 'i2i4']) {
    assert.equal(g.move(m), false, m);
    assert.equal(g.san(m), null, m);
    assert.equal(g.fen(), START, m);
  }
  assert.equal(g.undo(), false);
});

// Published perft counts: they cover castling, en passant, promotion, pins and checks.
function perft(g, d) {
  const ms = g.moves();
  if (d === 1) return ms.length;
  let n = 0;
  for (const m of ms) { assert.equal(g.move(m), true, m); n += perft(g, d - 1); assert.equal(g.undo(), true); }
  return n;
}
for (const [name, fen, counts] of [
  ['start', START, [20, 400, 8902]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['ep-pins', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['position5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
]) {
  test(`E5 perft ${name}`, () => {
    const g = createGame(fen);
    counts.forEach((c, i) => assert.equal(perft(g, i + 1), c, `depth ${i + 1}`));
    assert.equal(g.fen(), fen, 'state after perft');
  });
}

test('E6 castling moves the rook, not through or out of check, rights lost', () => {
  const f = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  let g = createGame(f);
  play(g, 'e1g1'); assert.equal(g.fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
  play(g, 'e8c8'); assert.equal(g.fen(), '2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2');
  g = createGame('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1'); // f1 attacked
  assert.ok(!g.moves().includes('e1g1')); assert.ok(g.moves().includes('e1c1'));
  g = createGame('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1'); // in check
  assert.ok(!g.moves().includes('e1g1') && !g.moves().includes('e1c1'));
  g = createGame(f); play(g, 'a1a8'); // rook takes rook
  assert.equal(g.fen(), 'R3k2r/8/8/8/8/8/8/4K2R b Kk - 0 1');
});

test('E7 en passant capture, only immediately, never exposing the king', () => {
  const g = play(createGame(), 'e2e4 a7a6 e4e5 d7d5');
  assert.equal(g.san('e5d6'), 'exd6');
  play(g, 'e5d6');
  assert.equal(g.fen(), 'rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3');
  const late = play(createGame(), 'e2e4 a7a6 e4e5 d7d5 b1c3 a6a5');
  assert.equal(late.move('e5d6'), false);
  const pin = createGame('8/8/8/8/k2pP2R/8/8/4K3 b - e3 0 1');
  assert.ok(pin.moves().includes('d4d3'));
  assert.equal(pin.move('d4e3'), false);
});

test('E8 all four promotions, a promotion letter is required', () => {
  const f = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';
  for (const [p, P] of [['q', 'Q'], ['r', 'R'], ['b', 'B'], ['n', 'N']]) {
    const g = createGame(f);
    assert.equal(g.move('a7a8'), false);
    assert.equal(g.move('a7a8' + p), true);
    assert.equal(g.fen(), `${P}3k3/8/8/8/8/8/8/4K3 b - - 0 1`);
  }
});

test('E9 SAN: pawn, capture, castling, promotion, check, mate', () => {
  let g = createGame();
  assert.equal(g.san('e2e4'), 'e4');
  assert.equal(g.san('g1f3'), 'Nf3');
  assert.equal(g.fen(), START, 'san must not play');
  play(g, 'e2e4 d7d5'); assert.equal(g.san('e4d5'), 'exd5');
  g = createGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.equal(g.san('e1g1'), 'O-O'); assert.equal(g.san('e1c1'), 'O-O-O');
  assert.equal(g.san('a1a8'), 'Rxa8+');
  g = createGame('k7/4P3/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(g.san('e7e8q'), 'e8=Q+'); assert.equal(g.san('e7e8n'), 'e8=N');
  g = play(createGame(), 'f2f3 e7e5 g2g4');
  assert.equal(g.san('d8h4'), 'Qh4#');
});

test('E10 SAN disambiguation by file, rank, both; pinned piece does not count', () => {
  const n = createGame('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1');
  assert.equal(n.san('b1d2'), 'Nbd2'); assert.equal(n.san('f3d2'), 'Nfd2');
  const r = createGame('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1');
  assert.equal(r.san('a1a3'), 'R1a3'); assert.equal(r.san('a5a3'), 'R5a3');
  const q = createGame('8/8/k7/8/4Q2Q/8/K7/7Q w - - 0 1');
  assert.equal(q.san('h4e1'), 'Qh4e1'); assert.equal(q.san('e4e1'), 'Qee1'); assert.equal(q.san('h1e1'), 'Q1e1');
  const p = createGame('4r1k1/8/8/8/8/8/4N3/1N2K3 w - - 0 1');
  assert.equal(p.san('b1c3'), 'Nc3'); assert.equal(p.san('e2c3'), null);
});

function over(g, status) {
  assert.equal(g.status(), status, g.fen());
  assert.deepEqual(g.moves(), []);
}

test('E11 checkmate and stalemate; no move accepted afterwards', () => {
  const g = play(createGame(), 'f2f3 e7e5 g2g4 d8h4');
  over(g, 'checkmate');
  assert.equal(g.move('a2a3'), false);
  assert.equal(g.undo(), true);
  assert.equal(g.status(), 'playing');
  assert.ok(g.moves().includes('d8h4'));
  over(createGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'stalemate');
});

test('E12 draw-material', () => {
  for (const f of ['4k3/8/8/8/8/8/8/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/2B1K3 w - - 0 1',
    '4k3/8/8/8/8/8/8/1N2K3 w - - 0 1', '1n2k3/8/8/8/8/8/8/4K3 w - - 0 1',
    '5b1k/8/8/8/8/8/8/2B1K3 w - - 0 1', '7k/8/8/8/8/4B3/8/2B1K3 w - - 0 1']) over(createGame(f), 'draw-material');
  for (const f of ['2b4k/8/8/8/8/8/8/2B1K3 w - - 0 1', '4k3/8/8/8/8/8/8/1NN1K3 w - - 0 1',
    '4k3/8/8/8/8/8/8/1NB1K3 w - - 0 1', '1n2k3/8/8/8/8/8/8/1N2K3 w - - 0 1',
    '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', '4k3/8/8/8/8/8/8/R3K3 w - - 0 1']) {
    assert.equal(createGame(f).status(), 'playing', f);
  }
});

test('E13 draw-fifty at 100 half-moves; pawn move and capture reset', () => {
  const g = createGame('4k3/8/8/8/8/8/4P3/R3K3 w - - 99 80');
  assert.equal(g.status(), 'playing');
  play(g, 'a1a2'); over(g, 'draw-fifty');
  g.undo(); assert.equal(g.status(), 'playing');
  play(g, 'e2e3'); assert.equal(g.status(), 'playing');
  assert.equal(g.fen().split(' ')[4], '0');
  const c = createGame('r3k3/8/8/8/8/8/8/R3K3 w - - 99 80');
  play(c, 'a1a8'); assert.equal(c.status(), 'playing');
});

test('E14 order of status: mate, stalemate, material before fifty / material', () => {
  const g = createGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 99 80');
  play(g, 'a1a8'); over(g, 'checkmate');
  over(createGame('7k/5Q2/6K1/8/8/8/8/8 b - - 100 90'), 'stalemate');
  over(createGame('k7/8/1K6/8/5B2/8/8/8 b - - 0 1'), 'stalemate');
  over(createGame('4k3/8/8/8/8/8/8/4K3 w - - 100 90'), 'draw-material');
});

const SHUFFLE = 'g1f3 g8f6 f3g1 f6g8';
function drawsAt(g, moves, ply) {
  const list = moves.split(' ');
  for (let i = 0; i < ply; i++) {
    assert.equal(g.status(), 'playing', `before half-move ${i + 1}`);
    play(g, list[i % list.length]);
  }
  over(g, 'draw-repetition');
}

test('E15 draw-repetition on the third occurrence; undo removes it', () => {
  const g = createGame();
  drawsAt(g, SHUFFLE, 8);
  g.undo(); assert.equal(g.status(), 'playing');
  play(g, 'f6g8'); assert.equal(g.status(), 'draw-repetition');
});

test('E16 repetition ignores an en passant square with no legal capture', () => {
  const a = play(createGame(), 'e2e4');
  drawsAt(a, 'g8f6 g1f3 f6g8 f3g1', 8);
  const pinned = play(createGame('8/8/8/8/k2p3R/8/4P3/4K3 w - - 0 1'), 'e2e4');
  drawsAt(pinned, 'a4a5 e1d1 a5a4 d1e1', 8);
});

test('E17 repetition: a legal en passant capture makes the position different', () => {
  const g = play(createGame('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1'), 'e2e4');
  drawsAt(g, 'e8d8 e1d1 d8e8 d1e1', 9);
});

test('E18 repetition: different castling rights make the position different', () => {
  drawsAt(createGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'h1g1 h8g8 g1h1 g8h8', 10);
});

test('E19 random games keep the rules of the interface', () => {
  const seed = Number(process.env.SEED) || (Date.now() % 1000000) + 1;
  console.log('E19 seed', seed);
  let s = seed >>> 0;
  const rnd = n => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; };
  const sq = () => 'abcdefgh'[rnd(8)] + (1 + rnd(8));
  let plies = 0;
  for (let game = 0; game < 12; game++) {
    const g = createGame(), fens = [g.fen()];
    while (fens.length <= 120) {
      const fen = g.fen(), ms = g.moves(), where = `seed ${seed} ${fen}`;
      if (g.status() !== 'playing') { assert.deepEqual(ms, [], where); break; }
      assert.ok(ms.length > 0, where);
      assert.equal(new Set(ms).size, ms.length, where);
      const sans = ms.map(m => g.san(m));
      sans.forEach(x => assert.match(x, /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/, where));
      assert.equal(new Set(sans).size, ms.length, 'SAN not unique, ' + where);
      const bad = sq() + sq();
      if (!ms.includes(bad)) { assert.equal(g.move(bad), false, `${bad} ${where}`); assert.equal(g.san(bad), null, where); }
      assert.equal(g.fen(), fen, where);
      assert.deepEqual(sorted(createGame(fen).moves()), sorted(ms), 'FEN round trip, ' + where);
      assert.equal(g.move(ms[rnd(ms.length)]), true, where);
      fens.push(g.fen()); plies++;
    }
    for (let i = fens.length - 2; i >= 0; i--) { assert.equal(g.undo(), true); assert.equal(g.fen(), fens[i], `undo, seed ${seed}`); }
    assert.equal(g.undo(), false);
  }
  assert.ok(plies > 100);
});

test('E20 two games share no state; repeated move/undo leaves nothing behind', () => {
  const a = createGame(), b = createGame();
  for (let i = 0; i < 100; i++) { play(a, 'e2e4'); assert.equal(a.undo(), true); }
  assert.equal(a.fen(), START); assert.equal(a.status(), 'playing'); assert.equal(a.undo(), false);
  play(a, 'd2d4');
  assert.equal(b.fen(), START);
  // many undone repetitions must not count towards a draw
  const c = createGame();
  for (let i = 0; i < 100; i++) { play(c, 'g1f3'); c.undo(); }
  play(c, SHUFFLE); assert.equal(c.status(), 'playing');
});
