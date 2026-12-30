// HTTP backend: the JSON game API and the static files of public/.

import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createGame } from './game.js';

const MAX_BODY = 10 * 1024;
const PUBLIC_DIR = fileURLToPath(new URL('../public/', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, type, body) {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

const sendJson = (res, status, value) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(value));

// Resolves with the whole body, or rejects with 413 as soon as it is too large.
// The rest of a too large body is read and thrown away so the client gets the reply.
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        chunks.length = 0;
        reject(new HttpError(413, 'Request body is too large'));
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// An empty body counts as {}.
function parseJson(text) {
  if (text.trim() === '') return {};
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Body is not valid JSON');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'Body must be a JSON object');
  }
  return value;
}

function stateOf({ id, game, history }) {
  const fen = game.fen();
  return { id, fen, turn: fen.split(' ')[1], status: game.status(), moves: game.moves(), history };
}

function newRecord({ fen }) {
  try {
    return { id: randomUUID(), game: createGame(fen), history: [] };
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}

function handleApi(games, method, pathname, body, res) {
  if (pathname === '/api/games' && method === 'POST') {
    const record = newRecord(parseJson(body));
    games.set(record.id, record);
    return sendJson(res, 201, stateOf(record));
  }

  const match = /^\/api\/games\/([^/]+)(\/move|\/undo)?$/.exec(pathname);
  const action = match?.[2] ?? '';
  if (!match || method !== (action ? 'POST' : 'GET')) throw new HttpError(404, 'Not found');
  const record = games.get(match[1]);
  if (!record) throw new HttpError(404, 'Unknown game');

  if (action === '/move') {
    const { move } = parseJson(body);
    const san = typeof move === 'string' ? record.game.san(move) : null;
    if (san === null) throw new HttpError(422, 'Illegal or missing move');
    record.game.move(move);
    record.history.push(san);
  } else if (action === '/undo') {
    if (!record.game.undo()) throw new HttpError(409, 'Nothing to undo');
    record.history.pop();
  }
  return sendJson(res, 200, stateOf(record));
}

const isInside = (dir, file) => {
  const relative = path.relative(dir, file);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

async function serveStatic(pathname, res) {
  const notFound = new HttpError(404, 'Not found');
  let name;
  try {
    name = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  } catch {
    throw notFound;
  }
  // Backslashes and colons have special meanings in Windows paths.
  if (/[\0\\:]/.test(name)) throw notFound;
  const file = path.join(PUBLIC_DIR, name);
  if (!isInside(PUBLIC_DIR, file)) throw notFound;
  let content;
  try {
    // A link inside public/ must not lead out of it.
    const real = await realpath(file);
    if (!isInside(await realpath(PUBLIC_DIR), real)) throw notFound;
    content = await readFile(real);
  } catch {
    throw notFound;
  }
  send(res, 200, TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream', content);
}

async function handle(games, req, res) {
  const body = await readBody(req);
  const pathname = req.url.split('?')[0];
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    handleApi(games, req.method, pathname, body, res);
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    await serveStatic(pathname, res);
  } else {
    throw new HttpError(404, 'Not found');
  }
}

export function startServer(port) {
  const games = new Map();
  const server = createServer((req, res) => {
    handle(games, req, res).catch((error) => {
      if (res.headersSent || res.destroyed) return res.destroy();
      if (!(error instanceof HttpError)) console.error(error);
      const status = error instanceof HttpError ? error.status : 500;
      sendJson(res, status, { error: status === 500 ? 'Server error' : error.message });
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

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer(Number(process.env.PORT || 3000)).then(
    (server) => console.log(`Chess is running on http://localhost:${server.address().port}`),
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}
