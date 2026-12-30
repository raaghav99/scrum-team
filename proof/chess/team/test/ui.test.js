// The terminal UI, and the page script run against the real server with a very small stand-in for the DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { runCli } from '../src/cli.js';
import { startServer } from '../src/server.js';

test('terminal UI plays, refuses and undoes', async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let text = '';
  output.on('data', (chunk) => { text += chunk; });
  const done = runCli({ input, output });
  input.end('undo\ne2e5\ne2e4\nfen\nundo\nquit\n');
  await done;
  assert.match(text, /Nothing to undo/);
  assert.match(text, /Not a legal move: e2e5/);
  assert.match(text, /Black to move/);
  assert.match(text, /4P3\/8\/PPPP1PPP\/RNBQKBNR b KQkq e3/);
});

class Element {
  dataset = {};
  listeners = [];
  children = [];
  hidden = false;
  textContent = '';
  className = '';
  names = new Set();
  classList = {
    add: (name) => this.names.add(name),
    remove: (name) => this.names.delete(name),
    toggle: (name, on) => (on ? this.names.add(name) : this.names.delete(name)),
  };
  setAttribute() {}
  addEventListener(type, listener) { this.listeners.push(listener); }
  append(child) { this.children.push(child); }
  replaceChildren(...children) { this.children = children; }
  click() { this.listeners.forEach((listener) => listener()); }
}

test('page: select, move, undo, server error, new game, promotion', async (t) => {
  const server = await startServer(0);
  const ids = Object.fromEntries(['status', 'error', 'board', 'promotion', 'new', 'undo', 'moves']
    .map((id) => [id, new Element()]));
  const promos = [...'qrbn'].map((p) => Object.assign(new Element(), { dataset: { promo: p } }));
  globalThis.document = {
    body: new Element(),
    getElementById: (id) => ids[id],
    createElement: () => new Element(),
    querySelectorAll: () => promos,
  };
  const realFetch = globalThis.fetch;
  const base = `http://127.0.0.1:${server.address().port}`;
  globalThis.fetch = (path, options) => realFetch(base + path, options);
  t.after(() => {
    globalThis.fetch = realFetch;
    delete globalThis.document;
    server.closeAllConnections();
    server.close();
  });
  const idle = async () => {
    do await new Promise((resolve) => setTimeout(resolve, 10));
    while (document.body.names.has('busy'));
  };

  await import('../public/app.js');
  await idle();
  const squares = Object.fromEntries(ids.board.children.map((s) => [s.dataset.square, s]));
  assert.equal(ids.board.children.length, 64);
  assert.equal(ids.board.children[0].dataset.square, 'a8');
  assert.equal(squares.e2.dataset.piece, 'P');
  assert.equal(ids.status.textContent, 'White to move');

  squares.e2.click();
  assert.ok(squares.e4.names.has('target'));
  assert.ok(!squares.e5.names.has('target'));
  squares.e4.click();
  await idle();
  assert.equal(squares.e4.dataset.piece, 'P');
  assert.equal(squares.e2.dataset.piece, undefined);
  assert.equal(ids.status.textContent, 'Black to move');
  assert.deepEqual(ids.moves.children.map((li) => li.textContent), ['e4']);

  ids.undo.click();
  await idle();
  assert.equal(squares.e2.dataset.piece, 'P');
  ids.undo.click();
  await idle();
  assert.equal(ids.error.textContent, 'Nothing to undo');
  assert.equal(ids.error.hidden, false);

  ids.new.click();
  await idle();
  assert.equal(ids.error.hidden, true);

  // Walk a white pawn to c7, then promote by taking on b8.
  for (const move of ['a2a4', 'b7b5', 'a4b5', 'g8f6', 'b5b6', 'f6g8', 'b6c7', 'g8f6']) {
    squares[move.slice(0, 2)].click();
    squares[move.slice(2)].click();
    await idle();
  }
  squares.c7.click();
  squares.b8.click();
  assert.equal(ids.promotion.hidden, false);
  promos[3].click();
  await idle();
  assert.equal(squares.b8.dataset.piece, 'N');
  assert.equal(ids.promotion.hidden, true);

  // A server that never answers: the page gives up, says so and can be used again.
  const realTimeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', () => realTimeout(50));
  const working = globalThis.fetch;
  globalThis.fetch = (path, options) => new Promise((resolve, reject) => {
    options?.signal?.addEventListener('abort', () => reject(options.signal.reason));
  });
  ids.new.click();
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.ok(!document.body.names.has('busy'), 'page still locked');
  assert.equal(ids.error.textContent, 'The server did not answer in time');
  assert.equal(ids.error.hidden, false);
  globalThis.fetch = working;
  ids.new.click();
  await idle();
  assert.equal(ids.error.hidden, true);
});
