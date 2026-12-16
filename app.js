(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  function hasPlayableProfile() {
    const rating = Number(state.profile && state.profile.botRating);
    return Number.isFinite(rating) && rating > 0;
  }

  const pieceShapes = {
    p: `<path class="piece-body" d="M42 47c-1 10-5 15-12 20-5 4-7 9-7 16h54c0-7-2-12-7-16-7-5-11-10-12-20z"/>
      <path class="piece-shade" d="M52 48h6c1 10 5 15 12 20 4 3 6 8 6 14h-8c0-6-2-9-6-12-7-5-10-12-10-22z"/>
      <circle class="piece-body" cx="50" cy="28" r="13"/>
      <path class="piece-body" d="M42 38q8 4 16 0l7 5-2 7H37l-2-7z"/>`,
    n: `<path class="piece-body" d="M28 75c3-10 8-17 16-23l-1-7-10 7-7 1-9-7 10-14 6-12 8-3 4-8 7 8c14 2 23 10 27 21 4 11 2 24-3 37z"/>
      <path class="piece-shade" d="M56 19c13 4 20 12 22 23 2 11 0 22-4 32H62c7-13 9-27 4-39-2-6-6-11-10-16z"/>
      <path class="piece-detail" d="M32 45q8-1 13-7"/>
      <circle class="piece-eye" cx="42" cy="29" r="2.5"/>`,
    b: `<path class="piece-body" d="M40 74c-9-5-14-14-13-24 1-11 8-22 18-31l10 1c10 9 17 20 18 30 1 10-4 19-13 24z"/>
      <path class="piece-shade" d="M59 27c10 10 14 19 13 27-1 8-5 14-12 19h-9c11-10 14-26 8-46z"/>
      <path class="piece-detail" d="M45 29l12 15"/>
      <circle class="piece-body" cx="50" cy="17" r="7"/>`,
    r: `<path class="piece-body" d="M34 36h32l5 38H29z"/>
      <path class="piece-shade" d="M55 38h11l5 35h-9z"/>
      <path class="piece-body" d="M25 14h12v9h8v-9h10v9h8v-9h12l-3 21q-22 6-44 0z"/>`,
    q: `<path class="piece-body" d="M25 32l13 15 3-24 9 22 9-22 3 24 13-15-9 42H34z"/>
      <path class="piece-shade" d="M62 50l13-18-9 42h-9z"/>
      <circle class="piece-body" cx="25" cy="30" r="6"/>
      <circle class="piece-body" cx="41" cy="20" r="6"/>
      <circle class="piece-body" cx="59" cy="20" r="6"/>
      <circle class="piece-body" cx="75" cy="30" r="6"/>`,
    k: `<path class="piece-body" d="M45 11h10v9h9v9h-9v12H45V29h-9v-9h9z"/>
      <path class="piece-body" d="M36 74C27 65 21 58 21 48c0-9 7-15 16-15 5 0 9 2 13 6 4-4 8-6 13-6 9 0 16 6 16 15 0 10-6 17-15 26z"/>
      <path class="piece-shade" d="M63 35c9 0 15 5 15 13 0 9-6 16-15 25h-9c10-11 16-20 13-29-1-4-2-7-4-9z"/>
      <path class="piece-detail" d="M50 39v21"/>`
  };
  const pieceBase = `<path class="piece-body" d="M27 72h46c6 0 9 3 9 9v5H18v-5c0-6 3-9 9-9z"/>`;
  const pieceMarkup = Object.fromEntries(
    Object.entries(pieceShapes).map(([type, shape]) => [
      type,
      `<svg class="piece-art" viewBox="0 0 100 100" aria-hidden="true">${shape}${type === "p" ? "" : pieceBase}</svg>`
    ])
  );
  const palettes = {
    moss: ["#eeeed2", "#779656"],
    slate: ["#d9e2e8", "#69879e"],
    rose: ["#efd8d4", "#aa7474"],
    sand: ["#f0e2c7", "#a78c62"]
  };
  const boardSquares = new Map();
  let boardOrientation = null;
  const stockfishRecoveryDelays = [1000, 3000, 7000];
  const maximumProfilePositionMoves = 12000;
  const maximumProfileOpeningPositions = 12000;
  const maximumProfileOpeningChoices = 8;
  const maximumProfileAccuracySamples = 1500;
  const game = new Chess();
  const state = {
    playerColor: "w", boardFlipped: false, selected: null, legalTargets: [], lastMove: null,
    hintMove: null, hintError: "", hintSearchId: null, pendingHintSearch: null,
    thinking: false, premoves: [], premoveExecuting: false, dragging: null, pendingPromotion: null,
    suppressClick: false, suppressClickTimer: null,
    clock: null, increment: 0, clockStarted: false,
    gameMode: "standard", rating: 1200, gameRating: 1200, style: "universal",
    profile: null, profileRequestId: 0, profileAbortController: null,
    profileAccuracyAnalyzing: false, profileAnalysisWaiter: null,
    playerCaptures: 0, playerChecks: 0, playerMoveCount: 0,
    adaptiveStats: null, adaptiveStartingRating: 1200, adaptiveEstimatedRating: 1200,
    adaptiveExpectedScore: null, adaptiveAverageLoss: null,
    lastClockTick: Date.now(), gameOver: false, stockfishWorker: null, stockfishReady: false,
    stockfishLoading: false, stockfishFailed: false, stockfishLoadTimer: null,
    stockfishRecoveryTimer: null, stockfishRecoveryAttempts: 0,
    stockfishHealthTimer: null, stockfishPingTimer: null,
    stockfishPingId: null, stockfishPingSequence: 0,
    stockfishName: "Stockfish development build",
    searchTimeoutTimer: null,
    activeSearchRequest: null, activeSearchEngine: null,
    activeSearchId: 0, stockfishSearchId: null, engineEvaluation: null,
    gameStarted: false, enginePaused: false, undoSnapshots: []
  };

  function status(text, thinking = false) {
    $("game-status").innerHTML = `<span class="status-dot${thinking ? " thinking" : ""}"></span>${escapeHtml(text)}`;
  }

  function engineStatus(text) {
    const element = $("engine-status");
    element.textContent = text;
    element.title = text;
  }

  function updateGameStartButtons() {
    const canStart = state.stockfishReady && !state.stockfishFailed && !state.profileAccuracyAnalyzing;
    $("new-game").disabled = !canStart;
    $("adaptive-game").disabled = !canStart;
    $("play-profile").disabled = !canStart || !hasPlayableProfile();
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }

  function isPlayersTurn() {
    return game.turn() === state.playerColor && !state.thinking && !state.gameOver && !state.enginePaused;
  }

  function canQueuePremove() {
    return premovesEnabled() && !state.gameOver && !state.enginePaused && game.turn() !== state.playerColor;
  }

  function optionId(name, mode = state.gameMode) {
    return mode === "adaptive" ? `adaptive-${name}` : mode === "profile" ? `profile-${name}` : name;
  }

  function premovesEnabled(mode = state.gameMode) {
    return $(optionId("premoves", mode)).checked;
  }

  function chosenColor(mode = state.gameMode) {
    const choice = $(optionId("color", mode)).value;
    return choice === "random" ? (Math.random() < 0.5 ? "w" : "b") : choice === "white" ? "w" : "b";
  }

  function clearHint() {
    if (state.hintSearchId !== null && state.stockfishWorker) {
      state.stockfishWorker.postMessage({ type: "stop", searchId: state.hintSearchId });
    }
    if (state.stockfishSearchId === state.hintSearchId) state.stockfishSearchId = null;
    if (state.activeSearchRequest && state.activeSearchRequest.hint) {
      state.activeSearchRequest = null;
      state.activeSearchEngine = null;
    }
    state.hintMove = null;
    state.hintError = "";
    state.hintSearchId = null;
    state.pendingHintSearch = null;
  }

  function updateHintUI() {
    const button = $("hint-button");
    const message = $("hint-message");
    const playersTurn = isPlayersTurn();
    button.disabled = !playersTurn || state.hintSearchId !== null;
    button.title = !playersTurn
      ? "Hints are available only on your turn."
      : state.hintSearchId !== null
        ? "Stockfish 20 is calculating the best move."
        : "Find Stockfish 20's best move for this position.";
    if (state.hintSearchId !== null) {
      message.textContent = "Finding Stockfish 20's best move…";
      message.hidden = false;
    } else if (state.hintMove) {
      const notation = state.hintMove.san || `${state.hintMove.from}-${state.hintMove.to}`;
      message.textContent = `Stockfish 20 recommends ${notation} (${state.hintMove.from} to ${state.hintMove.to}).`;
      message.hidden = false;
    } else if (state.hintError) {
      message.textContent = state.hintError;
      message.hidden = false;
    } else {
      message.textContent = "";
      message.hidden = true;
    }
  }

  function squareColor(square) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return (file + rank) % 2 === 0 ? "dark" : "light";
  }

  function renderBoard() {
    const boardEl = $("board");
    const showEval = $(optionId("eval-bar")).checked;
    $("eval-wrap").hidden = !state.gameStarted || !showEval;
    $("game-eval-bar").checked = showEval;
    $("game-eval-bar").disabled = !state.gameStarted;
    const boardStage = boardEl.parentElement;
    const topClock = state.boardFlipped ? $("player-clock") : $("bot-clock");
    const bottomClock = state.boardFlipped ? $("bot-clock") : $("player-clock");
    boardStage.insertBefore(topClock, boardEl);
    boardStage.appendChild(bottomClock);
    const orientation = state.boardFlipped
      ? state.playerColor === "w" ? "b" : "w"
      : state.playerColor;
    const files = orientation === "w" ? "abcdefgh" : "hgfedcba";
    const ranks = orientation === "w" ? "87654321" : "12345678";
    const last = state.lastMove;
    const legalTargets = new Set(state.legalTargets.map(move => move.to));
    const projectedPieces = new Map();
    const boardPosition = game.board();
    for (let rank = 0; rank < boardPosition.length; rank++) {
      for (let file = 0; file < boardPosition[rank].length; file++) {
        const piece = boardPosition[rank][file];
        if (piece) projectedPieces.set(`${"abcdefgh"[file]}${8 - rank}`, piece);
      }
    }
    const premoveFromSquares = new Set();
    const premoveToPieces = new Map();
    for (const [index, move] of state.premoves.entries()) {
      const piece = projectedPieces.get(move.from);
      premoveFromSquares.add(move.from);
      premoveToPieces.set(move.to, { piece: null, order: index + 1 });
      if (!piece) continue;
      projectedPieces.delete(move.from);
      projectedPieces.delete(move.to);
      const arrivesAs = piece.type === "p" && ["1", "8"].includes(move.to[1])
        ? { color: piece.color, type: move.promotion || "q" }
        : piece;
      projectedPieces.set(move.to, arrivesAs);
      premoveToPieces.set(move.to, { piece: arrivesAs, order: index + 1 });
    }
    const inCheck = game.in_check();
    const reorderSquares = boardOrientation !== orientation;
    $("flip-board").setAttribute("aria-pressed", String(state.boardFlipped));
    updateHintUI();
    for (const rank of ranks) {
      for (const file of files) {
        const square = file + rank;
        const piece = game.get(square);
        let squareNodes = boardSquares.get(square);
        if (!squareNodes) {
          const cell = document.createElement("button");
          cell.type = "button";
          cell.dataset.square = square;
          cell.setAttribute("role", "gridcell");
          const rankCoordinate = document.createElement("span");
          rankCoordinate.className = "coord coord-rank";
          const fileCoordinate = document.createElement("span");
          fileCoordinate.className = "coord coord-file";
          const glyph = document.createElement("span");
          glyph.draggable = false;
          const premoveGhost = document.createElement("span");
          premoveGhost.className = "piece premove-ghost";
          premoveGhost.draggable = false;
          premoveGhost.hidden = true;
          premoveGhost.setAttribute("aria-hidden", "true");
          const premoveOrder = document.createElement("span");
          premoveOrder.className = "premove-order";
          premoveOrder.hidden = true;
          premoveOrder.setAttribute("aria-hidden", "true");
          cell.append(rankCoordinate, fileCoordinate, glyph, premoveGhost, premoveOrder);
          squareNodes = { cell, rankCoordinate, fileCoordinate, glyph, premoveGhost, premoveOrder };
          boardSquares.set(square, squareNodes);
        }

        const { cell, rankCoordinate, fileCoordinate, glyph, premoveGhost, premoveOrder } = squareNodes;
        const classes = ["square", squareColor(square)];
        if (state.selected === square) classes.push("selected");
        if (legalTargets.has(square)) {
          classes.push("legal");
          if (piece) classes.push("capture");
        }
        if (last && (last.from === square || last.to === square)) classes.push("last-move");
        if (premoveFromSquares.has(square)) classes.push("premove-from");
        if (premoveToPieces.has(square)) classes.push("premove-to");
        if (state.hintMove && state.hintMove.from === square) classes.push("hint-from");
        if (state.hintMove && state.hintMove.to === square) classes.push("hint-to");
        if (piece && piece.type === "k" && piece.color === game.turn() && inCheck) classes.push("check");
        const className = classes.join(" ");
        if (cell.className !== className) cell.className = className;

        const queuedMove = premoveToPieces.get(square);
        const label = [
          piece ? `${piece.color === "w" ? "White" : "Black"} ${piece.type} on ${square}` : square,
          queuedMove ? `premove ${queuedMove.order} destination` : ""
        ].filter(Boolean).join(", ");
        if (cell.getAttribute("aria-label") !== label) cell.setAttribute("aria-label", label);
        const showRank = (orientation === "w" && file === "a") || (orientation === "b" && file === "h");
        rankCoordinate.hidden = !showRank;
        if (rankCoordinate.textContent !== rank) rankCoordinate.textContent = rank;
        const showFile = (orientation === "w" && rank === "1") || (orientation === "b" && rank === "8");
        fileCoordinate.hidden = !showFile;
        if (fileCoordinate.textContent !== file) fileCoordinate.textContent = file;
        glyph.hidden = !piece;
        if (piece) {
          const key = piece.color + piece.type;
          const glyphClass = `piece type-${piece.type} ${piece.color === "w" ? "white" : "black"}`;
          if (glyph.className !== glyphClass) glyph.className = glyphClass;
          if (glyph.dataset.piece !== key) {
            glyph.innerHTML = pieceMarkup[piece.type];
            glyph.dataset.piece = key;
          }
        }
        const ghostPiece = queuedMove && queuedMove.piece;
        premoveGhost.hidden = !ghostPiece;
        if (ghostPiece) {
          const key = ghostPiece.color + ghostPiece.type;
          const ghostClass = `piece premove-ghost type-${ghostPiece.type} ${ghostPiece.color === "w" ? "white" : "black"}`;
          if (premoveGhost.className !== ghostClass) premoveGhost.className = ghostClass;
          if (premoveGhost.dataset.piece !== key) {
            premoveGhost.innerHTML = pieceMarkup[ghostPiece.type];
            premoveGhost.dataset.piece = key;
          }
        }
        premoveOrder.hidden = !queuedMove;
        if (queuedMove && premoveOrder.textContent !== String(queuedMove.order)) {
          premoveOrder.textContent = String(queuedMove.order);
        }
        if (reorderSquares) boardEl.appendChild(cell);
      }
    }
    renderPremoveArrows(boardEl, files, ranks);
    renderPromotionPicker(boardEl, files, ranks);
    boardOrientation = orientation;
    updateSummary();
    updateEval();
    renderPremoveStatus();
  }

  function renderPremoveArrows(boardEl, files, ranks) {
    const namespace = "http://www.w3.org/2000/svg";
    let overlay = boardEl.querySelector(".premove-overlay");
    if (!overlay) {
      overlay = document.createElementNS(namespace, "svg");
      overlay.setAttribute("class", "premove-overlay");
      overlay.setAttribute("viewBox", "0 0 8 8");
      overlay.setAttribute("preserveAspectRatio", "none");
      overlay.setAttribute("aria-hidden", "true");
      boardEl.appendChild(overlay);
    }
    overlay.innerHTML = `<defs>
      <marker id="premove-arrowhead" markerWidth="0.32" markerHeight="0.32" refX="5" refY="3" orient="auto" markerUnits="userSpaceOnUse" viewBox="0 0 6 6">
        <path d="M0 0 6 3 0 6z" fill="#d64c4c"/>
      </marker>
    </defs>`;
    for (const move of state.premoves) {
      const fromX = files.indexOf(move.from[0]) + 0.5;
      const fromY = ranks.indexOf(move.from[1]) + 0.5;
      const toX = files.indexOf(move.to[0]) + 0.5;
      const toY = ranks.indexOf(move.to[1]) + 0.5;
      if (fromX < 0.5 || fromY < 0.5 || toX < 0.5 || toY < 0.5) continue;
      const deltaX = toX - fromX;
      const deltaY = toY - fromY;
      const distance = Math.hypot(deltaX, deltaY);
      if (!distance) continue;
      const inset = Math.min(0.35, distance * 0.28);
      const unitX = deltaX / distance;
      const unitY = deltaY / distance;
      const arrow = document.createElementNS(namespace, "line");
      arrow.setAttribute("class", "premove-arrow");
      arrow.setAttribute("x1", String(fromX + unitX * inset));
      arrow.setAttribute("y1", String(fromY + unitY * inset));
      arrow.setAttribute("x2", String(toX - unitX * inset));
      arrow.setAttribute("y2", String(toY - unitY * inset));
      arrow.setAttribute("marker-end", "url(#premove-arrowhead)");
      overlay.appendChild(arrow);
    }
  }

  function boardSquareAtPoint(x, y) {
    const target = document.elementFromPoint(x, y);
    const cell = target && target.closest ? target.closest(".square") : null;
    return cell && $("board").contains(cell) ? cell.dataset.square : null;
  }

  function showPromotionPicker(from, to, premove) {
    state.pendingPromotion = { from, to, premove };
    state.selected = null;
    state.legalTargets = [];
    renderBoard();
    const firstOption = $("board").querySelector(".promotion-picker button");
    if (firstOption) firstOption.focus();
  }

  function closePromotionPicker() {
    state.pendingPromotion = null;
    const picker = $("board").querySelector(".promotion-picker");
    if (picker) picker.remove();
  }

  function renderPromotionPicker(board, files, ranks) {
    const pending = state.pendingPromotion;
    if (!pending) {
      const oldPicker = board.querySelector(".promotion-picker");
      if (oldPicker) oldPicker.remove();
      return;
    }
    let picker = board.querySelector(".promotion-picker");
    if (!picker) {
      picker = document.createElement("div");
      picker.className = "promotion-picker";
      picker.setAttribute("role", "group");
      picker.setAttribute("aria-label", "Choose promotion piece");
      for (const [type, name] of [["q", "Queen"], ["r", "Rook"], ["b", "Bishop"], ["n", "Knight"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-label", `Promote to ${name}`);
        button.innerHTML = `<span class="piece ${state.playerColor === "w" ? "white" : "black"}">${pieceMarkup[type]}</span>`;
        button.addEventListener("click", event => {
          event.stopPropagation();
          const choice = state.pendingPromotion;
          if (!choice) return;
          closePromotionPicker();
          if (choice.premove) queuePremove(choice.from, choice.to, type);
          else attemptUserMove(choice.from, choice.to, false, false, type);
        });
        picker.appendChild(button);
      }
      picker.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        closePromotionPicker();
        renderBoard();
        const source = boardSquares.get(pending.from);
        if (source) source.cell.focus();
      });
      board.appendChild(picker);
    }
    const row = ranks.indexOf(pending.to[1]);
    picker.style.left = `${files.indexOf(pending.to[0]) * 12.5}%`;
    picker.style.top = `${(row < 4 ? row : row - 3) * 12.5}%`;
    picker.classList.toggle("promotion-picker-up", row >= 4);
  }

  function beginBoardPointer(event) {
    state.suppressClick = false;
    clearTimeout(state.suppressClickTimer);
    if (event.button !== 0 || state.dragging || state.pendingPromotion) return;
    const cell = event.target.closest && event.target.closest(".square");
    if (!cell || !$("board").contains(cell)) return;
    const from = cell.dataset.square;
    const projection = !isPlayersTurn() && canQueuePremove() ? premoveProjection() : null;
    const piece = (projection || game).get(from);
    if (!piece || piece.color !== state.playerColor || (!isPlayersTurn() && !projection)) return;
    state.dragging = {
      pointerId: event.pointerId,
      from,
      startX: event.clientX,
      startY: event.clientY,
      moved: false
    };
  }

  function moveBoardPointer(event) {
    const drag = state.dragging;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.moved && distance >= 7) {
      drag.moved = true;
      const source = $("board").querySelector(`[data-square="${drag.from}"]`);
      const pieceElement = source && source.querySelector(".piece");
      const piece = (canQueuePremove() && premoveProjection() || game).get(drag.from);
      if (source && pieceElement && piece) {
        const rect = pieceElement.getBoundingClientRect();
        drag.offsetX = drag.startX - rect.left;
        drag.offsetY = drag.startY - rect.top;
        drag.ghost = document.createElement("div");
        drag.ghost.className = "drag-ghost";
        drag.ghost.setAttribute("aria-hidden", "true");
        drag.ghost.style.width = `${rect.width}px`;
        drag.ghost.style.height = `${rect.height}px`;
        drag.ghost.innerHTML = `<span class="piece type-${piece.type} ${piece.color === "w" ? "white" : "black"}">${pieceMarkup[piece.type]}</span>`;
        document.body.appendChild(drag.ghost);
        source.classList.add("drag-source");
        const board = $("board");
        if (board.setPointerCapture) board.setPointerCapture(drag.pointerId);
      }
    }
    if (drag.moved) {
      if (drag.ghost) {
        drag.ghost.style.left = `${event.clientX - drag.offsetX}px`;
        drag.ghost.style.top = `${event.clientY - drag.offsetY}px`;
      }
      const targetSquare = boardSquareAtPoint(event.clientX, event.clientY);
      if (targetSquare !== drag.hoverSquare) {
        if (drag.hoverSquare) {
          const previousTarget = $("board").querySelector(`[data-square="${drag.hoverSquare}"]`);
          if (previousTarget) previousTarget.classList.remove("drag-target");
        }
        drag.hoverSquare = targetSquare;
        if (targetSquare) {
          const target = $("board").querySelector(`[data-square="${targetSquare}"]`);
          if (target) target.classList.add("drag-target");
        }
      }
      if (event.cancelable) event.preventDefault();
    }
  }

  function clearBoardDragPreview(drag) {
    const source = $("board").querySelector(`[data-square="${drag.from}"]`);
    if (source) source.classList.remove("drag-source");
    if (drag.hoverSquare) {
      const target = $("board").querySelector(`[data-square="${drag.hoverSquare}"]`);
      if (target) target.classList.remove("drag-target");
    }
    if (drag.ghost) drag.ghost.remove();
  }

  function endBoardPointer(event) {
    const drag = state.dragging;
    if (!drag || drag.pointerId !== event.pointerId) return;
    state.dragging = null;
    if (!drag.moved) return;
    clearBoardDragPreview(drag);
    const to = boardSquareAtPoint(event.clientX, event.clientY);
    if (to && to !== drag.from) attemptUserMove(drag.from, to);
    if (to) {
      state.suppressClick = true;
      state.suppressClickTimer = setTimeout(() => {
        state.suppressClick = false;
        state.suppressClickTimer = null;
      }, 500);
    }
  }

  function cancelBoardPointer(event) {
    if (!state.dragging || state.dragging.pointerId !== event.pointerId) return;
    if (event.type === "lostpointercapture" && event.target !== $("board")) return;
    clearBoardDragPreview(state.dragging);
    state.dragging = null;
  }

  function clearSearchWatchdog() {
    if (state.searchTimeoutTimer !== null) clearTimeout(state.searchTimeoutTimer);
    state.searchTimeoutTimer = null;
  }

  function armStockfishLoadWatchdog(worker) {
    if (state.stockfishLoadTimer !== null) clearTimeout(state.stockfishLoadTimer);
    state.stockfishLoadTimer = setTimeout(() => {
      state.stockfishLoadTimer = null;
      if (state.stockfishWorker === worker && state.stockfishLoading) {
        handleStockfishFailure("Stockfish did not finish loading in time.");
      }
    }, 180000);
  }

  function armSearchWatchdog(request) {
    clearSearchWatchdog();
    const timeoutMs = Math.max(10000, (Number(request.timeMs) || 0) + 8000);
    state.searchTimeoutTimer = setTimeout(() => {
      state.searchTimeoutTimer = null;
      const activeRequest = state.activeSearchRequest;
      if (!activeRequest || activeRequest.searchId !== request.searchId) return;
      if (state.activeSearchEngine !== "stockfish") return;
      const task = request.hint ? "hint search" : request.analysis ? "position analysis" : "move search";
      handleStockfishFailure(`Stockfish stopped responding during ${task}.`);
    }, timeoutMs);
  }

  function clearStockfishHealthChecks() {
    if (state.stockfishHealthTimer !== null) clearInterval(state.stockfishHealthTimer);
    if (state.stockfishPingTimer !== null) clearTimeout(state.stockfishPingTimer);
    state.stockfishHealthTimer = null;
    state.stockfishPingTimer = null;
    state.stockfishPingId = null;
  }

  function pingStockfish(worker) {
    if (state.stockfishWorker !== worker || !state.stockfishReady) return;
    if (state.stockfishPingId !== null) {
      handleStockfishFailure("Stockfish worker missed its health check.");
      return;
    }

    const pingId = ++state.stockfishPingSequence;
    state.stockfishPingId = pingId;
    state.stockfishPingTimer = setTimeout(() => {
      if (state.stockfishWorker === worker && state.stockfishPingId === pingId) {
        handleStockfishFailure("Stockfish worker stopped responding.");
      }
    }, 15000);
    try {
      worker.postMessage({ type: "ping", pingId });
    } catch (error) {
      handleStockfishFailure(error.message || "Stockfish health check failed.");
    }
  }

  function startStockfishHealthChecks(worker) {
    clearStockfishHealthChecks();
    state.stockfishHealthTimer = setInterval(() => pingStockfish(worker), 20000);
  }

  function handleBoardClick(event) {
    if (state.suppressClick && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
      state.suppressClick = false;
      clearTimeout(state.suppressClickTimer);
      state.suppressClickTimer = null;
      return;
    }
    const cell = event.target.closest && event.target.closest(".square");
    if (!cell || !$("board").contains(cell)) return;
    onSquareTap(cell.dataset.square);
  }

  function selectSquare(square) {
    const projection = canQueuePremove() ? premoveProjection() : null;
    const piece = (projection || game).get(square);
    if (!piece || piece.color !== state.playerColor) {
      state.selected = null;
      state.legalTargets = [];
    } else {
      state.selected = square;
      if (projection) {
        state.legalTargets = projection.moves({ square, verbose: true });
      } else {
        state.legalTargets = game.moves({ square, verbose: true });
      }
    }
    renderBoard();
  }

  function onSquareTap(square) {
    if (state.pendingPromotion) return;
    if (canQueuePremove()) {
      const projection = premoveProjection();
      const piece = projection && projection.get(square);
      if (piece && piece.color === state.playerColor) {
        if (state.selected === square) {
          state.selected = null;
          state.legalTargets = [];
          renderBoard();
        } else {
          selectSquare(square);
        }
        return;
      }
      if (state.selected) {
        queuePremove(state.selected, square);
      } else {
        state.selected = null;
        state.legalTargets = [];
      }
      return;
    }
    if (!isPlayersTurn()) return;
    if (!state.selected) {
      selectSquare(square);
      return;
    }
    if (state.selected === square) {
      state.selected = null;
      state.legalTargets = [];
      renderBoard();
      return;
    }
    if (game.get(square) && game.get(square).color === state.playerColor) {
      selectSquare(square);
      return;
    }
    attemptUserMove(state.selected, square);
  }

  function attemptUserMove(from, to, queueOnIllegal = true, isPremove = false, promotionChoice = null) {
    if (!isPremove && queueOnIllegal && canQueuePremove()) return queuePremove(from, to, promotionChoice);
    const candidate = game.moves({ square: from, verbose: true }).find(move =>
      move.to === to && (!promotionChoice || move.promotion === promotionChoice));
    if (!candidate) {
      if (queueOnIllegal && canQueuePremove()) queuePremove(from, to);
      else {
        state.selected = null;
        state.legalTargets = [];
        renderBoard();
      }
      return false;
    }
    if (candidate.promotion && !promotionChoice && !isPremove) {
      showPromotionPicker(from, to, false);
      return true;
    }
    const promotion = promotionChoice || candidate.promotion;
    const undoSnapshot = createUndoSnapshot(game.turn(), isPremove);
    const move = game.move({ from, to, ...(promotion ? { promotion } : {}) });
    if (!move) return false;
    state.undoSnapshots.push(undoSnapshot);
    userMoved(move, isPremove);
    return true;
  }

  function createUndoSnapshot(mover, isPremove = false) {
    const clock = state.clock ? { ...state.clock } : null;
    if (clock && state.clockStarted && !isPremove) {
      clock[mover] = Math.max(0, clock[mover] - Math.max(0, Date.now() - state.lastClockTick));
    }
    return {
      clock,
      clockStarted: state.clockStarted,
      lastMove: state.lastMove,
      playerCaptures: state.playerCaptures,
      playerChecks: state.playerChecks,
      playerMoveCount: state.playerMoveCount,
      adaptiveStats: state.adaptiveStats ? JSON.parse(JSON.stringify(state.adaptiveStats)) : null,
      adaptiveEstimatedRating: state.adaptiveEstimatedRating,
      adaptiveExpectedScore: state.adaptiveExpectedScore,
      adaptiveAverageLoss: state.adaptiveAverageLoss,
      engineEvaluation: state.engineEvaluation
    };
  }

  function premoveProjection(extra = null) {
    const parts = game.fen().split(/\s+/);
    parts[1] = state.playerColor;
    parts[3] = "-";
    const chess = new Chess(parts.join(" "));
    for (const queued of extra ? [...state.premoves, extra] : state.premoves) {
      const piece = chess.get(queued.from);
      const promotion = piece && piece.type === "p" && ["1", "8"].includes(queued.to[1])
        ? queued.promotion || "q" : undefined;
      if (!chess.move({ from: queued.from, to: queued.to, ...(promotion ? { promotion } : {}) })) return null;
      const next = chess.fen().split(/\s+/);
      next[1] = state.playerColor;
      next[3] = "-";
      if (!chess.load(next.join(" "))) return null;
    }
    return chess;
  }

  function cancelAllPremoves(message) {
    state.premoves = [];
    state.selected = null;
    state.legalTargets = [];
    if (message) status(message);
    renderBoard();
  }

  function queuePremove(from, to, promotion = null) {
    if (!canQueuePremove()) return false;
    const projection = premoveProjection();
    const piece = projection && projection.get(from);
    if (piece && piece.type === "p" && ["1", "8"].includes(to[1]) && !promotion) {
      if (!premoveProjection({ from, to, promotion: "q" })) {
        cancelAllPremoves("Invalid premove - all premoves cancelled");
        return false;
      }
      showPromotionPicker(from, to, true);
      return true;
    }
    const queued = { from, to, ...(promotion ? { promotion } : {}) };
    if (!premoveProjection(queued)) {
      cancelAllPremoves("Invalid premove - all premoves cancelled");
      return false;
    }
    state.premoves.push(queued);
    status(`Premove queued (${state.premoves.length})`);
    state.selected = null;
    state.legalTargets = [];
    renderBoard();
    return true;
  }

  function renderPremoveStatus() {
    const indicator = $("premove-status");
    indicator.hidden = state.premoves.length === 0;
    if (state.premoves.length) {
      const moves = state.premoves.map(move => `${move.from}-${move.to}`).join(" · ");
      $("premove-message").textContent = `Queued (${state.premoves.length}): ${moves}`;
    }
  }

  function playNextPremove() {
    if (!state.premoves.length) return;
    const next = state.premoves.shift();
    const searchId = state.activeSearchId;
    state.premoveExecuting = true;
    renderPremoveStatus();
    renderBoard();
    updateUndoButton();
    setTimeout(() => {
      if (searchId !== state.activeSearchId) {
        state.premoveExecuting = false;
        return;
      }
      if (!attemptUserMove(next.from, next.to, false, true, next.promotion || null)) {
        state.premoveExecuting = false;
        state.lastClockTick = Date.now();
        state.premoves = [];
        status(`Premove ${next.from}-${next.to} was no longer legal - all premoves cancelled`);
        renderBoard();
        updateUndoButton();
        startPositionAnalysis();
      }
    }, 0);
  }

  function userMoved(move, isPremove = false) {
    clearHint();
    state.lastMove = move;
    state.selected = null;
    state.legalTargets = [];
    state.playerMoveCount++;
    if (move.captured) state.playerCaptures++;
    if (/[+#]/.test(move.san)) state.playerChecks++;
    if (state.gameMode === "adaptive") recordAdaptiveMove(move);
    advanceClock(move.color, isPremove);
    if (isPremove) state.premoveExecuting = false;
    renderAll();
    if (state.gameOver) return;
    if (state.gameMode === "adaptive") updateAdaptiveInsight();
    if (finishIfOver()) return;
    state.lastClockTick = Date.now();
    scheduleBotMove();
  }

  function initializeStockfishWorker() {
    if (state.stockfishWorker || state.stockfishLoading || state.stockfishFailed) return state.stockfishWorker;
    if (!window.Worker) {
      state.stockfishFailed = true;
      engineStatus("Web Workers unavailable");
      $("retry-stockfish").hidden = false;
      updateGameStartButtons();
      return null;
    }
    try {
      state.stockfishLoading = true;
      engineStatus("Loading Stockfish and 132 MB NNUE");
      const worker = new Worker("stockfish-worker.js?v=16", { type: "module" });
      state.stockfishWorker = worker;
      armStockfishLoadWatchdog(worker);
      worker.onmessage = event => {
        if (state.stockfishWorker !== worker) return;
        const data = event.data || {};
        if (data.pong) {
          if (data.pingId === state.stockfishPingId) {
            if (state.stockfishPingTimer !== null) clearTimeout(state.stockfishPingTimer);
            state.stockfishPingTimer = null;
            state.stockfishPingId = null;
          }
          return;
        }
        if (data.progress) {
          armStockfishLoadWatchdog(worker);
          const progress = data.total ? ` ${Math.floor((data.loaded / data.total) * 100)}%` : "";
          engineStatus(`Downloading Stockfish NNUE${progress}`);
          return;
        }
        if (data.ready) {
          if (state.stockfishLoadTimer !== null) clearTimeout(state.stockfishLoadTimer);
          state.stockfishLoadTimer = null;
          if (state.stockfishRecoveryTimer !== null) clearTimeout(state.stockfishRecoveryTimer);
          state.stockfishRecoveryTimer = null;
          state.stockfishRecoveryAttempts = 0;
          state.stockfishLoading = false;
          state.stockfishReady = true;
          state.stockfishFailed = false;
          startStockfishHealthChecks(worker);
          state.stockfishName = data.engineName || state.stockfishName;
          engineStatus(`${state.stockfishName} ready`);
          $("retry-stockfish").hidden = true;
          updateGameStartButtons();
          if (state.enginePaused && state.gameStarted && !state.gameOver) {
            state.enginePaused = false;
            state.lastClockTick = Date.now();
            if (game.turn() !== state.playerColor) {
              scheduleBotMove();
            } else {
              status("Your turn");
              startPositionAnalysis();
            }
            updateClocks();
          }
          const pendingHint = state.pendingHintSearch;
          state.pendingHintSearch = null;
          if (pendingHint && pendingHint.searchId === state.hintSearchId && isPlayersTurn()) {
            sendStockfishSearch(pendingHint);
          } else if (state.gameStarted && isPlayersTurn()) {
            startPositionAnalysis();
          }
          return;
        }
        if (data.evaluationUpdate) return;
        if (data.error) {
          handleStockfishFailure(data.message || "Stockfish could not start.");
          return;
        }
        if (data.move) {
          const profileWaiter = state.profileAnalysisWaiter;
          if (profileWaiter && profileWaiter.searchId === data.searchId) {
            clearSearchWatchdog();
            state.stockfishSearchId = null;
            state.activeSearchEngine = null;
            state.activeSearchRequest = null;
            state.profileAnalysisWaiter = null;
            profileWaiter.cleanup();
            profileWaiter.resolve(data);
            return;
          }
          if (data.searchId !== state.activeSearchId) return;
          const request = state.activeSearchRequest;
          if (request && request.analysis && request.searchId === data.searchId) {
            clearSearchWatchdog();
            state.stockfishSearchId = null;
            state.activeSearchEngine = null;
            state.activeSearchRequest = null;
            setEngineEvaluation(data);
            return;
          }
          if (data.searchId === state.hintSearchId) {
            state.hintSearchId = null;
            state.stockfishSearchId = null;
            state.activeSearchEngine = null;
            state.activeSearchRequest = null;
            state.hintMove = data.move;
            state.hintError = "";
            setEngineEvaluation(data);
            renderBoard();
            status("Hint ready");
            return;
          }
          if (!state.thinking) return;
          state.stockfishSearchId = null;
          state.activeSearchEngine = null;
          state.activeSearchRequest = null;
          applyBotMove(data);
        }
      };
      worker.onerror = event => {
        if (state.stockfishWorker !== worker) return;
        handleStockfishFailure(event.message || (state.stockfishLoading
          ? "Stockfish worker crashed while loading the engine or NNUE."
          : "Stockfish worker crashed while running."));
      };
      worker.onmessageerror = () => {
        if (state.stockfishWorker !== worker) return;
        handleStockfishFailure("Stockfish worker sent an unreadable message.");
      };
      return worker;
    } catch (error) {
      handleStockfishFailure(error.message || "Stockfish worker could not start.");
      return null;
    }
  }

  function handleStockfishFailure(message) {
    closePromotionPicker();
    const failureMessage = String(message || "The worker stopped without reporting an error.");
    const visibleFailureMessage = failureMessage.length > 100
      ? `${failureMessage.slice(0, 97)}…`
      : failureMessage;
    state.stockfishLoading = false;
    state.stockfishReady = false;
    state.stockfishFailed = true;
    clearStockfishHealthChecks();
    if (state.stockfishLoadTimer !== null) clearTimeout(state.stockfishLoadTimer);
    state.stockfishLoadTimer = null;
    clearSearchWatchdog();
    const profileWaiter = state.profileAnalysisWaiter;
    if (profileWaiter) {
      state.profileAnalysisWaiter = null;
      profileWaiter.cleanup();
      profileWaiter.reject(new Error(failureMessage));
    }
    if (state.stockfishWorker) {
      state.stockfishWorker.terminate();
      state.stockfishWorker = null;
    }
    $("retry-stockfish").hidden = false;
    updateGameStartButtons();
    engineStatus(`Stockfish unavailable · ${visibleFailureMessage}`);
    $("engine-status").title = failureMessage;
    state.pendingHintSearch = null;
    if (state.hintSearchId !== null) {
      state.hintSearchId = null;
      state.hintError = "Stockfish is unavailable, so a hint cannot be generated.";
    }
    state.stockfishSearchId = null;
    state.activeSearchId++;
    state.thinking = false;
    state.enginePaused = state.gameStarted && !state.gameOver;
    state.activeSearchRequest = null;
    state.activeSearchEngine = null;
    status(state.enginePaused
      ? `Game paused · Stockfish unavailable: ${visibleFailureMessage}`
      : `Stockfish unavailable: ${visibleFailureMessage}`);
    renderAll();
    scheduleStockfishRecovery();
  }

  function scheduleStockfishRecovery() {
    if (state.stockfishRecoveryTimer !== null) return;
    if (state.stockfishRecoveryAttempts >= stockfishRecoveryDelays.length) {
      $("retry-stockfish").hidden = false;
      return;
    }

    const attempt = ++state.stockfishRecoveryAttempts;
    const delay = stockfishRecoveryDelays[attempt - 1];
    $("retry-stockfish").hidden = true;
    engineStatus(`Restarting Stockfish (${attempt}/${stockfishRecoveryDelays.length})…`);
    state.stockfishRecoveryTimer = setTimeout(() => {
      state.stockfishRecoveryTimer = null;
      if (state.stockfishReady || state.stockfishLoading || state.stockfishWorker) return;
      state.stockfishFailed = false;
      initializeStockfishWorker();
    }, delay);
  }

  function applyBotMove(data) {
    clearSearchWatchdog();
    const cancelledPromotion = Boolean(state.pendingPromotion && state.pendingPromotion.premove);
    if (cancelledPromotion) closePromotionPicker();
    const undoSnapshot = createUndoSnapshot(game.turn());
    const move = data && data.move ? game.move(data.move) : null;
    if (!move) {
      handleStockfishFailure("Stockfish returned an invalid move.");
      return;
    }
    state.undoSnapshots.push(undoSnapshot);
    if (state.gameMode === "adaptive") observeAdaptiveStrength(data.evaluation);
    setEngineEvaluation(data);
    state.thinking = false;
    state.activeSearchEngine = null;
    state.activeSearchRequest = null;
    state.lastMove = move;
    advanceClock(move.color);
    if (state.gameOver) {
      status("The bot ran out of time");
      renderAll();
      return;
    }
    status(cancelledPromotion ? "Your turn · unfinished promotion premove cancelled" : "Your turn");
    renderAll();
    if (state.gameMode === "adaptive") updateAdaptiveInsight();
    if (finishIfOver()) return;
    state.lastClockTick = Date.now();
    const hasQueuedPremove = state.premoves.length > 0;
    playNextPremove();
    if (!hasQueuedPremove) startPositionAnalysis();
  }

  function searchTimeMs(rating) {
    if (rating <= 1500) {
      return Math.round(80 + ((rating - 400) / 1100) * 820);
    }
    return Math.min(1950, Math.round(900 + ((rating - 1500) / 2100) * 1050));
  }

  function sendStockfishSearch(request) {
    if (!state.stockfishWorker || !state.stockfishReady) return;
    const availableTime = state.clock ? Math.max(12, state.clock[game.turn()] - 250) : 1950;
    const search = { ...request, timeMs: Math.min(request.timeMs, availableTime) };
    state.activeSearchEngine = "stockfish";
    state.activeSearchRequest = search;
    state.stockfishSearchId = search.searchId;
    state.lastClockTick = Date.now();
    armSearchWatchdog(search);
    status(request.hint ? "Finding best move…" : "Bot thinking…", true);
    try {
      state.stockfishWorker.postMessage({ ...search, type: "search" });
    } catch (error) {
      handleStockfishFailure(error.message || "Stockfish worker could not accept a search.");
    }
  }

  function immediateDrawMoves(legalMoves) {
    const drawMoves = [];
    for (const move of legalMoves) {
      const applied = game.move({
        from: move.from,
        to: move.to,
        ...(move.promotion ? { promotion: move.promotion } : {})
      });
      if (!applied) continue;
      if (game.in_draw()) drawMoves.push(`${move.from}${move.to}${move.promotion || ""}`);
      game.undo();
    }
    return drawMoves;
  }

  function requestHint() {
    if (!isPlayersTurn() || state.hintSearchId !== null) return;
    clearHint();
    const legalMoves = game.moves({ verbose: true });
    const request = {
      searchId: ++state.activeSearchId,
      fen: game.fen(),
      legalMoves,
      drawMoves: immediateDrawMoves(legalMoves),
      rating: 3600,
      style: "universal",
      mode: "hint",
      hint: true,
      timeMs: 1950
    };
    state.hintSearchId = request.searchId;
    state.activeSearchRequest = request;
    state.activeSearchEngine = "waiting";
    state.pendingHintSearch = request;
    renderBoard();
    if (state.stockfishReady) {
      state.pendingHintSearch = null;
      sendStockfishSearch(request);
      return;
    }
    status("Preparing hint…", true);
    const worker = initializeStockfishWorker();
    if (state.stockfishFailed || !worker) {
      state.pendingHintSearch = null;
      state.hintSearchId = null;
      state.activeSearchRequest = null;
      state.activeSearchEngine = null;
      state.hintError = "Stockfish 20 could not load, so a hint is unavailable.";
      renderBoard();
      status("Hint unavailable");
    }
  }

  function adaptiveProgress() {
    return Math.min(1, state.playerMoveCount / 12);
  }

  function adaptiveAdvantage() {
    return 100 + Math.round(200 * Math.min(1, state.playerMoveCount / 16));
  }

  function adaptiveSearchRating() {
    const userRating = Math.max(400, Math.min(3600, state.adaptiveEstimatedRating));
    return Math.min(3600, userRating + adaptiveAdvantage());
  }

  function adaptiveRatingFromAverageLoss(averageLoss) {
    const calibration = [
      [0, 3600], [5, 3200], [10, 2800], [20, 2300], [35, 1900],
      [50, 1600], [70, 1200], [100, 800], [150, 400]
    ];
    const loss = Math.max(0, Math.min(150, averageLoss));
    for (let index = 1; index < calibration.length; index += 1) {
      const [upperLoss, upperRating] = calibration[index];
      if (loss <= upperLoss) {
        const [lowerLoss, lowerRating] = calibration[index - 1];
        const progress = (loss - lowerLoss) / (upperLoss - lowerLoss);
        return upperRating + (lowerRating - upperRating) * progress;
      }
    }
    return 400;
  }

  function observeAdaptiveStrength(evaluation) {
    if (evaluation === null || evaluation === undefined) return;
    const score = Number(evaluation);
    if (!Number.isFinite(score)) return;

    if (state.adaptiveExpectedScore !== null && state.playerMoveCount > 0) {
      const swing = score - state.adaptiveExpectedScore;
      const observedLoss = Math.max(0, Math.min(150, swing));
      state.adaptiveAverageLoss = state.adaptiveAverageLoss === null
        ? observedLoss
        : state.adaptiveAverageLoss * 0.7 + observedLoss * 0.3;
      const performanceEstimate = adaptiveRatingFromAverageLoss(state.adaptiveAverageLoss);
      const sampleCount = Math.max(0, state.playerMoveCount - 1);
      const evidenceWeight = sampleCount / (sampleCount + 4);
      const targetEstimate = state.adaptiveStartingRating +
        (performanceEstimate - state.adaptiveStartingRating) * evidenceWeight;
      const confidence = Math.min(0.5, 0.2 + sampleCount * 0.025);
      const adjustment = Math.max(-200, Math.min(200,
        (targetEstimate - state.adaptiveEstimatedRating) * confidence
      ));
      state.adaptiveEstimatedRating = Math.max(400, Math.min(3600,
        state.adaptiveEstimatedRating + adjustment
      ));
    }

    state.adaptiveExpectedScore = score;
  }

  function startPositionAnalysis() {
    if (!state.gameStarted || state.gameOver || state.thinking || !isPlayersTurn() ||
        state.premoves.length ||
        !state.stockfishReady || !state.stockfishWorker || state.activeSearchRequest) return;
    if (state.engineEvaluation && state.engineEvaluation.fen === game.fen()) return;

    const request = {
      searchId: ++state.activeSearchId,
      fen: game.fen(),
      legalMoves: game.moves({ verbose: true }),
      rating: 3600,
      style: "universal",
      mode: "analysis",
      analysis: true,
      timeMs: 1800
    };
    state.activeSearchRequest = request;
    state.activeSearchEngine = "stockfish";
    state.stockfishSearchId = request.searchId;
    armSearchWatchdog(request);
    try {
      state.stockfishWorker.postMessage({ ...request, type: "search" });
    } catch (error) {
      handleStockfishFailure(error.message || "Stockfish could not analyze the current position.");
    }
  }

  function profileForSearch(features, fen) {
    const key = fenPositionKey(fen);
    const positionMoves = features.positionMoves && features.positionMoves[key];
    const openingMoves = features.openingMoves && features.openingMoves[key];
    return {
      ...features,
      openingMoves: openingMoves ? { [key]: openingMoves } : {},
      positionMoves: positionMoves ? { [key]: positionMoves } : {}
    };
  }

  function scheduleBotMove() {
    if (state.gameOver || !state.gameStarted) return;
    if (!state.stockfishReady || !state.stockfishWorker || state.stockfishFailed) {
      state.thinking = false;
      state.enginePaused = true;
      status("Game paused · waiting for Stockfish");
      renderAll();
      return;
    }
    state.thinking = true;
    status("Thinking…", true);
    renderBoard();
    const adaptive = state.gameMode === "adaptive";
    const searchRating = adaptive ? adaptiveSearchRating() : state.gameRating;
    const legalMoves = game.moves({ verbose: true });
    const request = {
      searchId: ++state.activeSearchId,
      fen: game.fen(),
      legalMoves,
      drawMoves: immediateDrawMoves(legalMoves),
      rating: searchRating,
      style: state.style,
      mode: state.gameMode,
      adaptiveProgress: adaptive ? adaptiveProgress() : 0,
      adaptiveProfile: adaptive ? adaptiveProfileForSearch() : null,
      profile: state.gameMode === "profile" && state.profile
        ? profileForSearch(state.profile.features, game.fen())
        : null,
      timeMs: state.gameMode === "profile" ? 1950 : searchTimeMs(searchRating)
    };
    state.activeSearchRequest = request;
    sendStockfishSearch(request);
  }

  function retryStockfish() {
    if (state.stockfishLoading || state.stockfishReady) return;
    if (state.stockfishRecoveryTimer !== null) clearTimeout(state.stockfishRecoveryTimer);
    state.stockfishRecoveryTimer = null;
    state.stockfishRecoveryAttempts = 0;
    state.stockfishFailed = false;
    state.stockfishLoading = false;
    engineStatus("Retrying Stockfish…");
    $("retry-stockfish").hidden = true;
    updateGameStartButtons();
    initializeStockfishWorker();
  }

  function renderAll() {
    renderBoard();
    renderMoves();
    updateTurnLabel();
    updateClocks();
  }

  function updateUndoButton() {
    $("undo-move").disabled =
      !state.gameStarted || game.history().length === 0 || state.premoveExecuting;
  }

  function undoMove() {
    if (!state.gameStarted || !game.history().length) return;
    closePromotionPicker();
    const wasEnginePaused = state.enginePaused;
    clearSearchWatchdog();
    if (state.stockfishWorker && state.stockfishSearchId !== null) {
      try {
        state.stockfishWorker.postMessage({ type: "stop", searchId: state.stockfishSearchId });
      } catch (error) {
        handleStockfishFailure(error.message || "Stockfish could not stop the current search.");
      }
    }
    clearHint();
    state.activeSearchId++;
    state.stockfishSearchId = null;
    state.activeSearchRequest = null;
    state.activeSearchEngine = null;
    state.thinking = false;
    state.premoves = [];
    state.premoveExecuting = false;
    state.selected = null;
    state.legalTargets = [];
    if (state.dragging) clearBoardDragPreview(state.dragging);
    state.dragging = null;

    let snapshot = null;
    let undoneCount = 0;
    while (game.history().length && state.undoSnapshots.length && undoneCount < 2) {
      snapshot = state.undoSnapshots.pop();
      if (!game.undo()) {
        state.undoSnapshots.push(snapshot);
        snapshot = null;
        break;
      }
      undoneCount++;
      if (game.turn() === state.playerColor) break;
    }
    if (!snapshot) return;

    state.clock = snapshot.clock;
    state.clockStarted = snapshot.clockStarted;
    state.lastClockTick = Date.now();
    state.lastMove = snapshot.lastMove;
    state.playerCaptures = snapshot.playerCaptures;
    state.playerChecks = snapshot.playerChecks;
    state.playerMoveCount = snapshot.playerMoveCount;
    state.adaptiveStats = snapshot.adaptiveStats;
    state.adaptiveEstimatedRating = snapshot.adaptiveEstimatedRating;
    state.adaptiveExpectedScore = snapshot.adaptiveExpectedScore;
    state.adaptiveAverageLoss = snapshot.adaptiveAverageLoss;
    state.engineEvaluation = snapshot.engineEvaluation;
    state.gameOver = false;
    state.enginePaused = wasEnginePaused || state.stockfishFailed || !state.stockfishReady;
    updateEval();
    if (state.gameMode === "adaptive") updateAdaptiveInsight();
    status(state.enginePaused ? "Game paused · Stockfish unavailable" : "Move undone");
    renderAll();

    if (state.enginePaused) return;
    if (game.turn() !== state.playerColor) scheduleBotMove();
    else startPositionAnalysis();
  }

  function renderMoves() {
    const moves = game.history();
    $("move-count").textContent = String(moves.length);
    updateUndoButton();
    if (!moves.length) {
      $("move-list").innerHTML = '<span class="empty-note">Moves will appear here.</span>';
      return;
    }

    let html = "";
    for (let i = 0; i < moves.length; i += 2) {
      const whiteIndex = i;
      const blackIndex = i + 1;
      html += `<div class="move-pair"><span class="move-number">${Math.floor(i / 2) + 1}.</span><span class="move-san${i === moves.length - 1 ? " current" : ""}">${escapeHtml(moves[whiteIndex])}</span><span class="move-san${blackIndex === moves.length - 1 ? " current" : ""}">${blackIndex < moves.length ? escapeHtml(moves[blackIndex]) : ""}</span></div>`;
    }
    $("move-list").innerHTML = html;
    $("move-list").scrollTop = $("move-list").scrollHeight;
  }

  function updateTurnLabel() {
    $("turn-label").textContent = state.gameOver ? $("game-status").textContent.trim() : `${game.turn() === "w" ? "White" : "Black"} to move${game.in_check() ? " · check" : ""}`;
  }

  function updateSummary() {
    const icons = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛" };
    const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
    const counts = { w: { ...start }, b: { ...start } };
    for (const row of game.board()) for (const piece of row) if (piece && counts[piece.color][piece.type] !== undefined) counts[piece.color][piece.type]--;
    const lost = color => Object.keys(start).map(type => icons[type].repeat(Math.max(0, start[type] - counts[color][type]))).join("");
    const playerLost = lost(state.playerColor);
    const botLost = lost(state.playerColor === "w" ? "b" : "w");
    $("captured-summary").textContent = playerLost || botLost ? `${playerLost || "—"}  ·  ${botLost || "—"}` : "Captured pieces appear here";
  }

  function updateEval() {
    const storedEvaluation = state.engineEvaluation;
    const evaluation = storedEvaluation && storedEvaluation.fen === game.fen() ? storedEvaluation : null;
    if (!evaluation) {
      $("eval-label").textContent = "…";
      return;
    }
    const scoreCp = evaluation.whiteScoreCp;
    const mate = evaluation ? evaluation.whiteMate : null;
    const whitePercent = mate !== null
      ? mate > 0 ? 95 : mate < 0 ? 5 : 50
      : Math.max(5, Math.min(95, 50 + 50 * Math.tanh(scoreCp / 400)));
    $("eval-fill").style.height = `${whitePercent}%`;
    $("eval-label").textContent = mate !== null
      ? mate > 0 ? `+M${mate}` : mate < 0 ? `-M${Math.abs(mate)}` : "M0"
      : `${scoreCp > 0 ? "+" : ""}${(scoreCp / 100).toFixed(2)}`;
  }

  function setEngineEvaluation(data) {
    let whiteScoreCp = Number.isFinite(data.whiteScoreCp) ? data.whiteScoreCp : null;
    if (whiteScoreCp === null && Number.isFinite(data.evaluation)) {
      whiteScoreCp = data.evaluation * (game.turn() === "w" ? 1 : -1);
    }
    if (whiteScoreCp === null) return;
    const request = state.activeSearchRequest;
    const fen = typeof data.fen === "string" ? data.fen :
      request && request.searchId === data.searchId ? request.fen : null;
    if (!fen) return;
    state.engineEvaluation = {
      whiteScoreCp,
      whiteMate: Number.isFinite(data.whiteMate) ? data.whiteMate : null,
      fen
    };
    updateEval();
  }

  function clockLabel(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds / 3600) % 24;
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;
    if (days) return `${days}d ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
    if (hours) return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  }

  function updateClocks() {
    if (!state.clock) {
      $("player-clock").textContent = "—";
      $("bot-clock").textContent = "—";
      $("player-clock").classList.remove("active");
      $("bot-clock").classList.remove("active");
      return;
    }
    const userTime = state.clock[state.playerColor];
    const botColor = state.playerColor === "w" ? "b" : "w";
    const playerLabel = clockLabel(userTime);
    const botLabel = clockLabel(state.clock[botColor]);
    if ($("player-clock").textContent !== playerLabel) $("player-clock").textContent = playerLabel;
    if ($("bot-clock").textContent !== botLabel) $("bot-clock").textContent = botLabel;
    const clockRunning = state.clockStarted && !state.gameOver && !state.enginePaused;
    $("player-clock").classList.toggle("active", clockRunning && game.turn() === state.playerColor);
    $("bot-clock").classList.toggle("active", clockRunning && game.turn() === botColor);
  }

  function advanceClock(mover, isPremove = false) {
    if (!state.clock) return;
    const now = Date.now();
    if (state.clockStarted && !isPremove) state.clock[mover] -= Math.max(0, now - state.lastClockTick);
    state.clockStarted = true;
    state.lastClockTick = now;
    if (state.clock[mover] <= 0) {
      state.clock[mover] = 0;
      state.gameOver = true;
      status(`${mover === state.playerColor ? "You" : "The bot"} ran out of time`);
      return;
    }
    state.clock[mover] += state.increment;
  }

  function tickClock() {
    if (!state.clock || !state.clockStarted || state.premoveExecuting || state.gameOver || state.enginePaused) return;
    const now = Date.now();
    const active = game.turn();
    state.clock[active] -= now - state.lastClockTick;
    state.lastClockTick = now;
    if (state.clock[active] <= 0) {
      clearSearchWatchdog();
      closePromotionPicker();
      state.clock[active] = 0;
      state.gameOver = true;
      state.thinking = false;
      status(`${active === state.playerColor ? "You" : "The bot"} ran out of time`);
    }
    updateClocks();
  }

  function finishIfOver() {
    if (state.clock && state.clock[game.turn()] <= 0) {
      state.gameOver = true;
      return true;
    }
    if (!game.game_over()) return false;
    state.gameOver = true;
    let result = "Game drawn";
    if (game.in_checkmate()) result = game.turn() === state.playerColor ? "Checkmate — bot wins" : "Checkmate — you win";
    else if (game.in_stalemate()) result = "Draw by stalemate";
    else if (game.in_threefold_repetition()) result = "Draw by repetition";
    else if (game.insufficient_material()) result = "Draw — insufficient material";
    else if (game.in_draw()) result = "Draw by 50-move rule";
    status(result);
    updateTurnLabel();
    return true;
  }

  function configuredTime() {
    const value = $("time-control").value;
    if (value === "none") return { seconds: null, increment: 0 };
    if (value === "custom") {
      const seconds = Math.max(1, Math.min(86400, Number($("custom-seconds").value) || 600));
      const increment = Math.max(0, Math.min(180, Number($("custom-increment").value) || 0));
      return { seconds, increment: increment * 1000 };
    }
    if (value === "180+2") return { seconds: 180, increment: 2000 };
    return { seconds: Number(value), increment: 0 };
  }

  function syncTimeControls(source) {
    const profileSource = source === "profile";
    const sourceSelect = $(profileSource ? "profile-time-control" : "time-control");
    const targetSelect = $(profileSource ? "time-control" : "profile-time-control");
    targetSelect.value = sourceSelect.value;
    const sourceSeconds = $(profileSource ? "profile-custom-seconds" : "custom-seconds");
    const targetSeconds = $(profileSource ? "custom-seconds" : "profile-custom-seconds");
    const sourceIncrement = $(profileSource ? "profile-custom-increment" : "custom-increment");
    const targetIncrement = $(profileSource ? "custom-increment" : "profile-custom-increment");
    targetSeconds.value = sourceSeconds.value;
    targetIncrement.value = sourceIncrement.value;
    $("custom-time").hidden = $("time-control").value !== "custom";
    $("profile-custom-time").hidden = $("profile-time-control").value !== "custom";
  }

  function updateProfileRatingForClock() {
    if (!state.profile) return null;
    const sourceRating = Number(state.profile.overallRating);
    if (sourceRating > 0) {
      const reportedRating = Math.max(400, Math.min(3600, Math.round(sourceRating / 100) * 100));
      const botRating = Math.min(3600, reportedRating + 100);
      state.profile.botRating = botRating;
      $("profile-rating").textContent = String(botRating);
      $("profile-rating-note").textContent =
        `Average rating from ${state.profile.pgnRatingCount} tagged games: ${reportedRating} (rounded). Mirror target: ${botRating} (+100, capped at 3600). Tactical safeguards favor strong continuations, but actual strength is not calibrated.`;
      return botRating;
    }
    state.profile.botRating = null;
    $("profile-rating").textContent = "Unavailable";
    $("profile-rating-note").textContent =
      "No player rating was present in the analyzed games. Import games with Elo tags to enable mirror play; manual bot strength selection is disabled.";
    return null;
  }

  function startGame(mode = state.gameMode) {
    if (state.profileAccuracyAnalyzing) {
      status("Wait for profile accuracy analysis to finish before starting a game");
      return;
    }
    if (!state.stockfishReady || state.stockfishFailed ||
        (mode === "profile" && !hasPlayableProfile())) {
      status("Wait for Stockfish to finish loading before starting");
      return;
    }
    clearSearchWatchdog();
    closePromotionPicker();
    if (state.stockfishWorker && state.stockfishSearchId !== null) {
      state.stockfishWorker.postMessage({ type: "stop", searchId: state.stockfishSearchId });
    }
    state.activeSearchId += 1;
    clearHint();
    state.stockfishSearchId = null;
    state.activeSearchRequest = null;
    state.activeSearchEngine = null;
    game.reset();
    state.engineEvaluation = null;
    $("eval-fill").style.height = "50%";
    $("eval-label").textContent = "…";
    state.gameMode = mode;
    state.gameStarted = true;
    state.thinking = false;
    state.enginePaused = false;
    state.undoSnapshots = [];
    state.gameOver = false;
    state.boardFlipped = false;
    state.premoves = [];
    state.premoveExecuting = false;
    if (state.dragging) clearBoardDragPreview(state.dragging);
    state.dragging = null;
    state.lastMove = null;
    state.selected = null;
    state.legalTargets = [];
    state.playerCaptures = 0;
    state.playerChecks = 0;
    state.playerMoveCount = 0;
    state.adaptiveStats = mode === "adaptive" ? emptyAdaptiveStats() : null;
    state.adaptiveAverageLoss = null;
    state.rating = mode === "adaptive"
      ? Number($("adaptive-rating").value)
      : mode === "profile"
        ? Number(state.profile.botRating)
        : updateStandardRating($("rating").value);
    const maximumRating = 3600;
    state.rating = Math.max(400, Math.min(maximumRating, Math.round(state.rating / 100) * 100));
    state.gameRating = state.rating;
    state.adaptiveStartingRating = state.rating;
    state.adaptiveEstimatedRating = state.rating;
    state.adaptiveExpectedScore = null;
    state.style = mode === "adaptive" ? $("adaptive-style").value : mode === "profile" ? $("profile-style").value : $("style").value;
    state.playerColor = chosenColor(mode);
    const timing = configuredTime();
    state.clock = timing.seconds === null ? null : { w: timing.seconds * 1000, b: timing.seconds * 1000 };
    state.increment = timing.increment;
    state.clockStarted = false;
    state.lastClockTick = Date.now();
    initializeStockfishWorker();
    $("opponent-name").textContent = mode === "profile" && state.profile ? `${state.profile.name} model` : mode === "adaptive" ? "Adaptive opponent" : "Quiet Square";
    const styleText = state.style.charAt(0).toUpperCase() + state.style.slice(1);
    $("opponent-detail").textContent = mode === "adaptive"
      ? `Adaptive · ${styleText}`
      : mode === "profile" ? `Mirror target ${state.gameRating} · ${styleText}` : `Rated ${state.gameRating} · ${styleText}`;
    status("Ready to play");
    renderAll();
    updateAdaptiveInsight();
    if (state.playerColor === "b") {
      scheduleBotMove();
    } else {
      startPositionAnalysis();
    }
  }

  function setMainPanel(panelId) {
    document.querySelectorAll(".main-tab").forEach(tab => {
      const active = tab.dataset.panel === panelId;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".mode-panel").forEach(panel => {
      const active = panel.id === panelId;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  }

  function setSubPanel(panelId) {
    document.querySelectorAll(".subtab").forEach(tab => {
      const active = tab.dataset.subpanel === panelId;
      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".sub-content").forEach(panel => {
      const active = panel.id === panelId;
      panel.hidden = !active;
      panel.classList.toggle("active", active);
    });
  }

  function updateRating(value, outputId, opponentDetails = false) {
    const rating = Math.max(400, Math.min(3600, Math.round(Number(value) / 100) * 100));
    $(outputId).value = String(rating);
    $(outputId).textContent = String(rating);
    if (opponentDetails) {
      $("opponent-detail").textContent = `Rated ${rating} · ${state.style}`;
    }
    return rating;
  }

  function calibratedAppRating(value) {
    const referenceRating = Math.max(400, Math.min(3600, Number(value) || 400));
    const appRating = referenceRating <= 2300
      ? 400 + ((referenceRating - 400) / 1900) * 1650
      : referenceRating <= 3000
        ? 2050 + ((referenceRating - 2300) / 700) * 950
        : referenceRating;
    return Math.max(400, Math.min(3600, Math.round(appRating / 100) * 100));
  }

  function updateStandardRating(value, opponentDetails = false) {
    const rating = calibratedAppRating(value);
    $("rating-value").value = String(rating);
    $("rating-value").textContent = String(rating);
    if (opponentDetails) {
      $("opponent-detail").textContent = `Rated ${rating} · ${state.style}`;
    }
    return rating;
  }

  function applyPalette(name) {
    for (const palette of Object.keys(palettes)) document.body.classList.remove(`palette-${palette}`);
    document.body.classList.add(`palette-${name}`);
    document.documentElement.style.setProperty("--light-square", palettes[name][0]);
    document.documentElement.style.setProperty("--dark-square", palettes[name][1]);
    document.querySelectorAll(".palette").forEach(button => button.classList.toggle("active", button.dataset.palette === name));
  }

  function emptyAdaptiveStats() {
    return {
      overall: emptyProfileCounts(),
      opening: emptyProfileCounts(),
      middlegame: emptyProfileCounts(),
      endgame: emptyProfileCounts()
    };
  }

  function recordAdaptiveMove(move) {
    if (!state.adaptiveStats) return;
    const phase = pgnGamePhase(game, Math.max(0, game.history().length - 1));
    for (const counts of [state.adaptiveStats.overall, state.adaptiveStats[phase]]) {
      counts.moves++;
      if (move.captured) counts.captures++;
      if (/[+#]/.test(move.san)) counts.checks++;
      if (["d4", "e4", "d5", "e5"].includes(move.to)) counts.centralMoves++;
      if (move.flags && /[kq]/.test(move.flags)) counts.castles++;
      if (move.piece === "k") counts.kingMoves++;
      if (move.piece === "p") counts.pawnMoves++;
      if (move.promotion) counts.promotions++;
    }
  }

  function adaptiveProfileForSearch() {
    if (!state.adaptiveStats || !state.adaptiveStats.overall.moves) return null;
    return {
      ...profileRates(state.adaptiveStats.overall),
      phases: Object.fromEntries(
        ["opening", "middlegame", "endgame"].map(phase => [phase, profileRates(state.adaptiveStats[phase])])
      ),
      sampleGames: Math.min(12, Math.max(1, Math.ceil(state.adaptiveStats.overall.moves / 2))),
      openingMoves: {}
    };
  }

  function updateAdaptiveInsight() {
    if (state.gameMode !== "adaptive") {
      $("adaptive-read").textContent = "Start an adaptive game to let Stockfish observe your play";
      return;
    }
    const styleText = state.style.charAt(0).toUpperCase() + state.style.slice(1);
    $("opponent-detail").textContent = `Adaptive · ${styleText}`;
    if (!state.playerMoveCount) {
      $("adaptive-read").textContent = "Observing your moves · the bot's advantage will grow as the game progresses";
      return;
    }
    const tacticalRate = state.playerChecks / Math.max(1, state.playerMoveCount);
    const captureRate = state.playerCaptures / Math.max(1, state.playerMoveCount);
    const centralRate = state.adaptiveStats.overall.centralMoves / Math.max(1, state.playerMoveCount);
    const observed = tacticalRate > .14 ? "tactical" : captureRate > .16 ? "trade-focused" : centralRate > .25 ? "positional" : "steady";
    $("adaptive-read").textContent = `Adapting to your ${observed} play · the bot's advantage grows throughout the game`;
  }

  function pgnTag(pgn, tag) {
    const match = pgn.match(new RegExp(`^\\[${tag}\\s+"((?:[^"\\\\]|\\\\.)*)"\\]`, "m"));
    return match ? match[1].replace(/\\"/g, "\"") : "";
  }

  function normalizePlayerName(name) {
    return String(name || "").trim().toLocaleLowerCase().replace(/[\s_]+/g, "");
  }

  function pgnOpeningName(pgn, history) {
    const opening = pgnTag(pgn, "Opening").trim();
    if (opening) return opening;
    const ecoUrl = pgnTag(pgn, "ECOUrl").trim();
    if (ecoUrl) {
      try {
        const url = new URL(ecoUrl);
        if (["chess.com", "www.chess.com"].includes(url.hostname) && url.pathname.startsWith("/openings/")) {
          const slug = url.pathname.slice("/openings/".length).split("/")[0];
          const name = decodeURIComponent(slug).replace(/[-_]+/g, " ").trim();
          if (name) return name;
        }
      } catch (error) {
        console.warn("Could not read the opening name from the PGN ECOUrl.", error);
      }
    }
    const lines = [
      ["e4 e5 Nf3 Nc6 Bb5", "Ruy Lopez"],
      ["e4 e5 Nf3 Nc6 Bc4", "Italian Game"],
      ["e4 e5 Nf3 Nc6 d4", "Scotch Game"],
      ["e4 e5 Nf3 Nf6", "Petrov Defence"],
      ["e4 e5 f4", "King's Gambit"],
      ["e4 c5", "Sicilian Defence"],
      ["e4 e6", "French Defence"],
      ["e4 c6", "Caro-Kann Defence"],
      ["e4 d5", "Scandinavian Defence"],
      ["e4 Nf6", "Alekhine Defence"],
      ["e4 d6", "Pirc Defence"],
      ["d4 d5 c4", "Queen's Gambit"],
      ["d4 Nf6 c4 e6 Nc3 Bb4", "Nimzo-Indian Defence"],
      ["d4 Nf6 c4 g6", "King's Indian Defence"],
      ["d4 Nf6 c4 e6", "Indian Defence"],
      ["d4 f5", "Dutch Defence"],
      ["c4 e5", "English Opening: Reversed Sicilian"],
      ["c4", "English Opening"],
      ["Nf3", "Reti Opening"],
      ["e4 e5", "Open Game"],
      ["d4 d5", "Queen's Pawn Game"]
    ];
    const moves = history.map(move => move.san.replace(/[+#?!]+$/g, "")).join(" ");
    const matched = lines.find(([sequence]) => moves === sequence || moves.startsWith(`${sequence} `));
    if (matched) return matched[1];
    const eco = pgnTag(pgn, "ECO").trim();
    if (eco) return `ECO ${eco}`;
    const initialMoves = history.slice(0, 4).map((move, index) =>
      `${index % 2 === 0 ? `${Math.floor(index / 2) + 1}. ` : ""}${move.san}`
    );
    return initialMoves.length ? initialMoves.join(" ") : "Unclassified opening";
  }

  function endgameName(position) {
    const pieces = [];
    for (const row of position.board()) {
      for (const piece of row) if (piece && piece.type !== "k") pieces.push(piece.type);
    }
    const major = new Set(pieces.filter(piece => piece !== "p"));
    if (!major.size) return "King and pawn endgame";
    if (major.size === 1) {
      const piece = [...major][0];
      return { q: "Queen endgame", r: "Rook endgame", b: "Bishop endgame", n: "Knight endgame" }[piece];
    }
    if ([...major].every(piece => piece === "b" || piece === "n")) return "Mixed minor-piece endgame";
    return "Mixed-piece endgame";
  }

  function pgnResultPoints(result, playerColor) {
    if (result === "1/2-1/2") return 0.5;
    if (result === "1-0") return playerColor === "w" ? 1 : 0;
    if (result === "0-1") return playerColor === "b" ? 1 : 0;
    return null;
  }

  function fenPositionKey(fen) {
    return String(fen || "").split(" ").slice(0, 4).join(" ");
  }

  function inferredProfileStyle(features) {
    if (features.tacticalRate >= 0.2 || features.sacrificeRate >= 0.025 || features.gambitRate >= 0.03) return "tactical";
    if (features.castleRate >= 0.08 && features.tacticalRate < 0.16) return "defensive";
    if (features.centralRate >= 0.22 || features.developmentRate >= 0.12) return "positional";
    return "universal";
  }

  function pgnGamePhase(position, ply) {
    if (ply < 24) return "opening";
    let queens = 0;
    let remainingMaterial = 0;
    for (const row of position.board()) {
      for (const piece of row) {
        if (!piece) continue;
        if (piece.type === "q") {
          queens++;
          remainingMaterial += 4;
        } else if (piece.type === "r") remainingMaterial += 2;
        else if (piece.type === "b" || piece.type === "n") remainingMaterial++;
      }
    }
    return queens === 0 || remainingMaterial <= 8 ? "endgame" : "middlegame";
  }

  function emptyProfileCounts() {
    return {
      moves: 0, captures: 0, checks: 0, centralMoves: 0, castles: 0, kingMoves: 0,
      pawnMoves: 0, promotions: 0, developmentMoves: 0, tacticalMoves: 0,
      sacrifices: 0, gambits: 0, forwardMoves: 0,
      pieceMoves: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 }
    };
  }

  function profileRates(counts) {
    const total = Math.max(1, counts.moves);
    const tacticalMoves = counts.tacticalMoves || 0;
    return {
      moves: counts.moves,
      captureRate: counts.captures / total,
      checkRate: counts.checks / total,
      centralRate: counts.centralMoves / total,
      castleRate: counts.castles / total,
      kingMoveRate: counts.kingMoves / total,
      pawnRate: counts.pawnMoves / total,
      promotionRate: counts.promotions / total,
      developmentRate: counts.developmentMoves / total,
      tacticalRate: tacticalMoves / total,
      sacrificeRate: counts.sacrifices / total,
      gambitRate: counts.gambits / total,
      forwardRate: counts.forwardMoves / total,
      pieceMoveRates: Object.fromEntries(
        Object.entries(counts.pieceMoves).map(([piece, moves]) => [piece, moves / total])
      )
    };
  }

  function parsePgnProfile(pgn, name, options = {}) {
    const targetName = normalizePlayerName(name);
    if (!targetName) throw new Error("Enter the player name exactly as it appears in the PGN tags.");
    const chunks = String(pgn).split(/(?=^\[Event\s)/m).map(text => text.trim()).filter(text => text.includes("1."));
    let games = 0;
    let unreadableGames = 0;
    let pgnRatingTotal = 0;
    let pgnRatingCount = 0;
    const totalCounts = emptyProfileCounts();
    const phaseCounts = {
      opening: emptyProfileCounts(),
      middlegame: emptyProfileCounts(),
      endgame: emptyProfileCounts()
    };
    const positionMoveCounts = new Map();
    const openingMoveCounts = new Map();
    const openingStats = { w: Object.create(null), b: Object.create(null) };
    const endgameStats = { w: Object.create(null), b: Object.create(null) };
    const accuracySamples = [];
    const centralSquares = new Set(["d4", "e4", "d5", "e5"]);

    for (const chunk of chunks) {
      const white = pgnTag(chunk, "White");
      const black = pgnTag(chunk, "Black");
      const playerColor = normalizePlayerName(white) === targetName ? "w" :
        normalizePlayerName(black) === targetName ? "b" : null;
      if (!playerColor) continue;

      const parsed = new Chess();
      try {
        if (!parsed.load_pgn(chunk, { sloppy: true })) {
          unreadableGames++;
          continue;
        }
        const history = parsed.history({ verbose: true });
        const ratingTag = playerColor === "w" ? "WhiteElo" : "BlackElo";
        const pgnRating = Number(pgnTag(chunk, ratingTag));
        if (Number.isFinite(pgnRating) && pgnRating > 0) {
          pgnRatingTotal += pgnRating;
          pgnRatingCount++;
        }
        games++;
        const openingName = pgnOpeningName(chunk, history);
        const points = pgnResultPoints(pgnTag(chunk, "Result"), playerColor);
        if (points !== null) {
          const stats = openingStats[playerColor][openingName] ||
            (openingStats[playerColor][openingName] = { games: 0, points: 0 });
          stats.games++;
          stats.points += points;
        }

        const replay = new Chess();
        let endgame = null;
        const phaseSamples = { opening: [], middlegame: [], endgame: [] };
        for (let ply = 0; ply < history.length; ply++) {
          const move = history[ply];
          const phase = pgnGamePhase(replay, ply);
          if (phase === "endgame" && !endgame) endgame = endgameName(replay);
          let accuracySample = null;
          if (move.color === playerColor) {
            const counts = phaseCounts[phase];
            const reply = history[ply + 1];
            const recapture = history[ply + 2];
            const pieceTaken = Boolean(reply && reply.captured && reply.to === move.to);
            const immediatelyRecaptured = Boolean(
              pieceTaken && recapture && recapture.color === playerColor &&
              recapture.captured && recapture.to === reply.to
            );
            const sacrificed = pieceTaken && !immediatelyRecaptured;
            const gambitOffer = sacrificed && phase === "opening" && move.piece === "p";
            const tacticalMove = Boolean(move.captured || /[+#]/.test(move.san) || move.promotion || sacrificed);
            for (const target of [counts, totalCounts]) {
              target.moves++;
              if (move.captured) target.captures++;
              if (/[+#]/.test(move.san)) target.checks++;
              if (centralSquares.has(move.to)) target.centralMoves++;
              if (move.flags && /[kq]/.test(move.flags)) target.castles++;
              if (move.piece === "k") target.kingMoves++;
              if (move.piece === "p") target.pawnMoves++;
              if (move.promotion) target.promotions++;
              if (phase === "opening" && ["n", "b"].includes(move.piece) &&
                  move.from[1] === (playerColor === "w" ? "1" : "8")) target.developmentMoves++;
              if (tacticalMove) target.tacticalMoves++;
              if (sacrificed) target.sacrifices++;
              if (gambitOffer) target.gambits++;
            }
            const position = fenPositionKey(replay.fen());
            const moveCounts = phase === "opening" ? openingMoveCounts : positionMoveCounts;
            const positionLimit = phase === "opening"
              ? maximumProfileOpeningPositions
              : maximumProfilePositionMoves;
            if (moveCounts.has(position) || moveCounts.size < positionLimit) {
              if (!moveCounts.has(position)) {
                moveCounts.set(position, new Map());
              }
              const moves = moveCounts.get(position);
              const uci = `${move.from}${move.to}${move.promotion || ""}`;
              moves.set(uci, (moves.get(uci) || 0) + 1);
            }
            const isForwardMove = move.color === "w"
              ? Number(move.to[1]) > Number(move.from[1])
              : Number(move.to[1]) < Number(move.from[1]);
            accuracySample = { phase, color: playerColor, beforeFen: replay.fen() };
            phaseSamples[phase].push(accuracySample);
            for (const target of [counts, totalCounts]) {
              if (isForwardMove) target.forwardMoves++;
              target.pieceMoves[move.piece]++;
            }
          }
          replay.move({ from: move.from, to: move.to, promotion: move.promotion });
          if (accuracySample) accuracySample.afterFen = replay.fen();
        }
        for (const phase of ["opening", "middlegame", "endgame"]) {
          const samples = phaseSamples[phase];
          if (samples.length) {
            accuracySamples.push(samples[Math.floor((samples.length - 1) / 2)]);
          }
          if (endgame && points !== null) {
            const stats = endgameStats[playerColor][endgame] ||
              (endgameStats[playerColor][endgame] = { games: 0, points: 0 });
            stats.games++;
            stats.points += points;
          }
        }
      } catch (error) {
        unreadableGames++;
      }
    }
    if (!games) {
      if (options.allowEmpty) return null;
      throw new Error(`No readable games matching "${name}" were found. Check the name or import a PGN that contains it in the White/Black tags.`);
    }

    const moveChoices = (counts, choiceLimit) => Object.fromEntries(
      Array.from(counts, ([position, moves]) => [
        position,
        Array.from(moves, ([move, count]) => ({ move, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, choiceLimit)
      ])
    );
    const openingMoves = moveChoices(openingMoveCounts, maximumProfileOpeningChoices);
    const positionMoves = moveChoices(positionMoveCounts, 3);

    const features = {
      ...profileRates(totalCounts),
      phases: Object.fromEntries(Object.entries(phaseCounts).map(([phase, counts]) => [phase, profileRates(counts)])),
      openingMoves,
      positionMoves,
      sampleGames: games
    };

    const avgCaptures = totalCounts.captures / games;
    const avgChecks = totalCounts.checks / games;
    return {
      name, games, avgCaptures, avgChecks, style: inferredProfileStyle(features), features,
      avgGambits: totalCounts.gambits / games,
      overallRating: pgnRatingCount ? pgnRatingTotal / pgnRatingCount : null, pgnRatingCount, unreadableGames,
      openingStats, endgameStats, accuracySamples,
      source: options.source || "PGN"
    };
  }

  function mergeProfileSummaries(current, incoming) {
    if (!current) return incoming;
    if (!incoming) return current;

    const mergeRates = (left, right) => {
      const moves = left.moves + right.moves;
      const rateKeys = [
        "captureRate", "checkRate", "centralRate", "castleRate", "kingMoveRate",
        "pawnRate", "promotionRate", "developmentRate", "tacticalRate", "sacrificeRate",
        "gambitRate", "forwardRate"
      ];
      const merged = { moves };
      for (const key of rateKeys) {
        merged[key] = moves
          ? ((left[key] * left.moves) + (right[key] * right.moves)) / moves
          : 0;
      }
      const leftPieceRates = left.pieceMoveRates || {};
      const rightPieceRates = right.pieceMoveRates || {};
      merged.pieceMoveRates = Object.fromEntries(
        ["p", "n", "b", "r", "q", "k"].map(piece => [
          piece,
          moves
            ? ((Number(leftPieceRates[piece]) || 0) * left.moves +
              (Number(rightPieceRates[piece]) || 0) * right.moves) / moves
            : 0
        ])
      );
      return merged;
    };
    const openingCounts = new Map();
    for (const profile of [current, incoming]) {
      for (const [position, choices] of Object.entries(profile.features.openingMoves || {})) {
        if (!openingCounts.has(position) && openingCounts.size >= maximumProfileOpeningPositions) continue;
        if (!openingCounts.has(position)) openingCounts.set(position, new Map());
        const counts = openingCounts.get(position);
        for (const choice of choices) counts.set(choice.move, (counts.get(choice.move) || 0) + choice.count);
      }
    }
    const openingMoves = {};
    for (const [position, counts] of openingCounts) {
      openingMoves[position] = Array.from(counts, ([move, count]) => ({ move, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, maximumProfileOpeningChoices);
    }
    const positionMoveCounts = new Map();
    for (const profile of [current, incoming]) {
      for (const [position, choices] of Object.entries(profile.features.positionMoves || {})) {
        if (!positionMoveCounts.has(position)) {
          if (positionMoveCounts.size >= maximumProfilePositionMoves) continue;
          positionMoveCounts.set(position, new Map());
        }
        const counts = positionMoveCounts.get(position);
        for (const choice of choices) {
          counts.set(choice.move, (counts.get(choice.move) || 0) + choice.count);
        }
      }
    }
    const positionMoves = Object.create(null);
    for (const [position, counts] of positionMoveCounts) {
      positionMoves[position] = Array.from(counts, ([move, count]) => ({ move, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);
    }
    const games = current.games + incoming.games;
    const openingStats = { w: Object.create(null), b: Object.create(null) };
    const endgameStats = { w: Object.create(null), b: Object.create(null) };
    const accuracySamples = current.accuracySamples || [];
    accuracySamples.push(...(incoming.accuracySamples || []));
    for (const profile of [current, incoming]) {
      for (const color of ["w", "b"]) {
        for (const [opening, stats] of Object.entries(profile.openingStats && profile.openingStats[color] || {})) {
          const merged = openingStats[color][opening] ||
            (openingStats[color][opening] = { games: 0, points: 0 });
          merged.games += stats.games;
          merged.points += stats.points;
        }
        for (const [endgame, stats] of Object.entries(profile.endgameStats && profile.endgameStats[color] || {})) {
          const merged = endgameStats[color][endgame] ||
            (endgameStats[color][endgame] = { games: 0, points: 0 });
          merged.games += stats.games;
          merged.points += stats.points;
        }
      }
    }
    const features = {
      ...mergeRates(current.features, incoming.features),
      phases: Object.fromEntries(["opening", "middlegame", "endgame"].map(phase => [
        phase, mergeRates(current.features.phases[phase], incoming.features.phases[phase])
      ])),
      openingMoves,
      positionMoves,
      sampleGames: games
    };
    const pgnRatingCount = (current.pgnRatingCount || 0) + (incoming.pgnRatingCount || 0);
    return {
      ...incoming,
      games,
      avgCaptures: (current.avgCaptures * current.games + incoming.avgCaptures * incoming.games) / games,
      avgChecks: (current.avgChecks * current.games + incoming.avgChecks * incoming.games) / games,
      avgGambits: (current.avgGambits * current.games + incoming.avgGambits * incoming.games) / games,
      features,
      style: inferredProfileStyle(features),
      overallRating: pgnRatingCount
        ? ((current.overallRating || 0) * (current.pgnRatingCount || 0) +
          (incoming.overallRating || 0) * (incoming.pgnRatingCount || 0)) / pgnRatingCount
        : null,
      pgnRatingCount,
      unreadableGames: current.unreadableGames + incoming.unreadableGames,
      openingStats, endgameStats,
      accuracySamples
    };
  }

  async function fetchProfileGames(platform, username, signal) {
    if (platform === "fide") throw new Error("FIDE does not provide a supported public game-history API here. Import a PGN containing the player's name.");
    if (!username) throw new Error("Enter a username first.");
    const safeName = encodeURIComponent(username);
    const yieldToBrowser = () => new Promise(resolve => setTimeout(resolve, 0));
    if (platform === "lichess") {
      const gamesResponse = await fetch(`https://lichess.org/api/games/user/${safeName}?clocks=false&opening=false`, {
        headers: { Accept: "application/x-chess-pgn" }, signal
      });
      if (!gamesResponse.ok) throw new Error(`Lichess returned ${gamesResponse.status}. Check the username and try again.`);
      let profile;
      if (gamesResponse.body && gamesResponse.body.getReader) {
        const reader = gamesResponse.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let batch = [];
        profile = null;
        const analyzeBatch = async () => {
          if (!batch.length) return;
          const batchProfile = parsePgnProfile(batch.join("\n\n"), username, {
            source: "Lichess", allowEmpty: true
          });
          profile = mergeProfileSummaries(profile, batchProfile);
          batch = [];
          if (profile) $("profile-message").textContent = `Analyzed ${profile.games} Lichess games for ${username}…`;
          await yieldToBrowser();
        };
        const addGame = async gamePgn => {
          if (signal && signal.aborted) throw new Error("Profile analysis cancelled.");
          if (!gamePgn.trim()) return;
          batch.push(gamePgn);
          if (batch.length >= 100) await analyzeBatch();
        };
        while (true) {
          const chunk = await reader.read();
          buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
          let boundary;
          while ((boundary = /\r?\n(?=\[Event\s)/m.exec(buffer))) {
            await addGame(buffer.slice(0, boundary.index));
            buffer = buffer.slice(boundary.index + boundary[0].length);
          }
          if (chunk.done) break;
        }
        await addGame(buffer);
        await analyzeBatch();
      } else {
        profile = parsePgnProfile(await gamesResponse.text(), username, {
          source: "Lichess", allowEmpty: true
        });
      }
      if (signal && signal.aborted) throw new Error("Profile analysis cancelled.");
      if (!profile) throw new Error(`No readable Lichess games matching "${username}" were found.`);
      profile.source = "Lichess";
      profile.historyComplete = true;
      return profile;
    }

    let archivesResponse;
    try {
      archivesResponse = await fetch(`/api/chesscom/pub/player/${safeName}/games/archives`, { signal });
    } catch (error) {
      if (signal && signal.aborted) throw new Error("Profile analysis cancelled.");
      throw new Error(`Could not reach the Chess.com proxy. Run the site through ChessServer.java. ${error.message || ""}`.trim());
    }
    if (!archivesResponse.ok) {
      if (archivesResponse.status === 404) {
        throw new Error("Chess.com lookup requires the same-origin proxy; run the site through ChessServer.java.");
      }
      throw new Error(`Chess.com returned ${archivesResponse.status}. Check the username and try again.`);
    }
    const archives = await archivesResponse.json();
    const archiveUrls = archives.archives || [];
    if (!archiveUrls.length) throw new Error("No public game archives were found for that username.");
    let profile = null;
    let finishedArchives = 0;
    let nextArchiveIndex = 0;
    let failure = null;
    let failedArchives = 0;
    const archiveFailureDetails = [];
    const archiveController = new AbortController();
    const abortArchives = () => archiveController.abort();
    if (signal) {
      if (signal.aborted) abortArchives();
      else signal.addEventListener("abort", abortArchives, { once: true });
    }
    const concurrency = Math.min(6, archiveUrls.length);
    const updateArchiveStatus = () => {
      const analyzed = profile ? `Analyzed ${profile.games} Chess.com games` : "Fetching Chess.com game archives";
      $("profile-message").textContent =
        `${analyzed} · ${finishedArchives} of ${archiveUrls.length} archives processed` +
        (failedArchives ? ` · ${failedArchives} unavailable` : "…");
    };
    updateArchiveStatus();
    const loadArchive = async (archiveIndex) => {
      const archivePath = chessComArchiveProxyPath(archiveUrls[archiveIndex], username);
      let archiveResponse;
      try {
        archiveResponse = await fetch(archivePath, { signal: archiveController.signal });
      } catch (error) {
        throw new Error(`Could not reach the Chess.com archive proxy (${error.message || "network error"}).`);
      }
      if (!archiveResponse.ok) throw new Error(`Could not load a Chess.com game archive (${archiveResponse.status}).`);
      const data = await archiveResponse.json();
      const archiveGames = data.games || [];
      for (let offset = 0; offset < archiveGames.length; offset += 100) {
        if (archiveController.signal.aborted) throw new Error("Profile analysis cancelled.");
        const pgn = archiveGames.slice(offset, offset + 100).map(entry => entry.pgn || "").filter(Boolean).join("\n\n");
        if (!pgn) continue;
        const batchProfile = parsePgnProfile(pgn, username, { source: "Chess.com", allowEmpty: true });
        profile = mergeProfileSummaries(profile, batchProfile);
        updateArchiveStatus();
        await yieldToBrowser();
      }
      if (archiveController.signal.aborted) throw new Error("Profile analysis cancelled.");
      finishedArchives++;
      updateArchiveStatus();
    };
    const archiveWorker = async () => {
      while (!failure && !archiveController.signal.aborted) {
        const archiveIndex = nextArchiveIndex++;
        if (archiveIndex >= archiveUrls.length) return;
        try {
          await loadArchive(archiveIndex);
        } catch (error) {
          if (signal && signal.aborted) {
            failure = failure || new Error("Profile analysis cancelled.");
            return;
          }
          failedArchives++;
          finishedArchives++;
          if (archiveFailureDetails.length < 3) {
            archiveFailureDetails.push(error.message || "A monthly archive could not be loaded.");
          }
          updateArchiveStatus();
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: concurrency }, archiveWorker));
    } finally {
      if (signal) signal.removeEventListener("abort", abortArchives);
    }
    if (failure) throw failure;
    if (signal && signal.aborted) throw new Error("Profile analysis cancelled.");
    if (!profile) {
      const archiveDetail = archiveFailureDetails[0] ? ` First error: ${archiveFailureDetails[0]}` : "";
      throw new Error(failedArchives
        ? `Could not load any usable Chess.com archives (${failedArchives} of ${archiveUrls.length} failed).${archiveDetail}`
        : `No readable Chess.com games matching "${username}" were found.`);
    }
    profile.archiveFailures = failedArchives;
    profile.archiveFailureDetails = archiveFailureDetails;
    profile.historyComplete = failedArchives === 0;
    return profile;
  }

  function waitForStockfishReady(signal) {
    return new Promise((resolve, reject) => {
      let timer = null;
      const cleanup = () => {
        if (timer !== null) clearTimeout(timer);
        signal.removeEventListener("abort", onAbort);
      };
      const onAbort = () => {
        cleanup();
        reject(new Error("Profile analysis cancelled."));
      };
      const check = () => {
        if (signal.aborted) {
          onAbort();
          return;
        }
        if (state.stockfishReady && state.stockfishWorker) {
          cleanup();
          resolve();
          return;
        }
        if (state.stockfishFailed && !state.stockfishLoading &&
            state.stockfishRecoveryTimer === null && !state.stockfishWorker) {
          cleanup();
          reject(new Error("Stockfish is unavailable. Retry the engine, then analyze this profile again."));
          return;
        }
        timer = setTimeout(check, 250);
      };
      signal.addEventListener("abort", onAbort, { once: true });
      check();
    });
  }

  function terminalPositionEvaluation(position) {
    if (position.in_checkmate()) {
      return { whiteScoreCp: position.turn() === "w" ? -12000 : 12000 };
    }
    return position.game_over() ? { whiteScoreCp: 0 } : null;
  }

  function selectProfileAccuracySamples(samples) {
    const selected = [];
    const phases = ["opening", "middlegame", "endgame"];
    const samplesByPhase = new Map(phases.map((phase) => [
      phase,
      samples.filter((sample) => sample.phase === phase)
    ]));
    const selectedCounts = new Map(phases.map((phase) => [phase, 0]));
    let remainingCount = Math.min(
      maximumProfileAccuracySamples,
      Array.from(samplesByPhase.values()).reduce((total, phaseSamples) => total + phaseSamples.length, 0)
    );

    while (remainingCount > 0) {
      const availablePhases = phases.filter(
        (phase) => selectedCounts.get(phase) < samplesByPhase.get(phase).length
      );
      const phaseAllocation = Math.max(1, Math.floor(remainingCount / availablePhases.length));
      for (const phase of availablePhases) {
        const remainingInPhase = samplesByPhase.get(phase).length - selectedCounts.get(phase);
        const allocation = Math.min(remainingInPhase, phaseAllocation, remainingCount);
        selectedCounts.set(phase, selectedCounts.get(phase) + allocation);
        remainingCount -= allocation;
      }
    }

    for (const phase of phases) {
      const phaseSamples = samplesByPhase.get(phase);
      const sampleCount = selectedCounts.get(phase);
      for (let index = 0; index < sampleCount; index++) {
        const sampleIndex = Math.floor((index + 0.5) * phaseSamples.length / sampleCount);
        selected.push(phaseSamples[sampleIndex]);
      }
    }
    return selected;
  }

  function evaluateProfilePosition(fen, signal, evaluationCache, timeMs = 100) {
    if (signal.aborted) return Promise.reject(new Error("Profile analysis cancelled."));
    const cacheKey = String(fen).split(/\s+/).slice(0, 5).join(" ");
    const cachedEvaluation = evaluationCache.get(cacheKey);
    if (cachedEvaluation) return Promise.resolve(cachedEvaluation);

    const position = new Chess(fen);
    const terminalEvaluation = terminalPositionEvaluation(position);
    if (terminalEvaluation) {
      evaluationCache.set(cacheKey, terminalEvaluation);
      return Promise.resolve(terminalEvaluation);
    }
    if (!state.stockfishReady || !state.stockfishWorker) {
      return Promise.reject(new Error("Stockfish is not ready to analyze profile positions."));
    }

    const legalMoves = position.moves({ verbose: true });
    if (!legalMoves.length) return Promise.reject(new Error("Could not find legal moves for a sampled PGN position."));
    const request = {
      type: "search",
      searchId: ++state.activeSearchId,
      fen,
      legalMoves,
      rating: 3600,
      style: "universal",
      mode: "standard",
      analysis: true,
      timeMs
    };

    return new Promise((resolve, reject) => {
      const worker = state.stockfishWorker;
      const waiter = {
        searchId: request.searchId,
        resolve,
        reject,
        cleanup: () => signal.removeEventListener("abort", onAbort)
      };
      const onAbort = () => {
        if (state.profileAnalysisWaiter !== waiter) return;
        state.profileAnalysisWaiter = null;
        clearSearchWatchdog();
        if (state.stockfishWorker === worker && state.stockfishSearchId === request.searchId) {
          try {
            worker.postMessage({ type: "stop", searchId: request.searchId });
          } catch (error) {
            handleStockfishFailure(error.message || "Could not stop the profile analysis search.");
          }
        }
        state.activeSearchId++;
        state.stockfishSearchId = null;
        state.activeSearchRequest = null;
        state.activeSearchEngine = null;
        waiter.cleanup();
        reject(new Error("Profile analysis cancelled."));
      };

      state.profileAnalysisWaiter = waiter;
      state.activeSearchRequest = request;
      state.activeSearchEngine = "stockfish";
      state.stockfishSearchId = request.searchId;
      signal.addEventListener("abort", onAbort, { once: true });
      armSearchWatchdog(request);
      try {
        worker.postMessage(request);
      } catch (error) {
        handleStockfishFailure(error.message || "Could not start profile position analysis.");
      }
    }).then((evaluation) => {
      if (Number.isFinite(evaluation.whiteScoreCp)) {
        evaluationCache.set(cacheKey, evaluation);
        return evaluation;
      }
      if (timeMs < 800) return evaluateProfilePosition(fen, signal, evaluationCache, timeMs * 4);
      throw new Error("Stockfish returned no position score after repeated searches.");
    });
  }

  function expectedScore(centipawns) {
    const score = Math.max(-12000, Math.min(12000, Number(centipawns) || 0));
    return 1 / (1 + Math.exp(-score / 400));
  }

  async function analyzeProfileAccuracy(profile, signal) {
    if (state.gameStarted && !state.gameOver) {
      throw new Error("Finish the active game before running engine-based profile accuracy analysis.");
    }
    const samples = selectProfileAccuracySamples(profile.accuracySamples || []);
    if (!samples.length) throw new Error("No representative moves were available for accuracy analysis.");

    state.profileAccuracyAnalyzing = true;
    $("platform").disabled = true;
    $("player-name").disabled = true;
    $("pgn-file").disabled = true;
    updateGameStartButtons();
    $("profile-message").textContent =
      `Waiting for Stockfish to estimate accuracy from ${samples.length} representative positions…`;
    try {
      if (state.activeSearchRequest && state.stockfishWorker) {
        const activeRequest = state.activeSearchRequest;
        state.stockfishWorker.postMessage({ type: "stop", searchId: activeRequest.searchId });
        clearSearchWatchdog();
        state.activeSearchId++;
        state.stockfishSearchId = null;
        state.activeSearchRequest = null;
        state.activeSearchEngine = null;
      }
      await waitForStockfishReady(signal);

      const totals = {
        opening: { score: 0, count: 0 },
        middlegame: { score: 0, count: 0 },
        endgame: { score: 0, count: 0 },
        overall: { score: 0, count: 0 }
      };
      const evaluationCache = new Map();
      profile.accuracy = Object.fromEntries(
        Object.keys(totals).map(phase => [phase, { score: null, count: 0 }])
      );
      for (let index = 0; index < samples.length; index++) {
        if (signal.aborted) throw new Error("Profile analysis cancelled.");
        const sample = samples[index];
        const before = await evaluateProfilePosition(sample.beforeFen, signal, evaluationCache);
        const after = await evaluateProfilePosition(sample.afterFen, signal, evaluationCache);
        if (Number.isFinite(before.whiteScoreCp) && Number.isFinite(after.whiteScoreCp)) {
          const sign = sample.color === "w" ? 1 : -1;
          const lostScore = Math.max(
            0,
            expectedScore(before.whiteScoreCp * sign) - expectedScore(after.whiteScoreCp * sign)
          );
          const accuracy = Math.max(0, Math.min(100, (1 - lostScore) * 100));
          totals[sample.phase].score += accuracy;
          totals[sample.phase].count++;
          totals.overall.score += accuracy;
          totals.overall.count++;
          for (const phase of [sample.phase, "overall"]) {
            const result = totals[phase];
            profile.accuracy[phase] = { score: result.score / result.count, count: result.count };
          }
        }
        if (index % 8 === 0 || index === samples.length - 1) {
          $("profile-message").textContent =
            `Estimating move accuracy · ${index + 1} of ${samples.length} representative positions`;
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      profile.accuracy = Object.fromEntries(
        Object.entries(totals).map(([phase, result]) => [
          phase,
          { score: result.count ? result.score / result.count : null, count: result.count }
        ])
      );
      profile.accuracySamples = [];
    } finally {
      state.profileAccuracyAnalyzing = false;
      $("platform").disabled = false;
      $("player-name").disabled = false;
      $("pgn-file").disabled = false;
      updateGameStartButtons();
    }
  }

  function openingLeader(stats, worst = false) {
    const entries = Object.entries(stats || {}).filter(([, result]) => result.games > 0);
    if (!entries.length) return "No completed games";
    entries.sort((left, right) => {
      const leftScore = left[1].points / left[1].games;
      const rightScore = right[1].points / right[1].games;
      return worst ? leftScore - rightScore || right[1].games - left[1].games
        : rightScore - leftScore || right[1].games - left[1].games;
    });
    const [opening, result] = entries[0];
    return `${opening} · ${Math.round((result.points / result.games) * 100)}% (${result.games} games)`;
  }

  function chessComArchiveProxyPath(archiveUrl, username) {
    const url = new URL(archiveUrl);
    const match = url.pathname.match(/^\/pub\/player\/([A-Za-z0-9_-]{1,60})\/games\/(\d{4})\/(\d{2})$/);
    if (url.origin !== "https://api.chess.com" || !match ||
        match[1].toLocaleLowerCase() !== username.toLocaleLowerCase() ||
        Number(match[3]) < 1 || Number(match[3]) > 12 || url.search || url.hash) {
      throw new Error("Chess.com returned an invalid monthly archive URL.");
    }
    return `/api/chesscom${url.pathname}`;
  }

  function showProfile(profile) {
    state.profile = profile;
    $("profile-results").hidden = false;
    $("profile-summary").textContent = `${profile.name} · ${profile.source} · suggested ${profile.style}`;
    $("profile-games").textContent = String(profile.games);
    $("profile-captures").textContent = profile.avgCaptures.toFixed(1);
    $("profile-checks").textContent = profile.avgChecks.toFixed(1);
    $("profile-center").textContent = `${Math.round(profile.features.centralRate * 100)}%`;
    $("profile-tactics").textContent = `${Math.round(profile.features.tacticalRate * 100)}%`;
    $("profile-gambits").textContent = profile.avgGambits.toFixed(1);
    $("profile-score").textContent = profile.accuracy && profile.accuracy.overall.score !== null
      ? profile.accuracy.overall.score.toFixed(0)
      : "—";
    for (const phase of ["opening", "middlegame", "endgame"]) {
      const result = profile.accuracy && profile.accuracy[phase];
      $(`profile-${phase}-accuracy`).textContent =
        result && result.score !== null ? `${result.score.toFixed(0)}%` : "Unavailable";
      $(`profile-${phase}-accuracy`).title =
        result && result.count ? `${result.count} representative move samples` :
          profile.accuracyError ? `Analysis incomplete: ${profile.accuracyError}` : "No player moves sampled in this phase";
    }
    $("profile-best-white").textContent = openingLeader(profile.openingStats && profile.openingStats.w);
    $("profile-worst-white").textContent = openingLeader(profile.openingStats && profile.openingStats.w, true);
    $("profile-best-black").textContent = openingLeader(profile.openingStats && profile.openingStats.b);
    $("profile-worst-black").textContent = openingLeader(profile.openingStats && profile.openingStats.b, true);
    $("profile-best-endgame-white").textContent = openingLeader(profile.endgameStats && profile.endgameStats.w);
    $("profile-worst-endgame-white").textContent = openingLeader(profile.endgameStats && profile.endgameStats.w, true);
    $("profile-best-endgame-black").textContent = openingLeader(profile.endgameStats && profile.endgameStats.b);
    $("profile-worst-endgame-black").textContent = openingLeader(profile.endgameStats && profile.endgameStats.b, true);
    $("profile-breakdown").textContent =
      `Phase move samples — opening ${profile.features.phases.opening.moves}, middlegame ${profile.features.phases.middlegame.moves}, endgame ${profile.features.phases.endgame.moves}. ` +
      `Development moves ${Math.round(profile.features.developmentRate * 100)}% · sacrifices ${Math.round(profile.features.sacrificeRate * 100)}% · inferred style ${profile.style}. Gambits count opening pawns offered and captured without an immediate recapture.`;
    $("profile-style").value = profile.style;
    updateProfileRatingForClock();
    const historyDescription = profile.historyComplete
      ? `Analyzed ${profile.games} readable games across ${profile.name}'s available public standard-chess history.`
      : profile.archiveFailures
        ? `Analyzed ${profile.games} readable games; ${profile.archiveFailures} Chess.com archive(s) could not be loaded.`
        : `Analyzed ${profile.games} games from the supplied PGN as ${profile.name}.`;
    const skippedGames = profile.unreadableGames
      ? ` Skipped ${profile.unreadableGames} unreadable or unsupported game PGNs.`
      : "";
    const accuracyDescription = profile.accuracyError
      ? ` Engine-based accuracy could not be completed: ${profile.accuracyError}`
      : " Accuracy and the 0–100 score are estimates from up to 1,500 evenly distributed representative positions across the opening, middlegame, and endgame, evaluated by Stockfish; they are not official platform scores.";
    const ratingDescription = profile.botRating
      ? ""
      : " No Elo tags were found in the analyzed games, so the automatic mirror rating and play button remain unavailable.";
    const warnings = [`${historyDescription}${skippedGames} Repeated opening choices, phase tendencies, and game results inform the profile; your selected style is an additional focus.${accuracyDescription}${ratingDescription}`];
    $("profile-message").textContent = warnings.join(" ");
    updateGameStartButtons();
  }

  function beginProfileRequest(controller) {
    state.profileAbortController = controller;
    state.profile = null;
    $("profile-results").hidden = true;
    $("analyze-player").disabled = false;
    $("analyze-player").textContent = "Cancel analysis";
    updateGameStartButtons();
  }

  function finishProfileRequest(requestId) {
    if (requestId !== state.profileRequestId) return;
    state.profileAbortController = null;
    $("analyze-player").disabled = false;
    $("analyze-player").textContent = "Analyze games";
  }

  async function completeProfileAnalysis(profile, requestId, controller) {
    if (requestId !== state.profileRequestId) return;
    try {
      await analyzeProfileAccuracy(profile, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) throw error;
      profile.accuracyError = error.message || "Stockfish could not score the sampled positions.";
    }
    if (requestId !== state.profileRequestId) return;
    showProfile(profile);
  }

  async function analyzeProfile() {
    const requestId = ++state.profileRequestId;
    const controller = new AbortController();
    beginProfileRequest(controller);
    const platform = $("platform").value;
    const username = $("player-name").value.trim();
    const sourceLabel = platform === "chesscom" ? "Chess.com" : platform === "lichess" ? "Lichess" : "FIDE PGN";
    $("profile-message").textContent = `Loading ${sourceLabel} games…`;
    try {
      const profile = await fetchProfileGames(platform, username, controller.signal);
      if (requestId !== state.profileRequestId) return;
      await completeProfileAnalysis(profile, requestId, controller);
    } catch (error) {
      if (requestId !== state.profileRequestId) return;
      $("profile-message").textContent = error.message || "Could not analyze games.";
    } finally {
      finishProfileRequest(requestId);
    }
  }

  function readPgnFile(file) {
    if (!file) return;
    if (state.profileAbortController) state.profileAbortController.abort();
    const requestId = ++state.profileRequestId;
    const controller = new AbortController();
    beginProfileRequest(controller);
    const name = $("player-name").value.trim();
    $("profile-message").textContent = "Reading PGN file…";
    const reader = new FileReader();
    reader.onload = async () => {
      if (requestId !== state.profileRequestId) return;
      try {
        if (controller.signal.aborted) throw new Error("Profile analysis cancelled.");
        const profile = parsePgnProfile(String(reader.result || ""), name, { source: "PGN import" });
        await completeProfileAnalysis(profile, requestId, controller);
      } catch (error) {
        $("profile-message").textContent = error.message || "Could not read the PGN file.";
      } finally {
        finishProfileRequest(requestId);
      }
    };
    reader.onerror = () => {
      if (requestId !== state.profileRequestId) return;
      $("profile-message").textContent = "The selected PGN file could not be read.";
      finishProfileRequest(requestId);
    };
    reader.onabort = () => {
      if (requestId !== state.profileRequestId) return;
      $("profile-message").textContent = "Profile analysis cancelled.";
      finishProfileRequest(requestId);
    };
    controller.signal.addEventListener("abort", () => {
      if (reader.readyState === FileReader.LOADING) reader.abort();
    }, { once: true });
    reader.readAsText(file);
  }

  function invalidateProfile() {
    state.profileRequestId++;
    if (state.profileAbortController) {
      state.profileAbortController.abort();
      state.profileAbortController = null;
    }
    state.profile = null;
    $("analyze-player").disabled = false;
    $("analyze-player").textContent = "Analyze games";
    updateGameStartButtons();
    $("profile-results").hidden = true;
    $("profile-message").textContent = "Player changed · analyze the new name to build its profile.";
  }

  function init() {
    if (typeof Chess !== "function") {
      status("Chess rules library failed to load");
      $("new-game").disabled = true;
      return;
    }
    document.querySelectorAll(".main-tab").forEach(tab => tab.addEventListener("click", () => setMainPanel(tab.dataset.panel)));
    document.querySelectorAll(".subtab").forEach(tab => tab.addEventListener("click", () => setSubPanel(tab.dataset.subpanel)));
    document.querySelectorAll(".palette").forEach(button => button.addEventListener("click", () => applyPalette(button.dataset.palette)));
    $("rating").addEventListener("input", event => {
      state.rating = updateStandardRating(event.target.value, !state.gameStarted || state.gameOver);
    });
    $("adaptive-rating").addEventListener("input", event => updateRating(event.target.value, "adaptive-rating-value"));
    $("time-control").addEventListener("change", () => syncTimeControls("main"));
    $("profile-time-control").addEventListener("change", () => syncTimeControls("profile"));
    $("custom-seconds").addEventListener("input", () => syncTimeControls("main"));
    $("custom-increment").addEventListener("input", () => syncTimeControls("main"));
    $("profile-custom-seconds").addEventListener("input", () => syncTimeControls("profile"));
    $("profile-custom-increment").addEventListener("input", () => syncTimeControls("profile"));
    for (const mode of ["standard", "adaptive", "profile"]) {
      $(optionId("eval-bar", mode)).addEventListener("change", () => {
        if (mode === state.gameMode) renderBoard();
      });
      $(optionId("premoves", mode)).addEventListener("change", event => {
        if (mode !== state.gameMode) return;
        if (!event.target.checked) {
          state.premoves = [];
          state.selected = null;
          state.legalTargets = [];
        }
        renderBoard();
      });
    }
    $("game-eval-bar").addEventListener("change", event => {
      $(optionId("eval-bar")).checked = event.target.checked;
      renderBoard();
    });
    $("clear-premoves").addEventListener("click", () => {
      state.premoves = [];
      renderBoard();
      status("Premoves cleared");
    });
    $("hint-button").addEventListener("click", requestHint);
    $("undo-move").addEventListener("click", undoMove);
    $("retry-stockfish").addEventListener("click", retryStockfish);
    $("flip-board").addEventListener("click", () => {
      state.boardFlipped = !state.boardFlipped;
      renderBoard();
    });
    $("style").addEventListener("change", event => {
      if (state.gameStarted && !state.gameOver) return;
      state.style = event.target.value;
      $("opponent-detail").textContent = `Rated ${state.rating} · ${event.target.options[event.target.selectedIndex].text.split(" —")[0]}`;
    });
    $("new-game").addEventListener("click", () => {
      state.gameMode = "standard";
      startGame("standard");
    });
    $("adaptive-game").addEventListener("click", () => {
      state.gameMode = "adaptive";
      setMainPanel("panel-play");
      startGame("adaptive");
    });
    $("analyze-player").addEventListener("click", () => {
      if (state.profileAbortController) {
        state.profileAbortController.abort();
        return;
      }
      analyzeProfile();
    });
    $("pgn-file").addEventListener("change", event => readPgnFile(event.target.files[0]));
    $("platform").addEventListener("change", invalidateProfile);
    $("player-name").addEventListener("input", invalidateProfile);
    $("play-profile").addEventListener("click", () => {
      if (!hasPlayableProfile()) return;
      state.gameMode = "profile";
      setMainPanel("panel-play");
      startGame("profile");
    });
    $("board").addEventListener("pointerdown", beginBoardPointer);
    $("board").addEventListener("click", handleBoardClick);
    document.addEventListener("pointermove", moveBoardPointer, { passive: false });
    document.addEventListener("pointerup", endBoardPointer);
    document.addEventListener("pointercancel", cancelBoardPointer);
    document.addEventListener("lostpointercapture", cancelBoardPointer);
    state.rating = updateStandardRating($("rating").value, true);
    updateRating($("adaptive-rating").value, "adaptive-rating-value");
    syncTimeControls("main");
    applyPalette("moss");
    renderAll();
    setInterval(tickClock, 100);
    updateGameStartButtons();
    initializeStockfishWorker();
    window.addEventListener("beforeunload", () => {
      if (state.stockfishLoadTimer !== null) clearTimeout(state.stockfishLoadTimer);
      if (state.stockfishRecoveryTimer !== null) clearTimeout(state.stockfishRecoveryTimer);
      clearStockfishHealthChecks();
      if (state.stockfishWorker) state.stockfishWorker.terminate();
    });
  }

  init();
})();
