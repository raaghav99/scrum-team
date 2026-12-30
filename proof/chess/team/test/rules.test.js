import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/index.js';
import { parseFen, START_FEN } from '../src/board.js';
import { applyMove, legalMoves } from '../src/movegen.js';

const perft = (pos, depth) => (depth === 0 ? 1
  : legalMoves(pos).reduce((sum, move) => sum + perft(applyMove(pos, move), depth - 1), 0));

// Published node counts.
for (const [name, fen, depth, nodes] of [
  ['start', START_FEN, 4, 197281],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['endgame', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467],
  ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
]) {
  test(`perft ${name}`, () => assert.equal(perft(parseFen(fen), depth), nodes));
}

const play = (game, ...moves) => moves.forEach((m) => assert.equal(game.move(m), true, m));

test('start position, en passant field, illegal moves and undo', () => {
  const game = createGame();
  assert.equal(game.fen(), START_FEN);
  assert.equal(game.moves().length, 20);
  for (const bad of ['e2e5', 'e7e5', '', undefined, 'e2e4q']) assert.equal(game.move(bad), false);
  assert.equal(game.fen(), START_FEN);
  assert.equal(game.undo(), false);
  play(game, 'e2e4');
  assert.equal(game.fen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  assert.equal(game.undo(), true);
  assert.equal(game.fen(), START_FEN);
});

test('invalid FEN throws', () => {
  for (const fen of [
    '', 'x', null, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0',
    '8/8/8/8/8/8/8/8 w - - 0 1', // no kings
    'k6/8/8/8/8/8/8/K7 w - - 0 1', // short rank
    'k7/8/8/8/8/8/8/K7 x - - 0 1',
    'k7/8/8/8/8/8/8/K7 w KQ - 0 1', // castling without rooks
    'k7/8/8/8/8/8/8/K7 w - e6 0 1', // en passant without pawn
    'k6P/8/8/8/8/8/8/K7 w - - 0 1',
    'k7/8/8/8/8/8/8/R3K3 w - - 0 1', // black, not to move, is in check
    'k7/8/8/8/8/8/8/K7 w - - -1 1',
    'k7/8/8/8/8/8/8/K7 w - - 0 0',
    'k7/8/8/8/8/8/8/K7 w - - 0 99999999999999999999999',
    'k7/8/8/8/8/8/8/K7 w - - 99999999999999999999999 1',
  ]) assert.throws(() => createGame(fen), /Invalid FEN/, String(fen));
});

test('SAN: pawns, disambiguation, castling, promotion, mate', () => {
  const san = (fen, uci) => createGame(fen).san(uci);
  assert.equal(createGame().san('e2e4'), 'e4');
  assert.equal(createGame().san('e2e5'), null);
  assert.equal(san('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5'), 'exd5');
  assert.equal(san('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', 'b1d2'), 'Nbd2');
  assert.equal(san('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1', 'a1a3'), 'R1a3');
  assert.equal(san('6k1/8/8/8/4Q2Q/8/8/1K5Q w - - 0 1', 'h4e1'), 'Qh4e1');
  const castle = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  assert.equal(san(castle, 'e1g1'), 'O-O');
  assert.equal(san(castle, 'e1c1'), 'O-O-O');
  assert.equal(san('7k/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7e8q'), 'e8=Q+');
  const mate = createGame();
  play(mate, 'f2f3', 'e7e5', 'g2g4');
  assert.equal(mate.san('d8h4'), 'Qh4#');
  assert.equal(mate.fen().split(' ')[1], 'b'); // san did not play it
  play(mate, 'd8h4');
  assert.equal(mate.status(), 'checkmate');
  assert.deepEqual(mate.moves(), []);
  assert.equal(mate.move('a2a3'), false);
});

test('castling moves the rook, and rights are lost', () => {
  const game = createGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  play(game, 'e1g1');
  assert.equal(game.fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1');
  play(game, 'a8a1');
  assert.equal(game.fen().split(' ')[2], 'k');
});

test('en passant removes the pawn', () => {
  const game = createGame('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
  play(game, 'd7d5');
  assert.equal(game.san('e5d6'), 'exd6');
  play(game, 'e5d6');
  assert.equal(game.fen(), '4k3/8/3P4/8/8/8/8/4K3 b - - 0 2');
});

test('stalemate, material, fifty moves and their order', () => {
  const status = (fen) => createGame(fen).status();
  assert.equal(status('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'stalemate');
  for (const fen of ['k7/8/8/8/8/8/8/K7 w - - 0 1', 'k7/8/8/8/8/8/8/KB6 w - - 0 1',
    'k7/8/8/8/8/8/8/KN6 w - - 0 1', 'k1b5/8/8/8/8/8/8/K2B4 w - - 100 80']) {
    assert.equal(status(fen), 'draw-material', fen);
  }
  assert.equal(status('kb6/8/8/8/8/8/8/KB6 w - - 0 1'), 'playing'); // two square colours
  assert.equal(status('k7/8/8/8/8/8/8/KNN5 w - - 0 1'), 'playing');
  assert.equal(status('k7/8/8/8/8/8/8/KR6 w - - 99 80'), 'playing');
  assert.equal(status('k7/8/8/8/8/8/8/KR6 w - - 100 80'), 'draw-fifty');
  assert.equal(status('R6k/6pp/8/8/8/8/8/K7 b - - 100 80'), 'checkmate');
});

const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];

test('threefold repetition, and undo takes it back', () => {
  const game = createGame();
  play(game, ...shuffle, ...shuffle.slice(0, 3));
  assert.equal(game.status(), 'playing');
  play(game, 'f6g8');
  assert.equal(game.status(), 'draw-repetition');
  assert.deepEqual(game.moves(), []);
  game.undo();
  assert.equal(game.status(), 'playing');
});

test('repetition: an en passant square counts only when the capture is legal', () => {
  const back = ['e8d8', 'e1d1', 'd8e8', 'd1e1'];
  // No pawn can capture: the position right after the double push counts as the same.
  const plain = createGame('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
  play(plain, 'e2e4', ...back, ...back);
  assert.equal(plain.status(), 'draw-repetition');
  // A black pawn can capture: that first position is different.
  const capture = createGame('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1');
  play(capture, 'e2e4', ...back, ...back);
  assert.equal(capture.status(), 'playing');
});
