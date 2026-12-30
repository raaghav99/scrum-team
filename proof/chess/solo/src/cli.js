// Terminal user interface: node src/cli.js [FEN]

import { createInterface } from 'node:readline';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createGame } from './game.js';

const HELP = `Type a move as e2e4 or in notation (e4, Nf3, O-O, e8=Q).
Commands: moves, undo, fen, new [FEN], help, quit`;

export function drawBoard(fen) {
  const rows = fen.split(' ')[0].split('/').map((row, i) => {
    const cells = row.replace(/\d/g, (n) => '.'.repeat(Number(n)));
    return `${8 - i}  ${[...cells].join(' ')}`;
  });
  return `${rows.join('\n')}\n\n   a b c d e f g h`;
}

function describe(game) {
  const side = game.fen().split(' ')[1] === 'w' ? 'White' : 'Black';
  const status = game.status();
  if (status === 'playing') return `${side} to move.`;
  if (status === 'checkmate') return `Checkmate. ${side === 'White' ? 'Black' : 'White'} wins.`;
  if (status === 'stalemate') return 'Stalemate. Draw.';
  return `Draw (${status.slice('draw-'.length)}).`;
}

// Finds the legal move meant by the typed text (UCI or notation).
function findMove(game, text) {
  const plain = (san) => san.replace(/[+#=]/g, '').replace(/0/g, 'O');
  const moves = game.moves();
  if (moves.includes(text.toLowerCase())) return text.toLowerCase();
  return moves.find((uci) => plain(game.san(uci)) === plain(text));
}

export function runCli({ input, output, fen }) {
  let game = createGame(fen);
  const print = (text) => output.write(`${text}\n`);
  const show = () => print(`\n${drawBoard(game.fen())}\n\n${describe(game)}`);
  const rl = createInterface({ input, output, prompt: '> ', terminal: false });

  print(HELP);
  show();
  rl.prompt();

  let quit = false;

  rl.on('line', (line) => {
    // Lines that arrived together with "quit" are still delivered.
    if (quit) return;
    const [command, ...rest] = line.trim().split(/\s+/);
    if (command === 'quit' || command === 'exit') {
      quit = true;
      rl.close();
      return;
    }
    if (command === 'help') {
      print(HELP);
    } else if (command === 'fen') {
      print(game.fen());
    } else if (command === 'moves') {
      print(game.moves().map((uci) => game.san(uci)).join(' ') || 'No moves: the game is over.');
    } else if (command === 'undo') {
      if (game.undo()) show();
      else print('Nothing to undo.');
    } else if (command === 'new') {
      try {
        game = createGame(rest.length ? rest.join(' ') : undefined);
        show();
      } catch (error) {
        print(error.message);
      }
    } else if (command) {
      const move = findMove(game, command);
      if (move) {
        print(game.san(move));
        game.move(move);
        show();
      } else {
        print(`Not a legal move: ${command}`);
      }
    }
    rl.prompt();
  });

  return new Promise((resolve) => rl.on('close', resolve));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runCli({ input: process.stdin, output: process.stdout, fen: process.argv.slice(2).join(' ') || undefined });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
