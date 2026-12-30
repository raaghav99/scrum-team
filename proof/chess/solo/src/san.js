// Standard algebraic notation.

import { FILES, squareName, fileOf, rankOf } from './board.js';
import { applyMove, legalMoves, isInCheck } from './movegen.js';

// Which part of the origin square is needed to tell apart equal pieces.
function disambiguation(position, move, moves) {
  const piece = position.board[move.from];
  const rivals = moves.filter((m) => m.to === move.to && m.from !== move.from && position.board[m.from] === piece);
  if (rivals.length === 0) return '';
  if (rivals.every((m) => fileOf(m.from) !== fileOf(move.from))) return FILES[fileOf(move.from)];
  if (rivals.every((m) => rankOf(m.from) !== rankOf(move.from))) return String(rankOf(move.from) + 1);
  return squareName(move.from);
}

// move must be one of moves, the legal moves of position.
export function toSan(position, move, moves) {
  let text;
  if (move.castle) {
    text = move.to > move.from ? 'O-O' : 'O-O-O';
  } else {
    const type = position.board[move.from].toUpperCase();
    const capture = position.board[move.to] !== '' || move.ep === true;
    if (type === 'P') {
      text = (capture ? `${FILES[fileOf(move.from)]}x` : '') + squareName(move.to);
      if (move.promo) text += `=${move.promo.toUpperCase()}`;
    } else {
      text = type + disambiguation(position, move, moves) + (capture ? 'x' : '') + squareName(move.to);
    }
  }
  const next = applyMove(position, move);
  if (isInCheck(next)) text += legalMoves(next).length === 0 ? '#' : '+';
  return text;
}
