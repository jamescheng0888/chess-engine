importScripts("https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js");

const VALUES = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

function evaluate(game, style) {
  const board = game.board();
  let score = 0;
  let bishops = { w: 0, b: 0 };
  const kings = {};
  for (let rank = 0; rank < 8; rank++) {
    for (let file = 0; file < 8; file++) {
      const piece = board[rank][file];
      if (!piece) continue;
      const sign = piece.color === "w" ? 1 : -1;
      const advance = piece.color === "w" ? 6 - rank : rank - 1;
      let positional = 0;
      if (piece.type === "p") positional = advance * 7 + (file > 1 && file < 6 ? 4 : 0);
      if (piece.type === "n" || piece.type === "b") positional = (3.5 - Math.abs(3.5 - file) + 3.5 - Math.abs(3.5 - rank)) * 7;
      if (piece.type === "r") positional = advance * 2;
      if (piece.type === "q") positional = (3.5 - Math.abs(3.5 - file) + 3.5 - Math.abs(3.5 - rank)) * 2;
      if (piece.type === "b") bishops[piece.color]++;
      if (piece.type === "k") kings[piece.color] = { rank, file };
      score += sign * (VALUES[piece.type] + positional);
    }
  }
  if (bishops.w > 1) score += 25;
  if (bishops.b > 1) score -= 25;
  if (game.in_check()) score += game.turn() === "w" ? -12 : 12;
  for (const color of ["w", "b"]) {
    const king = kings[color];
    if (!king) continue;
    const sign = color === "w" ? 1 : -1;
    let shelter = 0;
    const forward = color === "w" ? -1 : 1;
    for (let df = -1; df <= 1; df++) {
      const rank = king.rank + forward;
      const file = king.file + df;
      if (rank >= 0 && rank < 8 && file >= 0 && file < 8 && board[rank][file] && board[rank][file].type === "p" && board[rank][file].color === color) shelter++;
    }
    const kingSafetyWeight = style === "defensive" ? 10 : 4;
    score += sign * shelter * kingSafetyWeight;
    if (style === "defensive" && (king.file < 2 || king.file > 5)) score += sign * 12;
  }
  if (style === "positional") {
    for (let rank = 2; rank < 6; rank++) for (let file = 2; file < 6; file++) {
      const piece = board[rank][file];
      if (piece && (piece.type === "n" || piece.type === "b" || piece.type === "p")) score += piece.color === "w" ? 6 : -6;
    }
  }
  return game.turn() === "w" ? score : -score;
}

function orderedMoves(game, style) {
  return game.moves({ verbose: true }).sort((a, b) => {
    const forcingWeight = style === "tactical" ? 85 : 30;
    const tradeWeight = style === "tactical" ? 14 : 10;
    const safety = move => {
      if (style !== "defensive") return 0;
      if (move.flags.includes("k") || move.flags.includes("q")) return 45;
      if (move.piece === "k") return -18;
      return 0;
    };
    const score = move =>
      (move.captured ? VALUES[move.captured] * tradeWeight - VALUES[move.piece] : 0) +
      (move.promotion ? VALUES[move.promotion] : 0) +
      (move.san.includes("+") ? forcingWeight : 0) + safety(move);
    const aScore = score(a);
    const bScore = score(b);
    return bScore - aScore;
  });
}

