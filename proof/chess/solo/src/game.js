// The game object: a position plus its history.

import { toUci } from './board.js';
import { parseFen, toFen, START_FEN } from './fen.js';
import { legalMoves, applyMove } from './movegen.js';
import { positionKey, statusOf } from './rules.js';
import { toSan } from './san.js';

export function createGame(fen = START_FEN) {
  const history = [];
  const seen = new Map(); // position key -> times it has occurred

  function push(position) {
    const moves = legalMoves(position);
    const key = positionKey(position, moves);
    const repetitions = (seen.get(key) ?? 0) + 1;
    seen.set(key, repetitions);
    const status = statusOf(position, moves, repetitions);
    // Once the game is over there is nothing left to play.
    const playable = new Map(status === 'playing' ? moves.map((m) => [toUci(m), m]) : []);
    history.push({ position, key, status, moves, playable });
  }

  push(parseFen(fen));
  const current = () => history[history.length - 1];

  return {
    fen: () => toFen(current().position),
    moves: () => [...current().playable.keys()],
    status: () => current().status,
    move(uci) {
      const move = current().playable.get(uci);
      if (!move) return false;
      push(applyMove(current().position, move));
      return true;
    },
    san(uci) {
      const { position, moves, playable } = current();
      const move = playable.get(uci);
      return move ? toSan(position, move, moves) : null;
    },
    undo() {
      if (history.length === 1) return false;
      const { key } = history.pop();
      seen.set(key, seen.get(key) - 1);
      return true;
    },
  };
}
