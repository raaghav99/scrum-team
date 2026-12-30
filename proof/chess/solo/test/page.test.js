// Runs public/app.js in a very small stand-in for the browser DOM, against the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { startServer } from '../src/server.js';

class Element {
  constructor(tag) {
    Object.assign(this, { tag, children: [], dataset: {}, attributes: {}, listeners: [], textContent: '', className: '', hidden: false, disabled: false });
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, fn) { if (type === 'click') this.listeners.push(fn); }
  click() { if (!this.disabled) this.listeners.forEach((fn) => fn()); }
  has(cls) { return this.className.split(' ').includes(cls); }
}

let server;
let script;
let html;
test.before(async () => {
  server = await startServer(0);
  script = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
  html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
});
test.after(() => {
  server.closeAllConnections();
  server.close();
});

async function openPage({ newGameBody } = {}) {
  const elements = new Map();
  // Only what index.html really has can be found.
  for (const id of ['board', 'status', 'error', 'moves', 'promotion', 'new', 'undo']) {
    assert.ok(html.includes(`id="${id}"`), id);
    elements.set(`#${id}`, new Element('div'));
  }
  for (const piece of 'qrbn') {
    assert.ok(html.includes(`data-promo="${piece}"`), piece);
    elements.set(`[data-promo="${piece}"]`, new Element('button'));
  }
  elements.get('#promotion').hidden = true;

  const page = { offline: false, pending: 0, requests: [] };
  const context = {
    document: { querySelector: (s) => elements.get(s), createElement: (tag) => new Element(tag) },
    async fetch(path, options) {
      if (page.offline) throw new TypeError('offline');
      page.pending++;
      page.requests.push(path);
      try {
        const body = newGameBody && path === '/api/games' ? newGameBody : options.body;
        const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { ...options, body });
        const data = await response.json();
        return { ok: response.ok, status: response.status, json: async () => data };
      } finally {
        page.pending--;
      }
    },
  };
  page.idle = async () => {
    do await new Promise((r) => setTimeout(r, 5));
    while (page.pending);
  };
  page.el = (selector) => elements.get(selector);
  page.square = (name) => page.el('#board').children.find((c) => c.dataset.square === name);
  page.click = async (...names) => {
    for (const name of names) {
      page.square(name).click();
      await page.idle();
    }
  };
  page.targets = () => page.el('#board').children.filter((c) => c.has('target')).map((c) => c.dataset.square).sort();
  page.history = () => page.el('#moves').children.map((li) => li.textContent);
  vm.runInNewContext(script, context);
  await page.idle();
  return page;
}

test('board, moving, history, undo, new', async () => {
  const page = await openPage();
  const all = page.el('#board').children;
  assert.equal(all.length, 64);
  assert.equal(all[0].dataset.square, 'a8');
  assert.equal(all[63].dataset.square, 'h1'); // white at the bottom
  assert.ok(page.square('a1').has('dark'));
  assert.equal(page.square('e2').dataset.piece, 'P');
  assert.equal(page.square('e8').dataset.piece, 'k');
  assert.equal(page.square('e4').dataset.piece, undefined);
  assert.equal(page.el('#status').textContent, 'White to move');
  assert.equal(page.el('#undo').disabled, true);

  await page.click('e2');
  assert.deepEqual(page.targets(), ['e3', 'e4']);
  await page.click('g1'); // another own piece takes over the selection
  assert.deepEqual(page.targets(), ['f3', 'h3']);
  await page.click('g1');
  assert.deepEqual(page.targets(), []);
  await page.click('e7'); // not the side to move
  assert.deepEqual(page.targets(), []);

  await page.click('e2', 'e4', 'e7', 'e5', 'g1', 'f3');
  assert.equal(page.square('e4').dataset.piece, 'P');
  assert.equal(page.square('e2').dataset.piece, undefined);
  assert.deepEqual(page.history(), ['1. e4 e5', '2. Nf3']);
  assert.equal(page.el('#status').textContent, 'Black to move');

  page.el('#undo').click();
  await page.idle();
  assert.deepEqual(page.history(), ['1. e4 e5']);
  page.el('#new').click();
  await page.idle();
  assert.deepEqual(page.history(), []);
  assert.equal(page.square('e2').dataset.piece, 'P');
});

test('a second click while a move is on its way is ignored', async () => {
  const page = await openPage();
  await page.click('e2');
  page.square('e4').click();
  page.square('e4').click();
  page.el('#new').click();
  await page.idle();
  assert.deepEqual(page.history(), ['1. e4']);
  assert.equal(page.requests.length, 2);
});

test('promotion chooser', async () => {
  const page = await openPage({ newGameBody: JSON.stringify({ fen: '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1' }) });
  await page.click('e7', 'e8');
  assert.equal(page.el('#promotion').hidden, false);
  await page.click('a1'); // clicking elsewhere cancels
  assert.equal(page.el('#promotion').hidden, true);
  await page.click('e7', 'e8');
  page.el('[data-promo="n"]').click();
  await page.idle();
  assert.equal(page.el('#promotion').hidden, true);
  assert.equal(page.square('e8').dataset.piece, 'N');
  assert.deepEqual(page.history(), ['1. e8=N+']);
});

test('history numbering when black starts, and results', async () => {
  const page = await openPage({ newGameBody: JSON.stringify({ fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2' }) });
  await page.click('d8', 'h4');
  assert.deepEqual(page.history(), ['2… Qh4#']);
  assert.equal(page.el('#status').textContent, 'Checkmate: Black wins');
  const draw = await openPage({ newGameBody: JSON.stringify({ fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1' }) });
  assert.equal(draw.el('#status').textContent, 'Draw: stalemate');
});

test('server errors are shown', async () => {
  const page = await openPage();
  page.offline = true;
  await page.click('e2', 'e4');
  assert.equal(page.el('#error').hidden, false);
  assert.match(page.el('#error').textContent, /Cannot reach the server/);
  page.offline = false;
  await page.click('e2', 'e4'); // works again, and the message goes
  assert.equal(page.el('#error').hidden, true);
  assert.deepEqual(page.history(), ['1. e4']);

  const bad = await openPage({ newGameBody: '{' });
  assert.match(bad.el('#error').textContent, /Server error: Body is not valid JSON/);
  assert.equal(bad.el('#status').textContent, 'No game. Press New game.');
});