function negamax(game, depth, alpha, beta, startedAt, budget, style) {
  if (Date.now() - startedAt >= budget) throw new Error("search-time");
  if (depth <= 0 || game.game_over()) return evaluate(game, style);
  let best = -Infinity;
  const moves = orderedMoves(game, style);
  for (const move of moves) {
    game.move({ from: move.from, to: move.to, promotion: move.promotion });
    const score = -negamax(game, depth - 1, -beta, -alpha, startedAt, budget, style);
    game.undo();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

function weightedChoice(scored, temperature) {
  if (temperature < 1 || scored.length < 2) return scored[0];
  const weights = scored.map(item => Math.exp(clamp((item.score - scored[0].score) / temperature, -24, 0)));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let pick = Math.random() * total;
  for (let i = 0; i < scored.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return scored[i];
  }
  return scored[0];
}

function positionPhase(fen) {
  const fields = String(fen || "").split(" ");
  const fullmove = Number(fields[5]) || 1;
  if (fullmove <= 12) return "opening";
  const placement = fields[0] || "";
  let queens = 0;
  let material = 0;
  for (const piece of placement) {
    if (piece === "q" || piece === "Q") {
      queens++;
      material += 4;
    } else if (piece === "r" || piece === "R") material += 2;
    else if (piece === "b" || piece === "B" || piece === "n" || piece === "N") material++;
  }
  return queens === 0 || material <= 8 ? "endgame" : "middlegame";
}

function moveLossLimit(rating) {
  if (rating > 1500) {
    return 55 - 43 * Math.min(1, (rating - 1500) / 1500);
  }
  return 45 + 10 * clamp((rating - 400) / 1100, 0, 1);
}

function humanPhaseBias(move, rating, phase, fen) {
  const progress = clamp((2900 - rating) / 2500, 0, 1);
  if (!progress) return 0;
  const fullmove = Number(String(fen || "").split(" ")[5]) || 1;
  let bias = 0;
  if (phase === "opening") {
    const homeRank = move.color === "w" ? "1" : "8";
    const pawnRank = move.color === "w" ? "2" : "7";
    if (["n", "b"].includes(move.piece) && move.from[1] === homeRank) bias += 10;
    if (move.piece === "p" && move.from[1] === pawnRank && ["c", "d", "e", "f"].includes(move.to[0])) bias += 7;
    if (move.flags && /[kq]/.test(move.flags)) bias += 8;
    if (move.piece === "q" && fullmove <= 8) bias -= 8;
    if (move.piece === "k" && !(move.flags && /[kq]/.test(move.flags))) bias -= 10;
  } else if (phase === "middlegame") {
    if (/[+#]/.test(move.san || "")) bias += 8;
    if (move.captured) bias += 5;
  } else {
    if (move.piece === "k") bias += 8;
    if (move.piece === "p") bias += 4;
    if (move.promotion) bias += 12;
  }
  return bias * progress;
}

function profileMoveBias(move, profile, fen, phase, rating) {
  if (!profile) return 0;
  const phaseProfile = profile.phases && profile.phases[phase];
  const features = phaseProfile && phaseProfile.moves ? phaseProfile : profile;
  const strengthScale = rating >= 2900 ? 0.45 : rating >= 2200 ? 0.75 : 1;
  const confidence = clamp((Number(profile.sampleGames) || 1) / 12, 0.25, 1);
  let bias = 0;
  let openingBias = 0;
  if (/[+#]/.test(move.san || "")) bias += (Number(features.checkRate) || 0) * 80;
  if (move.captured) bias += (Number(features.captureRate) || 0) * 45;
  if (["d4", "e4", "d5", "e5"].includes(move.to)) bias += (Number(features.centralRate) || 0) * 50;
  if (move.flags && /[kq]/.test(move.flags)) bias += (Number(features.castleRate) || 0) * 65;
  if (move.piece === "k") bias += (Number(features.kingMoveRate) || 0) * 30;
  if (move.piece === "p") bias += (Number(features.pawnRate) || 0) * 20;
  if (move.promotion) bias += (Number(features.promotionRate) || 0) * 100;
  if (phase === "opening" && ["n", "b"].includes(move.piece) &&
      move.from[1] === (move.color === "w" ? "1" : "8")) {
    bias += (Number(features.developmentRate) || 0) * 100;
  }
  if (phase === "opening" && move.piece === "p" && !move.captured) {
    bias += (Number(features.gambitRate) || 0) * 180;
  }

  if (phase === "opening" && profile.openingMoves) {
    const key = String(fen || "").split(" ").slice(0, 4).join(" ");
    const choices = profile.openingMoves[key] || [];
    const uci = `${move.from}${move.to}${move.promotion || ""}`;
    const choice = choices.find((entry) => entry.move === uci);
    if (choice) {
      const total = choices.reduce((sum, entry) => sum + (Number(entry.count) || 0), 0);
      const selectionTemperature = Math.max(2, 340 * Math.pow((3600 - rating) / 3200, 1.7));
      const openingScale = rating >= 2900 ? 0.7 : 1.2;
      openingBias = Math.min(3000, selectionTemperature * 4 + 60) *
        (choice.count / Math.max(1, total)) * openingScale;
    }
  }
  const preference = (bias * strengthScale + openingBias) * confidence;
  const maximumBias = rating >= 3000
    ? 20 * ((3600 - rating) / 600)
    : 80;
  return clamp(preference, 0, maximumBias);
}

self.onmessage = event => {
  const { searchId, fen, rating, style, mode, profile, adaptiveProfile, timeMs } = event.data;
  try {
    const game = new Chess(fen);
    const startedAt = Date.now();
    const ratingProgress = clamp((rating - 400) / 3200, 0, 1);
    const ratingBudget = Math.round(80 + Math.pow(ratingProgress, 1.55) * 1870);
    const budget = Math.min(1950, Math.max(80, Math.min(ratingBudget, Number(timeMs) || 1950)));
    const humanNoiseProgress = clamp((2900 - rating) / 2500, 0, 1);
    const phase = positionPhase(fen);
    const phaseVariance = phase === "opening" ? 0.75 : phase === "endgame" ? 0.6 : 1;
    const temperature = mode === "adaptive" || rating >= 3600
      ? 0
      : 28 * Math.pow(humanNoiseProgress, 1.5) * phaseVariance;
    const moveProfile = mode === "adaptive" ? adaptiveProfile : profile;
    let best = null;
    let completedDepth = 0;
    const rootMoves = orderedMoves(game, style);
    for (let depth = 1; depth <= 12; depth++) {
      const scored = [];
      try {
        for (const move of rootMoves) {
          if (Date.now() - startedAt >= budget) throw new Error("search-time");
          game.move({ from: move.from, to: move.to, promotion: move.promotion });
          const score = -negamax(game, depth - 1, -Infinity, Infinity, startedAt, budget, style);
          game.undo();
          scored.push({ move, score });
        }
      } catch (error) {
        while (game.history().length > 0) game.undo();
        if (error.message !== "search-time") throw error;
        break;
      }
      for (const item of scored) {
        item.evaluation = item.score;
        item.score += profileMoveBias(item.move, moveProfile, fen, phase, rating);
        if (mode !== "profile" && mode !== "adaptive") {
          item.score += humanPhaseBias(item.move, rating, phase, fen);
        }
      }
      scored.sort((a, b) => b.score - a.score);
      if (style === "tactical") {
        for (const item of scored) {
          if (item.move.san.includes("+")) item.score += 12;
          if (item.move.captured) item.score += 4;
        }
        scored.sort((a, b) => b.score - a.score);
      }
      best = scored;
      completedDepth = depth;
      if (Date.now() - startedAt >= budget || depth >= 9) break;
    }
    if (!best || !best.length) best = rootMoves.map(move => ({ move, score: 0 }));
    const bestEngineScore = Math.max(...best.map(item => item.evaluation ?? item.score));
    const maximumLoss = moveLossLimit(rating);
    const nearTop = best.filter(
      item => bestEngineScore - (item.evaluation ?? item.score) <= maximumLoss
    );
    const choice = weightedChoice(nearTop.length ? nearTop : best, temperature);
    const bestMove = { from: choice.move.from, to: choice.move.to };
    if (choice.move.promotion) bestMove.promotion = choice.move.promotion;
    self.postMessage({
      searchId,
      fen,
      move: bestMove,
      depth: completedDepth,
      elapsed: Date.now() - startedAt,
      evaluation: choice.evaluation
    });
  } catch (error) {
    self.postMessage({ searchId, error: error.message || "Engine search failed." });
  }
};

self.postMessage({ ready: true });
