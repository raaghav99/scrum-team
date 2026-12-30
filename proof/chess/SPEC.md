# Chess game (Node ES modules, no dependencies, no network)

Several files under src/ (at least: FEN/board, move generation, game rules, SAN, game object,
terminal UI src/cli.js). package.json with "type": "module".

src/index.js exports createGame(fen?) (default: start position). Invalid FEN throws Error.
The returned object:
- fen(): current FEN, all six fields. The en passant field is set after every double pawn push.
- moves(): array of legal moves as UCI strings ("e2e4", "e1g1" for castling, "e7e8q"). [] once the game is over.
- move(uci): plays it and returns true; if not legal returns false and changes nothing.
- san(uci): standard algebraic notation of a legal move in the current position, without playing it
  (e4, exd5, Nbd2, R1a3, Qh4e1, O-O, O-O-O, e8=Q+, Qh4#). Returns null for an illegal move.
- undo(): takes back the last move; returns false if there is none.
- status(): 'checkmate' | 'stalemate' | 'draw-material' | 'draw-repetition' | 'draw-fifty' | 'playing',
  decided in that order.

Rules: full FIDE movement, castling, en passant, all four promotions.
draw-fifty: 100 half-moves without pawn move or capture.
draw-repetition: the same position three times (same pieces, side to move, castling rights, and
the same legal en passant possibility).
draw-material: K v K, K+B v K, K+N v K, or only bishops besides the kings, all on one square colour.

## Backend: src/server.js (node:http only)
src/server.js exports startServer(port) -> Promise of the listening http.Server (port 0 = any free port).
`node src/server.js` listens on PORT or 3000. Games live in memory. Bodies and replies are JSON.
State = { id, fen, turn: 'w'|'b', status, moves: [legal UCI], history: [SAN of played moves] }
- POST /api/games  body {} or {fen}      -> 201 State; invalid FEN or invalid JSON -> 400 {error}
- GET  /api/games/:id                    -> 200 State; unknown id -> 404 {error}
- POST /api/games/:id/move {move:"e2e4"} -> 200 State; illegal or missing move -> 422 {error}, game unchanged;
  invalid JSON -> 400; unknown id -> 404
- POST /api/games/:id/undo               -> 200 State; nothing to undo -> 409 {error}
- Request body over 10 KB -> 413. Unknown path -> 404. A bad request never stops the server.
- GET / and other static files come from public/. Nothing outside public/ can ever be read.

## Frontend: public/index.html, public/app.js, public/style.css (no libraries, no outside requests)
The browser page plays through the backend only (no chess rules in the browser).
- 64 squares, each with data-square="a1".."h8"; white at the bottom; a square with a piece has
  data-piece = the FEN letter (e.g. "P", "k").
- Click a piece then a target square to move. Legal targets get class "target".
- Promotion: a chooser with buttons data-promo="q","r","b","n".
- #status shows whose turn or the result; #moves lists the SAN history; buttons #new and #undo.
- Usable on a 360 px wide screen. A server error is shown to the user.
