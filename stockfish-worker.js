import createStockfish from "./stockfish/sf_dev.js";

const ENGINE_BASE = new URL("./stockfish/", self.location.href);
const NNUE_BASE = "https://media.githubusercontent.com/media/official-stockfish/networks/refs/heads/master/";

let engine;
let engineName = "Stockfish development build";
let activeSearch = null;
let queuedSearch = null;
const lineWaiters = [];
let configuredOptions = "";
let initializationStage = "Starting Stockfish";

function postError(error) {
  const message = error instanceof Error ? error.message : String(error);
  self.postMessage({ error: true, message });
}

function onEngineLine(rawLine) {
  const line = String(rawLine).trim();
  if (!line) return;

  const nameMatch = line.match(/^id name (.+)$/i);
  if (nameMatch) engineName = nameMatch[1];

  for (let index = lineWaiters.length - 1; index >= 0; index -= 1) {
    const waiter = lineWaiters[index];
    if (waiter.matches(line)) {
      lineWaiters.splice(index, 1);
      clearTimeout(waiter.timeout);
      waiter.resolve(line);
    }
  }

  if (!activeSearch) return;
  const info = line.match(/\binfo\b/);
  if (info) recordSearchInfo(line);
  const bestMove = line.match(/\bbestmove\s+(\S+)/);
  if (bestMove) finishSearch(bestMove[1]);
}

function waitForLine(matches, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const waiter = {
      matches,
      resolve,
      timeout: setTimeout(() => {
        const index = lineWaiters.indexOf(waiter);
        if (index >= 0) lineWaiters.splice(index, 1);
        reject(new Error("Stockfish did not respond to its UCI handshake."));
      }, timeoutMs)
    };
    lineWaiters.push(waiter);
  });
}

async function loadNetwork(filename) {
  const url = new URL(encodeURIComponent(filename), NNUE_BASE);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 180000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "force-cache" });
    if (!response.ok) throw new Error(`Could not download the Stockfish NNUE network (${response.status}).`);

    const total = Number(response.headers.get("content-length")) || 0;
    const hasKnownLength = Number.isSafeInteger(total) && total > 0 && total <= 256 * 1024 * 1024;
    const canStreamToBuffer = response.body && typeof response.body.getReader === "function" && hasKnownLength;
    if (!canStreamToBuffer) {
      self.postMessage({ progress: true, loaded: 0, total: 0 });
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (!bytes.byteLength) throw new Error("The Stockfish NNUE download was empty.");
      if (hasKnownLength && bytes.byteLength !== total) {
        throw new Error(`The Stockfish NNUE download was incomplete (${bytes.byteLength} of ${total} bytes).`);
      }
      self.postMessage({ progress: true, loaded: bytes.byteLength, total: bytes.byteLength });
      return bytes;
    }

    const bytes = new Uint8Array(total);
    const reader = response.body.getReader();
    let loaded = 0;
    let lastUpdate = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (loaded + value.byteLength > total) {
        controller.abort();
        throw new Error(`The Stockfish NNUE download exceeded its expected size (${total} bytes).`);
      }
      bytes.set(value, loaded);
      loaded += value.byteLength;
      const now = Date.now();
      if (now - lastUpdate > 250 || loaded === total) {
        self.postMessage({ progress: true, loaded, total });
        lastUpdate = now;
      }
    }

    if (loaded !== total) {
      throw new Error(`The Stockfish NNUE download was incomplete (${loaded} of ${total} bytes).`);
    }
    return bytes;
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyNetwork(filename, network) {
  const expected = filename.match(/^nn-([0-9a-f]{12})\.nnue$/i);
  if (!expected || !crypto.subtle) throw new Error("Cannot verify the Stockfish NNUE network in this browser.");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", network));
  const actual = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 12);
  if (actual !== expected[1]) throw new Error("The downloaded Stockfish NNUE network failed its checksum.");
}

async function initialize() {
  initializationStage = "Starting Stockfish WebAssembly";
  engine = await createStockfish({
    locateFile: (path) => new URL(path, ENGINE_BASE).href,
    listen: onEngineLine,
    onError: (message) => {
      if (!self.closed) {
        postError(initializationStage === "Stockfish ready"
          ? message
          : `${initializationStage}: ${message}`);
      }
    }
  });

  initializationStage = "Starting Stockfish UCI";
  const uciReady = waitForLine((line) => line === "uciok");
  engine.uci("uci");
  await uciReady;

  const networkName = engine.getRecommendedNnue(0);
  if (!networkName) throw new Error("Stockfish did not provide a recommended NNUE network.");
  initializationStage = "Downloading Stockfish NNUE";
  let network = await loadNetwork(networkName);
  try {
    initializationStage = "Verifying Stockfish NNUE";
    await verifyNetwork(networkName, network);
    initializationStage = "Installing Stockfish NNUE";
    engine.setNnueBuffer(network, 0);
  } finally {
    network = null;
  }

  initializationStage = "Finishing Stockfish initialization";
  const networkReady = waitForLine((line) => line === "readyok");
  engine.uci("isready");
  await networkReady;

  initializationStage = "Stockfish ready";
  self.postMessage({ ready: true, engineName, networkName });
}

