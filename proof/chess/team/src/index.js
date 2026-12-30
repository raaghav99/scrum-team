// The game object.
import { START_FEN, parseFen, toFen } from './board.js';
import { applyMove, inCheck, legalMoves, toUci } from './movegen.js';
import { positionKey, statusOf } from './rules.js';
import { toSan } from './san.js';

export function createGame(fen) {
  let pos = parseFen(fen === undefined ? START_FEN : fen);
  if (inCheck(pos, pos.turn === 'w' ? 'b' : 'w')) {
    throw new Error('Invalid FEN: the side that is not to move is in check');
  }
  const past = []; // earlier positions, for undo
  const keys = [positionKey(pos)];

  const status = () => statusOf(pos, legalMoves(pos), keys);
  // The moves that may be played now: none once the game is over.
  const playable = () => {
    const legal = legalMoves(pos);
    return statusOf(pos, legal, keys) === 'playing' ? legal : [];
  };

  return {
    fen: () => toFen(pos),
    moves: () => playable().map(toUci),
    status,
    san(uci) {
      const legal = playable();
      const move = legal.find((m) => toUci(m) === uci);
      return move ? toSan(pos, move, legal) : null;
    },
    move(uci) {
      const move = playable().find((m) => toUci(m) === uci);
      if (!move) return false;
      past.push(pos);
      pos = applyMove(pos, move);
      keys.push(positionKey(pos));
      return true;
    },
    undo() {
      if (!past.length) return false;
      pos = past.pop();
      keys.pop();
      return true;
    },
  };
}
