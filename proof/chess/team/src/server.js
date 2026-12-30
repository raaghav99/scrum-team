// HTTP backend: the game API and the static files of public/.
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createGame } from './index.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const LIMIT = 10 * 1024;
const MAX_GAMES = 1000; // over this, the game unused the longest is removed
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

class HttpError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function send(res, code, type, body) {
  if (res.headersSent || res.destroyed) return;
  res.writeHead(code, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
  res.end(body);
}

const sendJson = (res, code, value) => send(res, code, 'application/json; charset=utf-8', JSON.stringify(value));

// The whole body as text. Over the limit it is read to the end but not kept, and only then refused:
// answering earlier resets a "Connection: close" client that is still sending.
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size <= LIMIT) chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > LIMIT) reject(new HttpError(413, 'Request body is too large'));
      else resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

// An empty body counts as {}.
function parseBody(text) {
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

function stateOf({ id, game, history }) {
  const fen = game.fen();
  return { id, fen, turn: fen.split(' ')[1], status: game.status(), moves: game.moves(), history: [...history] };
}

function createRecord(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'The body must be a JSON object');
  }
  try {
    return { id: randomUUID(), game: createGame(body.fen), history: [] };
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}

async function serveStatic(res, path) {
  const notFound = new HttpError(404, 'Not found');
  let name;
  try {
    name = decodeURIComponent(path);
  } catch {
    throw notFound;
  }
  const parts = name.split('/').filter(Boolean);
  // No "..", hidden files, Windows separators, drive letters or streams.
  if (parts.some((part) => part.startsWith('.') || /[\\:\0]/.test(part))) throw notFound;
  if (!parts.length) parts.push('index.html');
  let data;
  let file;
  try {
    const root = await realpath(PUBLIC);
    file = await realpath(join(root, ...parts)); // follows links, so a link cannot lead outside
    if (!file.startsWith(root + sep)) throw notFound;
    data = await readFile(file);
  } catch {
    throw notFound;
  }
  send(res, 200, TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', data);
}

async function handle(games, req, res) {
  const path = req.url.split('?')[0];
  const text = await readBody(req);

  if (path === '/api/games' && req.method === 'POST') {
    const record = createRecord(parseBody(text));
    games.set(record.id, record);
    if (games.size > MAX_GAMES) games.delete(games.keys().next().value);
    return sendJson(res, 201, stateOf(record));
  }

  const match = /^\/api\/games\/([^/]+)(\/move|\/undo)?$/.exec(path);
  if (match) {
    const [, id, action = ''] = match;
    if (req.method === (action ? 'POST' : 'GET')) {
      const record = games.get(id);
      if (!record) throw new HttpError(404, 'Unknown game');
      games.delete(id); // put it back at the end: a Map keeps the order of insertion
      games.set(id, record);
      if (action === '/move') {
        const uci = parseBody(text)?.move;
        const san = typeof uci === 'string' ? record.game.san(uci) : null;
        if (san === null) throw new HttpError(422, 'Illegal or missing move');
        record.game.move(uci);
        record.history.push(san);
      } else if (action === '/undo') {
        if (!record.game.undo()) throw new HttpError(409, 'Nothing to undo');
        record.history.pop();
      }
      return sendJson(res, 200, stateOf(record));
    }
  }

  if (req.method === 'GET' && path !== '/api' && !path.startsWith('/api/')) return serveStatic(res, path);
  throw new HttpError(404, 'Not found');
}

export function startServer(port) {
  const games = new Map();
  const server = createServer((req, res) => {
    handle(games, req, res).catch((error) => {
      if (error instanceof HttpError) return sendJson(res, error.code, { error: error.message });
      console.error('Request failed:', error);
      return sendJson(res, 500, { error: 'Server error' });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const server = await startServer(Number(process.env.PORT || 3000));
    console.log(`Chess: http://localhost:${server.address().port}`);
  } catch (error) {
    console.error(`Cannot start: ${error.message}`);
    process.exitCode = 1;
  }
}
