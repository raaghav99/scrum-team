// How a game ends.

import { fileOf, rankOf } from './board.js';
import { isInCheck } from './movegen.js';

// The same pieces, side to move, castling rights and legal en passant possibility.
export function positionKey(position, moves) {
  const ep = moves.some((m) => m.ep) ? position.ep : -1;
  const board = position.board.map((p) => p || '.').join('');
  return `${board} ${position.turn} ${position.castling} ${ep}`;
}

export function isInsufficientMaterial(board) {
  const others = [];
  board.forEach((piece, sq) => {
    if (piece !== '' && piece.toLowerCase() !== 'k') {
      others.push({ type: piece.toLowerCase(), shade: (fileOf(sq) + rankOf(sq)) % 2 });
    }
  });
  if (others.length === 0) return true;
  if (others.length === 1 && others[0].type === 'n') return true;
  return others.every((p) => p.type === 'b' && p.shade === others[0].shade);
}

// moves: legal moves of the position; repetitions: times this position has occurred.
export function statusOf(position, moves, repetitions) {
  if (moves.length === 0) return isInCheck(position) ? 'checkmate' : 'stalemate';
  if (isInsufficientMaterial(position.board)) return 'draw-material';
  if (repetitions >= 3) return 'draw-repetition';
  if (position.halfmove >= 100) return 'draw-fifty';
  return 'playing';
}
