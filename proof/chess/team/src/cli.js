// Terminal UI: node src/cli.js [FEN]
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { createGame } from './index.js';

const HELP = 'Type a move like e2e4 (e7e8q to promote), or: moves, undo, new, fen, help, quit';

export function drawBoard(fen) {
  const rows = fen.split(' ')[0].split('/').map((rank, i) => {
    const squares = rank.replace(/\d/g, (n) => '.'.repeat(Number(n)));
    return `${8 - i}  ${[...squares].join(' ')}`;
  });
  return `${rows.join('\n')}\n\n   a b c d e f g h`;
}

function describe(game) {
  const side = game.fen().split(' ')[1] === 'w' ? 'White' : 'Black';
  const status = game.status();
  if (status === 'playing') return `${side} to move`;
  if (status === 'checkmate') return `Checkmate: ${side === 'White' ? 'Black' : 'White'} wins`;
  return { stalemate: 'Draw: stalemate', 'draw-material': 'Draw: not enough material',
    'draw-repetition': 'Draw: threefold repetition', 'draw-fifty': 'Draw: fifty-move rule' }[status];
}

// Resolves when the player quits or the input ends.
export function runCli({ input, output, fen }) {
  let game = createGame(fen);
  const lines = createInterface({ input, terminal: false });
  const say = (text) => output.write(`${text}\n`);
  const show = () => say(`\n${drawBoard(game.fen())}\n\n${describe(game)}`);

  say(HELP);
  show();
  return new Promise((resolve) => {
    let done = false;
    lines.on('close', resolve);
    lines.on('line', (line) => {
      if (done) return;
      const text = line.trim();
      if (text === '') return;
      if (text === 'quit') {
        done = true;
        lines.close();
      } else if (text === 'help') say(HELP);
      else if (text === 'fen') say(game.fen());
      else if (text === 'moves') say(game.moves().join(' ') || 'No moves: the game is over');
      else if (text === 'new') {
        game = createGame(fen);
        show();
      } else if (text === 'undo') {
        if (game.undo()) show();
        else say('Nothing to undo');
      } else {
        const san = game.san(text);
        if (san === null) say(`Not a legal move: ${text} (type help)`);
        else {
          game.move(text);
          say(san);
          show();
        }
      }
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await runCli({ input: process.stdin, output: process.stdout, fen: process.argv[2] });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