function waitUntilReady() {
  const promise = waitForLine((line) => line === "readyok");
  engine.uci("isready");
  return promise;
}

async function configureSearch(request) {
  const rating = Math.max(400, Math.min(3600, Number(request.rating) || 400));
  const mirror = request.mode === "profile";
  const strengthLimited = rating < 3600;
  const elo = rating < 2900
    ? 1320 + ((rating - 400) / 2500) * 1660
    : rating < 3000
      ? 3000 + ((rating - 2900) / 100) * 100
      : 3100 + ((rating - 3000) / 600) * 90;
  const skill = rating < 1320
    ? Math.round(((rating - 400) / 920) * 20)
    : 20;
  const threads = Math.max(1, Math.min(2, Number(navigator.hardwareConcurrency) || 2));
  const ratingMultiPv = rating < 900 ? 4 : rating < 1500 ? 3 : 2;
  const maximumLines = Math.max(1, Math.min(8, (request.legalMoves || []).length || 1));
  const profileMultiPv = mirror
    ? Math.min(maximumLines, 4)
    : 1;
  const multiPv = rating === 3600 && !mirror
    ? 1
    : Math.min(
      maximumLines,
      Math.max(ratingMultiPv, request.mode === "adaptive" ? 2 : 1, request.style === "universal" ? 1 : 2, profileMultiPv)
    );
  const options = [
    ["Threads", threads],
    ["Hash", 32],
    ["UCI_LimitStrength", strengthLimited],
    ...(strengthLimited ? [["UCI_Elo", Math.max(1320, Math.min(3190, Math.round(elo)))]] : []),
    ["Skill Level", skill],
    ["MultiPV", multiPv]
  ];
  const configKey = JSON.stringify(options);
  if (configKey === configuredOptions) return;
  for (const [name, value] of options) {
    engine.uci(`setoption name ${name} value ${value}`);
  }
  await waitUntilReady();
  configuredOptions = configKey;
}

function recordSearchInfo(line) {
  const depthMatch = line.match(/\bdepth\s+(\d+)/);
  const multipvMatch = line.match(/\bmultipv\s+(\d+)/);
  const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/);
  const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][nbrq]?)/i);
  if (!depthMatch || !scoreMatch) return;

  const depth = Number(depthMatch[1]);
  const multipv = Number(multipvMatch ? multipvMatch[1] : 1);
  const scoreValue = Number(scoreMatch[2]);
  const score = scoreMatch[1] === "mate"
    ? Math.sign(scoreValue) * (100000 - Math.min(99999, Math.abs(scoreValue)))
    : scoreValue;
  if (pvMatch) {
    const move = pvMatch[1].toLowerCase();
    const previous = activeSearch.lines.get(move);
    if (!previous || depth >= previous.depth) {
      activeSearch.lines.set(move, { move, depth, multipv, score });
    }
  }

  const isBoundedScore = /\b(?:lowerbound|upperbound)\b/i.test(line);
  if (multipv === 1 && depth > activeSearch.evaluationDepth && !isBoundedScore) {
    const whiteSign = activeSearch.fen.split(/\s+/)[1] === "w" ? 1 : -1;
    const whiteMate = scoreMatch[1] === "mate" ? scoreValue * whiteSign : null;
    const whiteScoreCp = score * whiteSign;
    activeSearch.evaluationDepth = depth;
    activeSearch.latestWhiteScoreCp = whiteScoreCp;
    activeSearch.latestWhiteMate = whiteMate;
    self.postMessage({
      evaluationUpdate: true,
      searchId: activeSearch.searchId,
      fen: activeSearch.fen,
      depth,
      whiteScoreCp,
      whiteMate
    });
  }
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
  return 45 + 10 * Math.max(0, Math.min(1, (rating - 400) / 1100));
}

