// Legal move generation. A move is { from, to, promo?, ep?, castle?, double? }.

import { colorOf, opposite, fileOf, rankOf } from './board.js';

const ORTHOGONAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ALL_DIRECTIONS = [...ORTHOGONAL, ...DIAGONAL];
const KNIGHT_JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const PROMOTIONS = ['q', 'r', 'b', 'n'];
const SLIDERS = { b: DIAGONAL, r: ORTHOGONAL, q: ALL_DIRECTIONS };

// For every square: the squares reached by one step / a ray in each direction.
function offsets(sq, deltas) {
  const out = [];
  for (const [df, dr] of deltas) {
    const f = fileOf(sq) + df;
    const r = rankOf(sq) + dr;
    if (f >= 0 && f < 8 && r >= 0 && r < 8) out.push(r * 8 + f);
  }
  return out;
}

function ray(sq, df, dr) {
  const out = [];
  let f = fileOf(sq) + df;
  let r = rankOf(sq) + dr;
  while (f >= 0 && f < 8 && r >= 0 && r < 8) {
    out.push(r * 8 + f);
    f += df;
    r += dr;
  }
  return out;
}

const squares = [...Array(64).keys()];
const KNIGHT_TARGETS = squares.map((sq) => offsets(sq, KNIGHT_JUMPS));
const KING_TARGETS = squares.map((sq) => offsets(sq, ALL_DIRECTIONS));
const RAYS = new Map(ALL_DIRECTIONS.map((d) => [d, squares.map((sq) => ray(sq, d[0], d[1]))]));
// Squares a pawn of the given colour attacks from sq.
const PAWN_ATTACKS = {
  w: squares.map((sq) => offsets(sq, [[-1, 1], [1, 1]])),
  b: squares.map((sq) => offsets(sq, [[-1, -1], [1, -1]])),
};

export function isAttacked(board, sq, by) {
  const white = by === 'w';
  const pawn = white ? 'P' : 'p';
  // An attacking pawn stands where a pawn of the other colour on sq would attack.
  if (PAWN_ATTACKS[opposite(by)][sq].some((s) => board[s] === pawn)) return true;
  const knight = white ? 'N' : 'n';
  if (KNIGHT_TARGETS[sq].some((s) => board[s] === knight)) return true;
  const king = white ? 'K' : 'k';
  if (KING_TARGETS[sq].some((s) => board[s] === king)) return true;
  const queen = white ? 'Q' : 'q';
  for (const [directions, slider] of [[ORTHOGONAL, white ? 'R' : 'r'], [DIAGONAL, white ? 'B' : 'b']]) {
    for (const direction of directions) {
      for (const s of RAYS.get(direction)[sq]) {
        const piece = board[s];
        if (piece === '') continue;
        if (piece === slider || piece === queen) return true;
        break;
      }
    }
  }
  return false;
}

export function isInCheck(position, color = position.turn) {
  const king = color === 'w' ? 'K' : 'k';
  return isAttacked(position.board, position.board.indexOf(king), opposite(color));
}

function addPawnMoves(position, from, moves) {
  const { board, turn, ep } = position;
  const step = turn === 'w' ? 8 : -8;
  const startRank = turn === 'w' ? 1 : 6;
  const lastRank = turn === 'w' ? 7 : 0;
  const add = (to, extra) => {
    if (rankOf(to) === lastRank) {
      for (const promo of PROMOTIONS) moves.push({ from, to, promo });
    } else {
      moves.push({ from, to, ...extra });
    }
  };

  const one = from + step;
  if (board[one] === '') {
    add(one);
    if (rankOf(from) === startRank && board[one + step] === '') add(one + step, { double: true });
  }
  for (const to of PAWN_ATTACKS[turn][from]) {
    if (board[to] !== '') {
      if (colorOf(board[to]) !== turn) add(to);
    } else if (to === ep) {
      add(to, { ep: true });
    }
  }
}

function addCastlingMoves(position, moves) {
  const { board, turn, castling } = position;
  const home = turn === 'w' ? 4 : 60;
  const enemy = opposite(turn);
  const [kingSide, queenSide] = turn === 'w' ? ['K', 'Q'] : ['k', 'q'];
  const safe = (sq) => !isAttacked(board, sq, enemy);

  if (castling.includes(kingSide) && board[home + 1] === '' && board[home + 2] === ''
      && safe(home) && safe(home + 1) && safe(home + 2)) {
    moves.push({ from: home, to: home + 2, castle: true });
  }
  if (castling.includes(queenSide) && board[home - 1] === '' && board[home - 2] === '' && board[home - 3] === ''
      && safe(home) && safe(home - 1) && safe(home - 2)) {
    moves.push({ from: home, to: home - 2, castle: true });
  }
}

// Moves that follow the piece rules but may leave the own king in check.
function pseudoMoves(position) {
  const { board, turn } = position;
  const moves = [];
  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (colorOf(piece) !== turn) continue;
    const type = piece.toLowerCase();
    if (type === 'p') {
      addPawnMoves(position, from, moves);
    } else if (type === 'n' || type === 'k') {
      for (const to of (type === 'n' ? KNIGHT_TARGETS : KING_TARGETS)[from]) {
        if (colorOf(board[to]) !== turn) moves.push({ from, to });
      }
    } else {
      for (const direction of SLIDERS[type]) {
        for (const to of RAYS.get(direction)[from]) {
          if (colorOf(board[to]) !== turn) moves.push({ from, to });
          if (board[to] !== '') break;
        }
      }
    }
  }
  addCastlingMoves(position, moves);
  return moves;
}

// The squares that lose their castling right when something moves from or to them.
const RIGHTS_LOST = { 0: 'Q', 4: 'KQ', 7: 'K', 56: 'q', 60: 'kq', 63: 'k' };

// Returns the position after a move. The move must come from legalMoves.
export function applyMove(position, move) {
  const { turn } = position;
  const { from, to } = move;
  const board = position.board.slice();
  const piece = board[from];
  const isPawn = piece === 'P' || piece === 'p';
  const isCapture = board[to] !== '' || move.ep === true;

  board[to] = move.promo ? (turn === 'w' ? move.promo.toUpperCase() : move.promo) : piece;
  board[from] = '';
  if (move.ep) board[to + (turn === 'w' ? -8 : 8)] = '';
  if (move.castle) {
    const kingSide = to > from;
    const rookFrom = kingSide ? from + 3 : from - 4;
    const rookTo = kingSide ? from + 1 : from - 1;
    board[rookTo] = board[rookFrom];
    board[rookFrom] = '';
  }

  let { castling } = position;
  for (const sq of [from, to]) {
    for (const right of RIGHTS_LOST[sq] ?? '') castling = castling.replace(right, '');
  }

  return {
    board,
    turn: opposite(turn),
    castling,
    ep: move.double ? (from + to) / 2 : -1,
    halfmove: isPawn || isCapture ? 0 : position.halfmove + 1,
    fullmove: position.fullmove + (turn === 'b' ? 1 : 0),
  };
}

export function legalMoves(position) {
  return pseudoMoves(position).filter((move) => !isInCheck(applyMove(position, move), position.turn));
}
