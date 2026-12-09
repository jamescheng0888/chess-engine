# Quiet Square

A browser chess app with three play modes: adjustable-strength bot, adaptive play, and a player profile built from public games or PGN. Chess.js enforces legal moves. A Stockfish WebAssembly worker handles bot play, with a small local search as a fallback.

## Run locally

From this directory, run the launcher:

```bat
run.bat
```

Or start the static file server directly with Java 17 or newer:

```powershell
java --add-modules jdk.httpserver ChessServer.java
```

Open <http://localhost:8000> in a modern, cross-origin-isolated browser. The first game downloads Stockfish's approximately 132 MB NNUE network; subsequent visits can use the browser cache. The app also loads JavaScript and fonts from CDNs, so internet access is required. The player-profile tab reads all available public Chess.com monthly archives or the complete public Lichess game export, plus platform ratings, and analyzes matching standard-chess games locally in batches. A complete public FIDE game-history API is not available here, so FIDE profiles require a PGN containing the entered player's name. Profile analysis runs locally in the browser, and the profile tab has the same time-control choices as standard play.

## Deploy on Render

Create a new Render Web Service using the Docker runtime and this directory as its root directory. Render will detect the included `Dockerfile`; leave the build and start commands blank so Docker uses its defaults. The server listens on `0.0.0.0` and uses Render's `PORT` environment variable (or port 8000 locally). If this project is inside a larger repository, set the Render service's Root Directory to `ChessProject`. Keep the `stockfish` folder alongside the Dockerfile.

## Scope and limitations

The bundled `sf_dev` artifact from `@lichess-org/stockfish-web` 0.6.1 is Stockfish's `stockfish-dev-20261121-1c6f497a` development build from the Stockfish 20 development cycle, not an official final Stockfish 20 release. Ratings 400–1319 interpolate Stockfish's Skill Level; ratings 1320–2999 use UCI Elo limits. Both ranges select among several engine candidates with rating-scaled error/noise, decreasing toward 3000, rather than injecting arbitrary illegal-to-the-position random blunders. From 3000–3599 move selection becomes deterministic and UCI Elo rises from 3000 to Stockfish's 3190 limit; 3600 removes the limit for the build's maximum strength. Clear winning positions filter out searched drawing alternatives when a winning candidate is available, but a weakened/search-limited engine cannot find every win a human of its nominal FIDE rating might find. These ratings and human-like error patterns are approximations, not calibration against a FIDE player-move dataset. The search budget also rises with the selected rating and is capped at 1.95 seconds (and reduced when a clock is running). Universal, tactical, positional, and defensive styles keep the same rating settings; the non-universal styles add a small preference when choosing between top engine candidates.

Player profiles identify the named player in each PGN, aggregate all available public Chess.com monthly archives or the complete Lichess game export in batches, and skip/report unreadable or unsupported PGNs. They derive phase-specific opening, middlegame, and endgame behavior, repeated opening choices, captures/checks, development, sacrifices, and opening pawn offers (a gambit heuristic), then apply those tendencies to Stockfish move selection. The selected universal, tactical, positional, or defensive style supplements the measured player profile. The suggested bot rating is 100 points above the selected clock category's platform rating, or the PGN rating when available; the target remains editable and is capped at 3600. FIDE does not expose a complete public player-game archive through a supported API, so FIDE profiles require a PGN. These features are local heuristics, not engine-evaluated annotations or trained replicas, and the bot is not guaranteed to win or reproduce a specific player.

Adaptive mode asks for the user's estimated rating, waits for Stockfish before making moves, avoids random blunders, and biases engine choices toward tendencies observed in the current game. It adjusts its estimate of the player's strength using evaluation swings from consecutive positions. Its rating edge starts at +100, reaches +300 over the first 12 player moves, then grows as the game continues, up to Stockfish's 3600 ceiling; strong play can raise the estimated player level and the next search strength immediately. The selected universal, tactical, positional, or defensive focus remains active. If Stockfish cannot start, the local search is used as a fallback. Adaptive evaluation is a noisy in-game estimate, not a measured FIDE rating. No engine can guarantee a win against every opponent under standard chess rules; draws and sufficiently strong play remain possible. Strength settings do not depend on the selected clock; remaining clock time only limits search when needed to avoid flagging. Ratings are strength approximations, not measured FIDE calibrations. The evaluation bar is a material estimate rather than a full engine evaluation.

The `stockfish/sf_dev.js` and `.wasm` files are the unmodified `sf_dev` artifacts from `@lichess-org/stockfish-web` 0.6.1. They are served locally because Stockfish's threaded WebAssembly build creates same-origin workers. The package is AGPL-3.0-or-later; see its <https://github.com/lichess-org/stockfish-web/blob/v0.6.1/LICENSE>. Stockfish itself is GPL-3.0-or-later; see <https://github.com/official-stockfish/Stockfish/blob/master/Copying.txt>. Its Stockfish 20-cycle source revision is <https://github.com/official-stockfish/Stockfish/commit/1c6f497afc176044b2feca9ce74a7bdce9e7e0cb>, and the matching NNUE network is hosted by <https://github.com/official-stockfish/networks>.
