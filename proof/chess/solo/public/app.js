// The page. It knows no chess rules: every move it offers comes from the server.
(() => {
  // The filled shapes are used for both sides; the colour comes from CSS.
  // U+FE0E asks for the text form, so that the pawn is not drawn as an emoji.
  const GLYPHS = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  const NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };
  const DRAWS = {
    stalemate: 'stalemate',
    'draw-material': 'not enough material',
    'draw-repetition': 'threefold repetition',
    'draw-fifty': 'fifty-move rule',
  };
  const FILES = 'abcdefgh';

  const $ = (selector) => document.querySelector(selector);
  const boardEl = $('#board');
  const statusEl = $('#status');
  const errorEl = $('#error');
  const movesEl = $('#moves');
  const promotionEl = $('#promotion');
  const newButton = $('#new');
  const undoButton = $('#undo');

  let state = null;
  let selected = null; // square name
  let promotion = null; // from+to waiting for a piece choice
  let busy = false;

  const squares = new Map();
  for (let rank = 8; rank >= 1; rank--) {
    for (let file = 0; file < 8; file++) {
      const name = FILES[file] + rank;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.square = name;
      button.addEventListener('click', () => clickSquare(name));
      squares.set(name, button);
      boardEl.append(button);
    }
  }

  function piecesOf(fen) {
    const pieces = new Map();
    fen.split(' ')[0].split('/').forEach((row, i) => {
      let file = 0;
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') {
          file += Number(ch);
        } else {
          pieces.set(FILES[file] + (8 - i), ch);
          file += 1;
        }
      }
    });
    return pieces;
  }

  const movesFrom = (name) => (state ? state.moves.filter((move) => move.startsWith(name)) : []);

  function renderBoard() {
    const pieces = state ? piecesOf(state.fen) : new Map();
    const targets = new Set(selected ? movesFrom(selected).map((move) => move.slice(2, 4)) : []);
    for (const [name, button] of squares) {
      const piece = pieces.get(name);
      const light = (FILES.indexOf(name[0]) + Number(name[1])) % 2 === 0;
      const classes = ['square', light ? 'light' : 'dark'];
      let label = name;
      if (piece) {
        const white = piece === piece.toUpperCase();
        button.dataset.piece = piece;
        button.textContent = `${GLYPHS[piece.toLowerCase()]}\uFE0E`;
        classes.push(white ? 'white' : 'black');
        label += `, ${white ? 'white' : 'black'} ${NAMES[piece.toLowerCase()]}`;
      } else {
        delete button.dataset.piece;
        button.textContent = '';
      }
      if (name === selected) classes.push('selected');
      if (targets.has(name)) classes.push('target');
      button.className = classes.join(' ');
      button.setAttribute('aria-label', label);
    }
  }

  function statusText() {
    if (!state) return 'No game. Press New game.';
    const side = state.turn === 'w' ? 'White' : 'Black';
    if (state.status === 'playing') return `${side} to move`;
    if (state.status === 'checkmate') return `Checkmate: ${state.turn === 'w' ? 'Black' : 'White'} wins`;
    return `Draw: ${DRAWS[state.status] ?? state.status}`;
  }

  function renderHistory() {
    movesEl.replaceChildren();
    if (!state) return;
    // Work back from the current position to the number and side of the first move.
    const fields = state.fen.split(' ');
    const plyNow = (Number(fields[5]) - 1) * 2 + (fields[1] === 'b' ? 1 : 0);
    const first = plyNow - state.history.length;
    let item = null;
    state.history.forEach((san, i) => {
      const ply = first + i;
      if (i === 0 || ply % 2 === 0) {
        item = document.createElement('li');
        item.textContent = `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'} ${san}`;
        movesEl.append(item);
      } else {
        item.textContent += ` ${san}`;
      }
    });
  }

  function render() {
    renderBoard();
    renderHistory();
    statusEl.textContent = statusText();
    promotionEl.hidden = !promotion;
    newButton.disabled = busy;
    undoButton.disabled = busy || !state || state.history.length === 0;
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  async function request(path, body) {
    let response;
    try {
      response = await fetch(path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new Error('Cannot reach the server.');
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      const reason = data?.error ?? `status ${response.status}`;
      const error = new Error(`Server error: ${reason}`);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  // Sends one request and shows the state that comes back. Only one runs at a time.
  async function update(path, body) {
    if (busy) return;
    busy = true;
    selected = null;
    promotion = null;
    showError('');
    render();
    try {
      state = await request(path, body);
    } catch (error) {
      if (error.status === 404) {
        // The server no longer has this game (it was restarted).
        state = null;
        showError('This game is gone from the server. Press New game.');
      } else {
        showError(error.message);
      }
    }
    busy = false;
    render();
  }

  const play = (move) => update(`/api/games/${state.id}/move`, { move });

  function clickSquare(name) {
    if (busy || !state) return;
    promotion = null;
    const matches = selected ? movesFrom(selected).filter((move) => move.slice(2, 4) === name) : [];
    if (matches.length === 1) {
      play(matches[0]);
      return;
    }
    if (matches.length > 1) {
      promotion = selected + name;
    } else {
      selected = name !== selected && movesFrom(name).length ? name : null;
    }
    render();
  }

  for (const piece of ['q', 'r', 'b', 'n']) {
    $(`[data-promo="${piece}"]`).addEventListener('click', () => {
      if (promotion) play(promotion + piece);
    });
  }
  newButton.addEventListener('click', () => update('/api/games', {}));
  undoButton.addEventListener('click', () => {
    if (state) update(`/api/games/${state.id}/undo`, {});
  });

  render();
  update('/api/games', {});
})();
