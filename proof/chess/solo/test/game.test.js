import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/index.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const playAll = (game, text) => text.split(' ').forEach((m) => assert.equal(game.move(m), true, `move ${m}`));

test('start position', () => {
  const game = createGame();
  assert.equal(game.fen(), START);
  assert.equal(game.moves().length, 20);
  assert.equal(game.status(), 'playing');
  assert.equal(game.undo(), false);
});

test('invalid FEN throws an Error', () => {
  const bad = [
    '', 'nonsense', null, 42, {},
    '8/8/8/8/8/8/8/8 w - - 0 1', // no kings
    'kk6/8/8/8/8/8/8/K7 w - - 0 1', // two black kings
    'k7/8/8/8/8/8/8/K7 w - -', // four fields
    'k7/8/8/8/8/8/8/K7 x - - 0 1',
    'k7/8/8/8/8/8/K7 w - - 0 1', // seven ranks
    'k8/8/8/8/8/8/8/K7 w - - 0 1', // nine squares
    'k6/8/8/8/8/8/8/K7 w - - 0 1', // seven squares
    'k7/44/8/8/8/8/8/K7 w - - 0 1', // two digits
    'k7/8/8/8/8/8/8/K6p w - - 0 1', // pawn on first rank
    'P6k/8/8/8/8/8/8/K7 w - - 0 1', // pawn on last rank
    'k7/8/8/8/8/8/8/K7 w QK - 0 1',
    'k7/8/8/8/8/8/8/K7 w - e3 0 1', // wrong rank for white to move
    'k7/8/8/8/8/8/8/K7 w - e6 0 1', // no pawn there
    'k7/8/8/8/8/8/8/K7 w - - -1 1',
    'k7/8/8/8/8/8/8/K7 w - - 0 0',
    'k7/8/8/8/8/8/8/R6K w - - 0 1', // black is in check but white moves
    'kK6/8/8/8/8/8/8/8 w - - 0 1', // touching kings
  ];
  for (const fen of bad) assert.throws(() => createGame(fen), Error, String(fen));
});

