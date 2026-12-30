import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { runCli, drawBoard } from '../src/cli.js';

async function session(lines, fen) {
  const input = new PassThrough();
  const output = new PassThrough();
  let text = '';
  output.on('data', (d) => (text += d));
  const done = runCli({ input, output, fen });
  input.end(`${lines.join('\n')}\n`);
  await done;
  return text;
}

test('board drawing', () => {
  const rows = drawBoard('4k3/8/8/8/8/8/8/4K3 w - - 0 1').split('\n');
  assert.equal(rows[0], '8  . . . . k . . .');
  assert.equal(rows[7], '1  . . . . K . . .');
});

test('play a game to mate with both notations', async () => {
  const text = await session(['f3', 'e7e5', 'g4', 'Qh4', 'moves', 'fen']);
  assert.match(text, /Qh4#/);
  assert.match(text, /Checkmate\. Black wins\./);
  assert.match(text, /No moves: the game is over\./);
});

test('errors, undo, new and quit', async () => {
  const text = await session(['undo', 'xyz', 'new bad', 'e4', 'undo', 'new 7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', 'quit', 'e4']);
  assert.match(text, /Nothing to undo\./);
  assert.match(text, /Not a legal move: xyz/);
  assert.match(text, /Invalid FEN/);
  assert.match(text, /Stalemate\. Draw\./);
  assert.ok(!text.includes('Not a legal move: e4'));
});

test('castling typed with zeros', async () => {
  const text = await session(['0-0', 'fen'], 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.match(text, /R4RK1 b kq/);
});
