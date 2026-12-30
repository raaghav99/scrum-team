// Standard algebraic notation.
import { CASTLES, fileOf, rankOf, squareName } from './board.js';
import { applyMove, inCheck, legalMoves } from './movegen.js';

// move must be one of legal, the legal moves of pos.
export function toSan(pos, move, legal) {
  const { from, to, flag, promo } = move;
  const piece = pos.board[from];
  const type = piece.toLowerCase();
  const capture = pos.board[to] !== '' || flag === 'ep';
  let text;

  if (CASTLES[flag]) {
    text = flag.toLowerCase() === 'k' ? 'O-O' : 'O-O-O';
  } else if (type === 'p') {
    text = (capture ? `${squareName(from)[0]}x` : '') + squareName(to);
    if (promo) text += `=${promo.toUpperCase()}`;
  } else {
    const rivals = legal.filter((m) => m.to === to && m.from !== from && pos.board[m.from] === piece);
    let which = '';
    if (rivals.length) {
      if (rivals.every((m) => fileOf(m.from) !== fileOf(from))) which = squareName(from)[0];
      else if (rivals.every((m) => rankOf(m.from) !== rankOf(from))) which = squareName(from)[1];
      else which = squareName(from);
    }
    text = type.toUpperCase() + which + (capture ? 'x' : '') + squareName(to);
  }

  const next = applyMove(pos, move);
  if (inCheck(next)) text += legalMoves(next).length ? '+' : '#';
  return text;
}
