// Squares are numbered 0..63: a1 = 0, h1 = 7, a8 = 56. An empty square is ''.
// White pieces are upper case (PNBRQK), black pieces lower case.

export const FILES = 'abcdefgh';

export const fileOf = (sq) => sq & 7;
export const rankOf = (sq) => sq >> 3;
export const squareName = (sq) => FILES[fileOf(sq)] + (rankOf(sq) + 1);
export const parseSquare = (name) => FILES.indexOf(name[0]) + (Number(name[1]) - 1) * 8;

export const colorOf = (piece) => (piece === '' ? '' : piece === piece.toUpperCase() ? 'w' : 'b');
export const opposite = (color) => (color === 'w' ? 'b' : 'w');

export const toUci = (move) => squareName(move.from) + squareName(move.to) + (move.promo ?? '');
