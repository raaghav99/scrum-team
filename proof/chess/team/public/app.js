// The browser page. All chess rules are in the backend; this only shows its state and sends moves.
const GLYPHS = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const RESULTS = {
  stalemate: 'Draw: stalemate',
  'draw-material': 'Draw: not enough material',
  'draw-repetition': 'Draw: threefold repetition',
  'draw-fifty': 'Draw: fifty-move rule',
};

const TIME_LIMIT = 10_000; // ms to wait for the server
const byId = (id) => document.getElementById(id);
const squares = new Map();
let state = null;
let selected = null;
let promotion = null; // { from, to } while the chooser is open
let busy = false;

function piecesOf(fen) {
  const pieces = {};
  fen.split(' ')[0].split('/').forEach((rank, i) => {
    let file = 0;
    for (const ch of rank) {
      if (ch >= '1' && ch <= '8') file += Number(ch);
      else pieces['abcdefgh'[file++] + (8 - i)] = ch;
    }
  });
  return pieces;
}

function statusText() {
  if (!state) return busy ? 'Loading…' : 'No game';
  const side = state.turn === 'w' ? 'White' : 'Black';
  if (state.status === 'playing') return `${side} to move`;
  if (state.status === 'checkmate') return `Checkmate: ${state.turn === 'w' ? 'Black' : 'White'} wins`;
  return RESULTS[state.status] ?? state.status;
}

const movesFrom = (from) => (state ? state.moves.filter((move) => move.startsWith(from)) : []);

function render() {
  const pieces = state ? piecesOf(state.fen) : {};
  const targets = new Set(selected ? movesFrom(selected).map((move) => move.slice(2, 4)) : []);
  for (const [name, square] of squares) {
    const piece = pieces[name];
    if (piece) square.dataset.piece = piece;
    else delete square.dataset.piece;
    // U+FE0E asks for the text form, not the emoji.
    square.textContent = piece ? `${GLYPHS[piece.toLowerCase()]}\uFE0E` : '';
    square.setAttribute('aria-label', piece ? `${name} ${piece === piece.toUpperCase() ? 'white' : 'black'} ${piece}` : name);
    square.classList.toggle('white-piece', Boolean(piece) && piece === piece.toUpperCase());
    square.classList.toggle('black-piece', Boolean(piece) && piece !== piece.toUpperCase());
    square.classList.toggle('selected', name === selected);
    square.classList.toggle('target', targets.has(name));
  }
  byId('status').textContent = statusText();
  byId('promotion').hidden = !promotion;
  byId('moves').replaceChildren(...(state?.history ?? []).map((san) => {
    const item = document.createElement('li');
    item.textContent = san;
    return item;
  }));
}

function showError(message) {
  byId('error').textContent = message;
  byId('error').hidden = !message;
}

async function api(path, body) {
  const signal = AbortSignal.timeout(TIME_LIMIT); // covers the reply's body too
  let response;
  let data;
  try {
    response = await fetch(path, body === undefined ? { signal }
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    data = await response.json().catch(() => null);
  } catch {
    throw new Error(signal.aborted ? 'The server did not answer in time' : 'Cannot reach the server');
  }
  if (signal.aborted) throw new Error('The server did not answer in time');
  if (!response.ok || !data) throw new Error(data?.error ?? `Server error ${response.status}`);
  return data;
}

// One request at a time; a failure is shown and the board stays as the server last gave it.
async function request(path, body) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  selected = null;
  promotion = null;
  showError('');
  render();
  try {
    state = await api(path, body);
  } catch (error) {
    showError(error.message);
  }
  busy = false;
  document.body.classList.remove('busy');
  render();
}

function clickSquare(name) {
  if (busy || !state) return;
  const moves = selected ? movesFrom(selected).filter((move) => move.slice(2, 4) === name) : [];
  if (moves.length === 1) {
    request(`/api/games/${state.id}/move`, { move: moves[0] });
    return;
  }
  if (moves.length > 1) {
    promotion = { from: selected, to: name };
  } else {
    promotion = null;
    selected = name !== selected && movesFrom(name).length ? name : null;
  }
  render();
}

for (let rank = 8; rank >= 1; rank--) {
  for (let file = 0; file < 8; file++) {
    const name = 'abcdefgh'[file] + rank;
    const square = document.createElement('button');
    square.type = 'button';
    square.className = `square ${(file + rank) % 2 ? 'dark' : 'light'}`;
    square.dataset.square = name;
    square.addEventListener('click', () => clickSquare(name));
    squares.set(name, square);
    byId('board').append(square);
  }
}

for (const button of document.querySelectorAll('[data-promo]')) {
  button.addEventListener('click', () => {
    if (promotion) request(`/api/games/${state.id}/move`, { move: promotion.from + promotion.to + button.dataset.promo });
  });
}

byId('new').addEventListener('click', () => request('/api/games', {}));
byId('undo').addEventListener('click', () => {
  if (state) request(`/api/games/${state.id}/undo`, {});
});

request('/api/games', {});