test('FEN round trip and impossible castling rights', () => {
  const fen = 'r3k2r/8/8/8/8/8/8/R3K2R b Kq - 12 34';
  assert.equal(createGame(fen).fen(), fen);
  assert.equal(createGame('4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1').fen(), '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
});

test('illegal moves change nothing', () => {
  const game = createGame();
  for (const bad of ['e2e5', 'e7e5', 'e2e4q', 'E2E4', '', 'e4', undefined, null, 5, 'constructor', '__proto__']) {
    assert.equal(game.move(bad), false, String(bad));
    assert.equal(game.san(bad), null, String(bad));
  }
  assert.equal(game.fen(), START);
});

test('en passant field follows every double push; counters', () => {
  const game = createGame();
  game.move('e2e4');
  assert.equal(game.fen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  game.move('g8f6');
  assert.equal(game.fen(), 'rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2');
});

test('en passant capture, SAN and undo', () => {
  const game = createGame();
  playAll(game, 'e2e4 a7a6 e4e5 d7d5');
  const before = game.fen();
  assert.equal(game.san('e5d6'), 'exd6');
  assert.equal(game.move('e5d6'), true);
  assert.equal(game.fen(), 'rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3');
  assert.equal(game.undo(), true);
  assert.equal(game.fen(), before);
});

test('en passant that would expose the king is illegal', () => {
  const game = createGame('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1');
  assert.ok(!game.moves().includes('e5d6'));
});

test('castling moves both pieces and loses rights', () => {
  const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  const game = createGame(fen);
  assert.equal(game.san('e1g1'), 'O-O');
  assert.equal(game.san('e1c1'), 'O-O-O');
  game.move('e1g1');
  assert.equal(game.fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
  game.move('e8c8');
  assert.equal(game.fen(), '2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2');
  const rookTaken = createGame(fen);
  rookTaken.move('a1a8');
  assert.equal(rookTaken.fen().split(' ')[2], 'Kk');
});

test('castling is not possible out of, through or into check', () => {
  const castles = (fen) => createGame(fen).moves().filter((m) => m === 'e1g1' || m === 'e1c1');
  assert.deepEqual(castles('4r3/1k6/8/8/8/8/8/R3K2R w KQ - 0 1'), []);
  assert.deepEqual(castles('5r2/1k6/8/8/8/8/8/R3K2R w KQ - 0 1'), ['e1c1']);
  assert.deepEqual(castles('6r1/1k6/8/8/8/8/8/R3K2R w KQ - 0 1'), ['e1c1']);
  // b1 attacked does not stop queen side castling
  assert.deepEqual(castles('1r5k/8/8/8/8/8/8/R3K3 w Q - 0 1'), ['e1c1']);
});

test('all four promotions', () => {
  const game = createGame('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1');
  assert.deepEqual(game.moves().filter((m) => m.startsWith('e7')).sort(), ['e7e8b', 'e7e8n', 'e7e8q', 'e7e8r']);
  assert.equal(game.move('e7e8'), false);
  assert.equal(game.san('e7e8q'), 'e8=Q');
  game.move('e7e8n');
  assert.equal(game.fen(), '4N3/6k1/8/8/8/8/8/4K3 b - - 0 1');
});

test('SAN: checks, mate, captures with promotion', () => {
  assert.equal(createGame('6k1/4P3/8/8/8/8/8/4K3 w - - 0 1').san('e7e8q'), 'e8=Q+');
  assert.equal(createGame('3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1').san('e7d8q'), 'exd8=Q+');
  const fool = createGame();
  playAll(fool, 'f2f3 e7e5 g2g4');
  assert.equal(fool.san('d8h4'), 'Qh4#');
  assert.equal(createGame('r3k3/8/8/8/8/8/8/3K4 b q - 0 1').san('e8c8'), 'O-O-O+');
});

test('SAN disambiguation', () => {
  assert.equal(createGame('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1').san('b1d2'), 'Nbd2');
  assert.equal(createGame('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1').san('a1a3'), 'R1a3');
  assert.equal(createGame('1k6/8/8/8/4Q2Q/8/8/K6Q w - - 0 1').san('h4e1'), 'Qh4e1');
  // A pinned piece cannot move there, so no disambiguation is needed.
  assert.equal(createGame('4r2k/8/8/8/8/8/4N3/1N2K3 w - - 0 1').san('b1c3'), 'Nc3');
});

test('checkmate and stalemate end the game', () => {
  const mate = createGame();
  playAll(mate, 'f2f3 e7e5 g2g4 d8h4');
  assert.equal(mate.status(), 'checkmate');
  assert.deepEqual(mate.moves(), []);
  assert.equal(mate.move('a2a3'), false);
  assert.equal(mate.undo(), true);
  assert.equal(mate.status(), 'playing');
  const stale = createGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stale.status(), 'stalemate');
  assert.deepEqual(stale.moves(), []);
});

test('insufficient material', () => {
  const status = (board) => createGame(`${board} w - - 0 1`).status();
  assert.equal(status('k7/8/8/8/8/8/8/7K'), 'draw-material');
  assert.equal(status('k7/8/8/8/8/8/8/6BK'), 'draw-material');
  assert.equal(status('k7/8/8/8/8/8/8/6NK'), 'draw-material');
  assert.equal(status('k1b5/8/8/8/8/8/1B6/3B3K'), 'playing'); // d1 is light, b2 dark
  assert.equal(status('k1b5/8/8/8/8/8/8/3B3K'), 'draw-material'); // c8 and d1 are both light
  assert.equal(status('kb6/8/8/8/8/8/8/3B3K'), 'playing');
  assert.equal(status('k7/8/8/8/8/8/8/5NNK'), 'playing');
  assert.equal(status('kn6/8/8/8/8/8/8/6NK'), 'playing');
  assert.equal(status('k7/8/8/8/8/8/P7/7K'), 'playing');
});

test('a capture that leaves bare kings ends the game', () => {
  const game = createGame('k7/8/8/8/8/8/6q1/7K w - - 0 1');
  game.move('h1g2');
  assert.equal(game.status(), 'draw-material');
  assert.deepEqual(game.moves(), []);
});

test('threefold repetition, undone and repeated', () => {
  const game = createGame();
  playAll(game, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
  assert.equal(game.status(), 'playing');
  game.move('f6g8');
  assert.equal(game.status(), 'draw-repetition');
  assert.deepEqual(game.moves(), []);
  game.undo();
  assert.equal(game.status(), 'playing');
  game.move('f6g8');
  assert.equal(game.status(), 'draw-repetition');
});

test('repetition: only a legal en passant possibility makes a position different', () => {
  const shuffle = 'g8f6 g1f3 f6g8 f3g1';
  // No black pawn can capture on e3: the position after e4 counts as the same later.
  const quiet = createGame();
  playAll(quiet, `e2e4 ${shuffle} ${shuffle}`);
  assert.equal(quiet.status(), 'draw-repetition');
  // Here exd3 is legal right after d4, so that occurrence does not count.
  const live = createGame('6nk/8/8/8/4p3/8/3P4/6NK w - - 0 1');
  playAll(live, `d2d4 ${shuffle} ${shuffle}`);
  assert.equal(live.status(), 'playing');
  live.move('g8f6'); // the position after this move has now occurred three times
  assert.equal(live.status(), 'draw-repetition');
});

test('repetition: castling rights matter', () => {
  const game = createGame('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
  const shuffle = 'h1h2 e8d8 h2h1 d8e8';
  playAll(game, `${shuffle} ${shuffle}`);
  assert.equal(game.status(), 'playing'); // the first position still had the right
  playAll(game, 'h1h2');
  assert.equal(game.status(), 'draw-repetition');
});

test('fifty-move rule, its reset and the order of results', () => {
  const game = createGame('4k3/8/8/8/8/8/4P3/R3K3 w - - 99 80');
  game.move('a1a2');
  assert.equal(game.status(), 'draw-fifty');
  game.undo();
  game.move('e2e3');
  assert.equal(game.status(), 'playing');
  // Mate on the hundredth half-move is still mate.
  const mate = createGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 99 80');
  mate.move('a1a8');
  assert.equal(mate.status(), 'checkmate');
  assert.equal(createGame('k7/8/8/8/8/8/8/7K w - - 100 80').status(), 'draw-material');
});

test('a long random game can be undone completely', () => {
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 20; round++) {
    const game = createGame();
    const fens = [];
    while (game.status() === 'playing' && fens.length < 300) {
      const moves = game.moves();
      const move = moves[random(moves.length)];
      assert.ok(game.san(move));
      fens.push(game.fen());
      game.move(move);
      assert.equal(createGame(game.fen()).fen(), game.fen()); // every written FEN is accepted
    }
    while (fens.length) {
      assert.equal(game.undo(), true);
      assert.equal(game.fen(), fens.pop());
    }
  }
});
