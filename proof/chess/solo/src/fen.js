// FEN parsing (with validation) and writing.
// A position is { board, turn, castling, ep, halfmove, fullmove } and is never changed in place.

import { parseSquare, squareName, opposite } from './board.js';
import { isInCheck } from './movegen.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

// right -> [king square, rook square, king, rook]
const CASTLE_HOMES = {
  K: [4, 7, 'K', 'R'],
  Q: [4, 0, 'K', 'R'],
  k: [60, 63, 'k', 'r'],
  q: [60, 56, 'k', 'r'],
};

function fail(reason) {
  throw new Error(`Invalid FEN: ${reason}`);
}

function parsePlacement(text) {
  const rows = text.split('/');
  if (rows.length !== 8) fail('the board needs 8 ranks');
  const board = new Array(64).fill('');
  rows.forEach((row, i) => {
    const rank = 7 - i;
    let file = 0;
    let lastWasDigit = false;
    for (const ch of row) {
      if (/^[1-8]$/.test(ch)) {
        if (lastWasDigit) fail('two digits in a row');
        file += Number(ch);
        lastWasDigit = true;
      } else if (/^[pnbrqkPNBRQK]$/.test(ch)) {
        if (file > 7) fail(`rank ${rank + 1} is too long`);
        if ((ch === 'p' || ch === 'P') && (rank === 0 || rank === 7)) fail('pawn on the first or last rank');
        board[rank * 8 + file] = ch;
        file += 1;
        lastWasDigit = false;
      } else {
        fail(`unknown character "${ch}"`);
      }
    }
    if (file !== 8) fail(`rank ${rank + 1} does not have 8 squares`);
  });
  for (const king of ['K', 'k']) {
    if (board.filter((p) => p === king).length !== 1) fail('each side needs exactly one king');
  }
  return board;
}

function parseEnPassant(text, board, turn) {
  if (text === '-') return -1;
  const rank = turn === 'w' ? '6' : '3';
  if (!new RegExp(`^[a-h]${rank}$`).test(text)) fail('bad en passant square');
  const ep = parseSquare(text);
  const forward = turn === 'w' ? -8 : 8; // direction the pawn that just moved was going
  const pawn = turn === 'w' ? 'p' : 'P';
  if (board[ep] !== '' || board[ep - forward] !== '' || board[ep + forward] !== pawn) {
    fail('en passant square does not match a double pawn move');
  }
  return ep;
}

export function parseFen(fen) {
  if (typeof fen !== 'string') fail('not a string');
  if (fen.length > 200) fail('too long');
  const fields = fen.trim().split(/\s+/);
  if (fields.length !== 6) fail('six fields are needed');
  const [placement, turn, rights, epText, half, full] = fields;

  const board = parsePlacement(placement);
  if (turn !== 'w' && turn !== 'b') fail('side to move must be w or b');
  if (!/^(-|K?Q?k?q?)$/.test(rights)) fail('bad castling field');
  // A right whose king or rook has left home can never be used, so it is dropped.
  const castling = [...rights].filter((right) => {
    if (right === '-') return false;
    const [kingSq, rookSq, king, rook] = CASTLE_HOMES[right];
    return board[kingSq] === king && board[rookSq] === rook;
  }).join('');
  const ep = parseEnPassant(epText, board, turn);
  if (!/^\d{1,6}$/.test(half)) fail('bad half-move clock');
  if (!/^\d{1,6}$/.test(full) || Number(full) < 1) fail('bad move number');

  const position = { board, turn, castling, ep, halfmove: Number(half), fullmove: Number(full) };
  if (isInCheck(position, opposite(turn))) fail('the side that just moved is in check');
  return position;
}

export function toFen({ board, turn, castling, ep, halfmove, fullmove }) {
  const rows = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const piece = board[rank * 8 + file];
      if (piece === '') {
        empty++;
      } else {
        row += (empty || '') + piece;
        empty = 0;
      }
    }
    rows.push(row + (empty || ''));
  }
  const epText = ep < 0 ? '-' : squareName(ep);
  return `${rows.join('/')} ${turn} ${castling || '-'} ${epText} ${halfmove} ${fullmove}`;
}
