// Move generation. A move is { from, to, promo, flag }; flag is '', 'double', 'ep' or a castling letter.
import { CASTLES, colorOf, fileOf, rankOf, other, squareName } from './board.js';

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const DIAGONAL = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
const STRAIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]];
const ALL = [...DIAGONAL, ...STRAIGHT];

// The square df files and dr ranks away, or -1 if that is off the board.
function step(sq, df, dr) {
  const f = fileOf(sq) + df;
  const r = rankOf(sq) + dr;
  return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f;
}

export function isAttacked(board, sq, by) {
  const is = (at, type) => at >= 0 && board[at] === (by === 'w' ? type.toUpperCase() : type);
  const pawnRank = by === 'w' ? -1 : 1;
  if (is(step(sq, -1, pawnRank), 'p') || is(step(sq, 1, pawnRank), 'p')) return true;
  if (KNIGHT.some(([df, dr]) => is(step(sq, df, dr), 'n'))) return true;
  if (ALL.some(([df, dr]) => is(step(sq, df, dr), 'k'))) return true;
  for (const [dirs, type] of [[DIAGONAL, 'b'], [STRAIGHT, 'r']]) {
    for (const [df, dr] of dirs) {
      let at = step(sq, df, dr);
      while (at >= 0 && board[at] === '') at = step(at, df, dr);
      if (is(at, type) || is(at, 'q')) return true;
    }
  }
  return false;
}

export function inCheck(pos, color = pos.turn) {
  return isAttacked(pos.board, pos.board.indexOf(color === 'w' ? 'K' : 'k'), other(color));
}

function pseudoMoves(pos) {
  const { board, turn } = pos;
  const moves = [];
  const add = (from, to, flag = '', promo = '') => moves.push({ from, to, flag, promo });
  const addPawn = (from, to) => {
    if (rankOf(to) === 0 || rankOf(to) === 7) for (const promo of 'qrbn') add(from, to, '', promo);
    else add(from, to);
  };

  for (let from = 0; from < 64; from++) {
    if (colorOf(board[from]) !== turn) continue;
    const type = board[from].toLowerCase();
    if (type === 'p') {
      const dr = turn === 'w' ? 1 : -1;
      const one = step(from, 0, dr);
      if (one >= 0 && board[one] === '') {
        addPawn(from, one);
        if (rankOf(from) === (turn === 'w' ? 1 : 6) && board[one + 8 * dr] === '') add(from, one + 8 * dr, 'double');
      }
      for (const df of [-1, 1]) {
        const to = step(from, df, dr);
        if (to < 0) continue;
        if (colorOf(board[to]) === other(turn)) addPawn(from, to);
        else if (to === pos.ep) add(from, to, 'ep');
      }
      continue;
    }
    const slides = type === 'b' || type === 'r' || type === 'q';
    const dirs = type === 'n' ? KNIGHT : type === 'b' ? DIAGONAL : type === 'r' ? STRAIGHT : ALL;
    for (const [df, dr] of dirs) {
      let to = step(from, df, dr);
      while (to >= 0 && colorOf(board[to]) !== turn) {
        add(from, to);
        if (!slides || board[to] !== '') break;
        to = step(to, df, dr);
      }
    }
  }

  for (const right of pos.castling) {
    const c = CASTLES[right];
    if (c.color !== turn || c.empty.some((sq) => board[sq] !== '')) continue;
    // Not out of check and not through it; the landing square is tested with all other moves.
    if (isAttacked(board, c.king, other(turn)) || isAttacked(board, c.rookTo, other(turn))) continue;
    add(c.king, c.to, right);
  }
  return moves;
}

// The position after a move; the given position is not changed.
export function applyMove(pos, move) {
  const { from, to, flag, promo } = move;
  const board = pos.board.slice();
  const piece = board[from];
  const pawn = piece.toLowerCase() === 'p';
  const capture = board[to] !== '' || flag === 'ep';

  board[to] = promo ? (pos.turn === 'w' ? promo.toUpperCase() : promo) : piece;
  board[from] = '';
  if (flag === 'ep') board[to + (pos.turn === 'w' ? -8 : 8)] = '';
  if (CASTLES[flag]) {
    const { rook, rookTo } = CASTLES[flag];
    board[rookTo] = board[rook];
    board[rook] = '';
  }

  const castling = [...pos.castling]
    .filter((right) => ![from, to].includes(CASTLES[right].king) && ![from, to].includes(CASTLES[right].rook))
    .join('');

  return {
    board,
    turn: other(pos.turn),
    castling,
    ep: flag === 'double' ? (from + to) / 2 : -1,
    half: pawn || capture ? 0 : pos.half + 1,
    full: pos.full + (pos.turn === 'b' ? 1 : 0),
  };
}

export function legalMoves(pos) {
  return pseudoMoves(pos).filter((move) => !inCheck(applyMove(pos, move), pos.turn));
}

export const toUci = (move) => squareName(move.from) + squareName(move.to) + move.promo;