function humanPhaseBias(move, rating, phase, fen) {
  const progress = Math.max(0, Math.min(1, (2900 - rating) / 2500));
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

function styleMoveBias(move, style, rating) {
  const scale = rating >= 3000 ? 0.15 : rating >= 2200 ? 0.75 : 1;
  if (style === "tactical") {
    return (/[+#]/.test(move.san || "") ? 24 : 0) * scale +
      (move.flags && /[ce]/.test(move.flags) ? 12 : 0) * scale;
  }
  if (style === "defensive") {
    return ((move.flags && /[kq]/.test(move.flags) ? 16 : 0) -
      (move.piece === "k" ? 8 : 0)) * scale;
  }
  if (style === "positional" && ["d4", "e4", "d5", "e5"].includes(move.to)) return 10 * scale;
  return 0;
}

function profileMoveBias(move, uci, search, phase) {
  const profile = search.mode === "adaptive" ? search.adaptiveProfile : search.profile;
  if (!profile) return 0;
  const isMirrorProfile = search.mode === "profile";
  const phaseProfile = profile.phases && profile.phases[phase];
  const features = phaseProfile && phaseProfile.moves ? phaseProfile : profile;
  const rating = Math.max(400, Math.min(3600, Number(search.rating) || 400));
  const strengthScale = rating >= 2900 ? 0.45 : rating >= 2200 ? 0.75 : 1;
  const confidence = Math.max(0.25, Math.min(1, (Number(profile.sampleGames) || 1) / 12));
  let bias = 0;
  let repertoireBias = 0;
  if (/[+#]/.test(move.san || "")) bias += (Number(features.checkRate) || 0) * 80;
  if (move.captured) bias += (Number(features.captureRate) || 0) * 45;
  if (["d4", "e4", "d5", "e5"].includes(move.to)) bias += (Number(features.centralRate) || 0) * 50;
  if (move.flags && /[kq]/.test(move.flags)) bias += (Number(features.castleRate) || 0) * 65;
  if (move.piece === "k") bias += (Number(features.kingMoveRate) || 0) * 30;
  if (move.piece === "p") bias += (Number(features.pawnRate) || 0) * 20;
  if (move.promotion) bias += (Number(features.promotionRate) || 0) * 100;
  const pieceMoveRate = Number(features.pieceMoveRates && features.pieceMoveRates[move.piece]) || 0;
  bias += pieceMoveRate * 35;
  const isForwardMove = move.color === "w"
    ? Number(move.to[1]) > Number(move.from[1])
    : Number(move.to[1]) < Number(move.from[1]);
  if (isForwardMove) bias += (Number(features.forwardRate) || 0) * 30;
  if (phase === "opening" && ["n", "b"].includes(move.piece) &&
      move.from[1] === (move.color === "w" ? "1" : "8")) {
    bias += (Number(features.developmentRate) || 0) * 100;
  }
  if (phase === "opening" && move.piece === "p" && !move.captured) {
    bias += (Number(features.gambitRate) || 0) * 180;
  }

  if (profile.positionMoves || (phase === "opening" && profile.openingMoves)) {
    const key = String(search.fen || "").split(" ").slice(0, 4).join(" ");
    const choices = profile.positionMoves && profile.positionMoves[key] ||
      (phase === "opening" && profile.openingMoves && profile.openingMoves[key]) || [];
    const choice = choices.find((entry) => entry.move === uci);
    if (choice) {
      const total = choices.reduce((sum, entry) => sum + (Number(entry.count) || 0), 0);
      const positionScale = phase === "opening" ? 1.1 : 1;
      const moveShare = Number(choice.count) / Math.max(1, total);
      repertoireBias = Math.min(300, 70 + 180 * Math.sqrt(moveShare)) * positionScale;
    }
  }
  if (isMirrorProfile) {
    const tacticalRate = Math.max(0, Math.min(1, Number(features.tacticalRate) || 0));
    const isForcingMove = Boolean(
      move.captured || move.promotion || /[+#]/.test(move.san || "")
    );
    if (isForcingMove) bias += 4 + tacticalRate * 8;
    if (phase !== "opening" && isForwardMove) bias += 3;
    if (phase === "endgame" && move.piece === "k" &&
        ["d4", "e4", "d5", "e5"].includes(move.to)) bias += 5;
  }
  const preference = (bias * strengthScale + repertoireBias) * confidence;
  const profileBiasLimit = rating >= 3000
    ? 80 * ((3600 - rating) / 600)
    : 180 - 100 * Math.max(0, Math.min(1, (rating - 400) / 2600));
  const maximumBias = isMirrorProfile
    ? profileBiasLimit
    : rating >= 3000 ? 20 * ((3600 - rating) / 600) : 80;
  return Math.max(0, Math.min(maximumBias, preference));
}

function chooseMove(search, fallbackMove) {
  const legalByUci = new Map(search.legalMoves.map((move) => [
    `${move.from}${move.to}${move.promotion || ""}`,
    move
  ]));
  const deepest = Math.max(0, ...Array.from(search.lines.values(), (line) => line.depth));
  const candidates = Array.from(search.lines.values())
    .filter((line) => line.depth === deepest && legalByUci.has(line.move))
    .map((line) => ({ ...line, legalMove: legalByUci.get(line.move) }));
  if (search.mode === "profile" && search.profile && search.profile.openingMoves) {
    const key = String(search.fen || "").split(" ").slice(0, 4).join(" ");
    const recorded = (search.profile.openingMoves[key] || [])
      .filter((entry) => legalByUci.has(entry.move))
      .map((entry) => ({
        ...entry,
        line: candidates.find((candidate) => candidate.move === entry.move)
      }))
      .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0) ||
        (b.line ? b.line.score : -Infinity) - (a.line ? a.line.score : -Infinity));
    if (recorded.length) {
      return {
        move: legalByUci.get(recorded[0].move),
        evaluation: recorded[0].line ? recorded[0].line.score : null
      };
    }
  }
  if (candidates.length === 0) {
    return { move: legalByUci.get(fallbackMove) || search.legalMoves[0], evaluation: null };
  }
  const rating = Math.max(400, Math.min(3600, Number(search.rating) || 400));
  if (search.mode === "profile") {
    const baseline = candidates.find(candidate => candidate.move === fallbackMove);
    if (!baseline) {
      return { move: legalByUci.get(fallbackMove) || candidates[0].legalMove, evaluation: null };
    }
    const best = candidates.reduce((a, b) => b.score > a.score ? b : a);
    const tacticalRescue = best.score - baseline.score >= 100 ||
      ((Math.abs(best.score) >= 90000 || Math.abs(baseline.score) >= 90000) && best.score > baseline.score);
    const ceiling = tacticalRescue
      ? best.score
      : Math.min(best.score, baseline.score + Math.max(6, Math.min(18, Math.round(moveLossLimit(rating) * 0.35))));
    const floor = tacticalRescue
      ? best.score - (Math.abs(best.score) >= 90000 ? 0 : 10)
      : baseline.score;
    const phase = positionPhase(search.fen);
    const choices = candidates.filter(candidate => candidate.score >= floor && candidate.score <= ceiling);
    const preference = candidate => candidate.score +
      profileMoveBias(candidate.legalMove, candidate.move, search, phase) +
      styleMoveBias(candidate.legalMove, search.style, rating);
    const choice = choices.reduce((selected, candidate) =>
      preference(candidate) > preference(selected) ? candidate : selected);
    return { move: choice.legalMove, evaluation: choice.score };
  }
  if (rating === 3600) {
    const engineMove = legalByUci.get(fallbackMove);
    const engineLine = candidates.find((candidate) => candidate.move === fallbackMove) || candidates[0];
    return {
      move: engineMove || engineLine.legalMove,
      evaluation: engineLine.score
    };
  }

  const drawMoves = new Set(search.drawMoves || []);
  const engineMove = legalByUci.get(fallbackMove);
  const engineLine = candidates.find((candidate) => candidate.move === fallbackMove);
  if (engineMove && (
    drawMoves.has(fallbackMove) ||
    (search.mode !== "profile" && engineLine && Math.abs(engineLine.score) <= 50)
  )) {
    return { move: engineMove, evaluation: engineLine ? engineLine.score : null };
  }

  const bestEngineScore = Math.max(...candidates.map((candidate) => candidate.score));
  const humanNoiseProgress = Math.max(0, Math.min(1, (2900 - rating) / 2500));
  const phase = positionPhase(search.fen);
  const phaseVariance = phase === "opening" ? 0.75 : phase === "endgame" ? 0.6 : 1;
  const temperature = search.mode === "adaptive" || search.mode === "profile" || rating >= 3000
    ? 0
    : 28 * Math.pow(humanNoiseProgress, 1.5) * phaseVariance;
  let scoredCandidates = candidates.map((candidate) => {
    let score = candidate.score + styleMoveBias(candidate.legalMove, search.style, rating);
    if (search.mode !== "profile" && search.mode !== "adaptive") {
      score += humanPhaseBias(candidate.legalMove, rating, phase, search.fen);
    }
    score += profileMoveBias(candidate.legalMove, candidate.move, search, phase);
    return { ...candidate, adjustedScore: score };
  });

  const maximumLoss = moveLossLimit(rating);
  if (search.mode === "adaptive") {
    const fallbackCandidate = scoredCandidates.find((candidate) => candidate.move === fallbackMove);
    if (fallbackCandidate) {
      const nearFallback = scoredCandidates.filter(
        (candidate) => Math.abs(fallbackCandidate.score - candidate.score) <= 12
      );
      const choice = nearFallback.reduce(
        (best, candidate) => candidate.adjustedScore > best.adjustedScore ? candidate : best
      );
      return { move: choice.legalMove, evaluation: choice.score };
    }
    const move = legalByUci.get(fallbackMove);
    if (move) return { move, evaluation: candidates[0].score };
  }

  const winningCandidates = bestEngineScore >= 100
    ? scoredCandidates.filter((candidate) => candidate.score > 50)
    : scoredCandidates;
  const boundedCandidates = winningCandidates.filter(
    (candidate) => bestEngineScore - candidate.score <= maximumLoss
  );
  const selectableCandidates = boundedCandidates.length
    ? boundedCandidates
    : winningCandidates.length ? winningCandidates : scoredCandidates;

  if (temperature <= 0 || selectableCandidates.length === 1) {
    const choice = selectableCandidates.reduce((best, candidate) => candidate.adjustedScore > best.adjustedScore ? candidate : best);
    return { move: choice.legalMove, evaluation: choice.score };
  }

  const bestScore = Math.max(...selectableCandidates.map((candidate) => candidate.adjustedScore));
  const weights = selectableCandidates.map((candidate) => Math.exp(
    Math.max(-30, Math.min(0, (candidate.adjustedScore - bestScore) / temperature))
  ));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  let pick = Math.random() * totalWeight;
  for (let index = 0; index < selectableCandidates.length; index += 1) {
    pick -= weights[index];
    if (pick <= 0) {
      const choice = selectableCandidates[index];
      return { move: choice.legalMove, evaluation: choice.score };
    }
  }
  return { move: selectableCandidates[0].legalMove, evaluation: selectableCandidates[0].score };
}

async function startSearch(request) {
  activeSearch = {
    ...request,
    lines: new Map(),
    evaluationDepth: 0,
    latestWhiteScoreCp: null,
    latestWhiteMate: null
  };
  try {
    await configureSearch(request);
    if (!activeSearch || activeSearch.searchId !== request.searchId) return;
    if (activeSearch.cancelled) {
      activeSearch = null;
      const next = queuedSearch;
      queuedSearch = null;
      if (next) startSearch(next);
      return;
    }
    const timeMs = Math.max(12, Math.min(1950, Number(request.timeMs) || 100));
    engine.uci(`position fen ${request.fen}`);
    engine.uci(`go movetime ${timeMs}`);
  } catch (error) {
    activeSearch = null;
    postError(error);
  }
}

function finishSearch(bestMove) {
  const search = activeSearch;
  if (!search) return;
  try {
    const choice = chooseMove(search, bestMove);
    if (!choice.move) throw new Error("Stockfish returned no legal move.");
    const whiteSign = search.fen.split(/\s+/)[1] === "w" ? 1 : -1;
    const whiteScoreCp = Number.isFinite(search.latestWhiteScoreCp)
      ? search.latestWhiteScoreCp
      : Number.isFinite(choice.evaluation) ? choice.evaluation * whiteSign : null;
    activeSearch = null;
    self.postMessage({
      move: choice.move,
      searchId: search.searchId,
      fen: search.fen,
      depth: Math.max(0, ...Array.from(search.lines.values(), (line) => line.depth)),
      evaluation: choice.evaluation,
      whiteScoreCp,
      whiteMate: search.latestWhiteMate,
      engineName
    });
  } catch (error) {
    activeSearch = null;
    postError(error);
  }

  const next = queuedSearch;
  queuedSearch = null;
  if (next) startSearch(next);
}

self.onmessage = (event) => {
  const data = event.data || {};
  if (data.type === "ping") {
    self.postMessage({ pong: true, pingId: data.pingId });
    return;
  }
  if (data.type === "stop") {
    if (activeSearch && activeSearch.searchId === data.searchId) {
      activeSearch.cancelled = true;
      engine.uci("stop");
    }
    if (queuedSearch && queuedSearch.searchId === data.searchId) queuedSearch = null;
    return;
  }
  if (data.type !== "search" || !engine) return;
  if (activeSearch) {
    queuedSearch = data;
    activeSearch.cancelled = true;
    engine.uci("stop");
    return;
  }
  startSearch(data);
};

initialize().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  postError(`${initializationStage}: ${message}`);
  self.close();
});
