// How a game ends.
import { fileOf, rankOf, placementOf, squareName } from './board.js';
import { inCheck, legalMoves } from './movegen.js';

// What makes two positions "the same" for the repetition rule.
export function positionKey(pos) {
  // The en passant square counts only when the capture is really legal.
  const ep = pos.ep >= 0 && legalMoves(pos).some((m) => m.flag === 'ep') ? squareName(pos.ep) : '-';
  return `${placementOf(pos.board)} ${pos.turn} ${pos.castling || '-'} ${ep}`;
}

export function insufficientMaterial(board) {
  const others = [];
  board.forEach((piece, sq) => {
    const type = piece.toLowerCase();
    if (type !== '' && type !== 'k') others.push({ type, shade: (fileOf(sq) + rankOf(sq)) % 2 });
  });
  if (others.length === 0) return true;
  if (others.length === 1 && others[0].type === 'n') return true;
  return others.every((p) => p.type === 'b' && p.shade === others[0].shade);
}

// keys: the position key of every position of the game, the current one last.
export function statusOf(pos, legal, keys) {
  if (legal.length === 0) return inCheck(pos) ? 'checkmate' : 'stalemate';
  if (insufficientMaterial(pos.board)) return 'draw-material';
  const current = keys[keys.length - 1];
  if (keys.filter((key) => key === current).length >= 3) return 'draw-repetition';
  if (pos.half >= 100) return 'draw-fifty';
  return 'playing';
}
