// Board squares and FEN. A square is 0..63 (a1 = 0, h8 = 63); an empty square is ''.
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const fileOf = (sq) => sq % 8;
export const rankOf = (sq) => Math.floor(sq / 8);
export const squareName = (sq) => 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
export const squareIndex = (name) => (Number(name[1]) - 1) * 8 + 'abcdefgh'.indexOf(name[0]);
export const colorOf = (piece) => (piece === '' ? null : piece === piece.toUpperCase() ? 'w' : 'b');
export const other = (color) => (color === 'w' ? 'b' : 'w');

// Which king and rook squares each castling right needs.
export const CASTLES = {
  K: { color: 'w', king: 4, rook: 7, to: 6, rookTo: 5, empty: [5, 6] },
  Q: { color: 'w', king: 4, rook: 0, to: 2, rookTo: 3, empty: [1, 2, 3] },
  k: { color: 'b', king: 60, rook: 63, to: 62, rookTo: 61, empty: [61, 62] },
  q: { color: 'b', king: 60, rook: 56, to: 58, rookTo: 59, empty: [57, 58, 59] },
};

const MAX_COUNT = 1e9; // far beyond any game; larger numbers lose precision

const bad = (why) => new Error(`Invalid FEN: ${why}`);

export function parseFen(fen) {
  if (typeof fen !== 'string') throw bad('not a string');
  const fields = fen.trim().split(/\s+/);
  if (fields.length !== 6) throw bad('six fields are needed');
  const [placement, turn, castling, ep, half, full] = fields;

  const ranks = placement.split('/');
  if (ranks.length !== 8) throw bad('eight ranks are needed');
  const board = new Array(64).fill('');
  ranks.forEach((text, i) => {
    let file = 0;
    let digitBefore = false;
    for (const ch of text) {
      if (/[1-8]/.test(ch)) {
        if (digitBefore) throw bad('two digits in a row');
        file += Number(ch);
        digitBefore = true;
      } else if (/[pnbrqkPNBRQK]/.test(ch)) {
        if (file > 7) throw bad('rank too long');
        board[(7 - i) * 8 + file] = ch;
        file += 1;
        digitBefore = false;
      } else {
        throw bad('unknown piece letter');
      }
    }
    if (file !== 8) throw bad('each rank needs eight squares');
  });

  for (const king of ['K', 'k']) {
    if (board.filter((p) => p === king).length !== 1) throw bad('each side needs exactly one king');
  }
  if (board.some((p, sq) => (p === 'P' || p === 'p') && (rankOf(sq) === 0 || rankOf(sq) === 7))) {
    throw bad('pawn on the first or last rank');
  }
  if (turn !== 'w' && turn !== 'b') throw bad('side to move must be w or b');

  if (!/^(-|K?Q?k?q?)$/.test(castling)) throw bad('castling field');
  const rights = castling === '-' ? '' : castling;
  for (const right of rights) {
    const { color, king, rook } = CASTLES[right];
    if (board[king] !== (color === 'w' ? 'K' : 'k') || board[rook] !== (color === 'w' ? 'R' : 'r')) {
      throw bad('castling right without king and rook at home');
    }
  }

  let epSquare = -1;
  if (ep !== '-') {
    if (!(turn === 'w' ? /^[a-h]6$/ : /^[a-h]3$/).test(ep)) throw bad('en passant square');
    epSquare = squareIndex(ep);
    const forward = turn === 'w' ? -8 : 8; // the way the pawn that just moved was going
    if (board[epSquare] !== '' || board[epSquare - forward] !== ''
      || board[epSquare + forward] !== (turn === 'w' ? 'p' : 'P')) {
      throw bad('en passant square without a double pawn push');
    }
  }

  if (!/^\d+$/.test(half) || Number(half) > MAX_COUNT) throw bad('half-move clock');
  if (!/^\d+$/.test(full) || Number(full) < 1 || Number(full) > MAX_COUNT) throw bad('move number');

  return { board, turn, castling: rights, ep: epSquare, half: Number(half), full: Number(full) };
}

export function placementOf(board) {
  const ranks = [];
  for (let r = 7; r >= 0; r--) {
    let text = '';
    let gap = 0;
    for (let f = 0; f < 8; f++) {
      const piece = board[r * 8 + f];
      if (piece === '') {
        gap += 1;
      } else {
        text += (gap || '') + piece;
        gap = 0;
      }
    }
    ranks.push(text + (gap || ''));
  }
  return ranks.join('/');
}

export function toFen(pos) {
  const ep = pos.ep < 0 ? '-' : squareName(pos.ep);
  return `${placementOf(pos.board)} ${pos.turn} ${pos.castling || '-'} ${ep} ${pos.half} ${pos.full}`;
}
