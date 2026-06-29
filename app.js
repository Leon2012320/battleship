/* ============================================================
   SCHIFFE VERSENKEN · "Sonar Command"
   Hotseat für zwei Spieler – abwechselnde Züge auf einem Gerät.
   Reines Vanilla-JS, kein Backend nötig.
   ============================================================ */
"use strict";

const SIZE = 10;
const COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
const FLEET = [
  { key: "carrier",    name: "Flugzeugträger", size: 5 },
  { key: "battleship", name: "Schlachtschiff", size: 4 },
  { key: "cruiser",    name: "Kreuzer",        size: 3 },
  { key: "submarine",  name: "U-Boot",         size: 3 },
  { key: "destroyer",  name: "Zerstörer",      size: 2 },
];

/* ---------------- Zustand ---------------- */
const state = {
  players: [],
  current: 0,          // wer ist am Zug
  rules: { extraTurnOnHit: false },
  place: { player: 0, selected: null, orientation: "h" },
  busy: false,         // sperrt Eingaben während Animationen/Übergaben
};

/* ---------------- Audio (WebAudio-Synth) ---------------- */
const sound = {
  ctx: null,
  enabled: true,
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },
  tone(freq, dur, type = "sine", vol = 0.2, slideTo = null) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  },
  ping()  { this.tone(880, 0.18, "sine", 0.18, 440); },
  splash(){ this.tone(320, 0.22, "triangle", 0.16, 160); },
  hit()   { this.tone(180, 0.35, "sawtooth", 0.22, 60); },
  sunk()  { this.tone(140, 0.5, "square", 0.2, 50); },
  win()   { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, "triangle", 0.2), i * 130)); },
};

/* ---------------- DOM-Helfer ---------------- */
const $ = (sel) => document.querySelector(sel);
const screens = {
  menu: $("#screen-menu"),
  placement: $("#screen-placement"),
  pass: $("#screen-pass"),
  battle: $("#screen-battle"),
};

function show(name) {
  Object.values(screens).forEach((s) => s.classList.remove("is-active"));
  screens[name].classList.add("is-active");
  window.scrollTo({ top: 0 });
}

/* ---------------- Spieler / Bretter ---------------- */
function makePlayer(name) {
  const grid = [];
  for (let r = 0; r < SIZE; r++) {
    grid.push(Array.from({ length: SIZE }, () => ({ ship: null, fired: false })));
  }
  return {
    name,
    grid,
    ships: FLEET.map((f) => ({ ...f, cells: [], orientation: "h", placed: false })),
  };
}

function shipCells(r, c, size, orientation) {
  const cells = [];
  for (let i = 0; i < size; i++) {
    cells.push(orientation === "h" ? [r, c + i] : [r + i, c]);
  }
  return cells;
}

function inBounds(r, c) { return r >= 0 && r < SIZE && c >= 0 && c < SIZE; }

function canPlace(player, cells) {
  return cells.every(([r, c]) => inBounds(r, c) && !player.grid[r][c].ship);
}

function placeShip(player, shipKey, r, c, orientation) {
  const ship = player.ships.find((s) => s.key === shipKey);
  const cells = shipCells(r, c, ship.size, orientation);
  if (!canPlace(player, cells)) return false;
  cells.forEach(([rr, cc]) => (player.grid[rr][cc].ship = shipKey));
  ship.cells = cells;
  ship.orientation = orientation;
  ship.placed = true;
  return true;
}

function removeShip(player, shipKey) {
  const ship = player.ships.find((s) => s.key === shipKey);
  ship.cells.forEach(([r, c]) => (player.grid[r][c].ship = null));
  ship.cells = [];
  ship.placed = false;
}

function randomizeFleet(player) {
  player.ships.forEach((s) => removeShip(player, s.key));
  player.ships.forEach((ship) => {
    let done = false;
    while (!done) {
      const orientation = Math.random() < 0.5 ? "h" : "v";
      const r = Math.floor(Math.random() * SIZE);
      const c = Math.floor(Math.random() * SIZE);
      done = placeShip(player, ship.key, r, c, orientation);
    }
  });
}

function shipSunk(player, ship) {
  return ship.placed && ship.cells.every(([r, c]) => player.grid[r][c].fired);
}
function shipsRemaining(player) {
  return player.ships.filter((s) => !shipSunk(player, s)).length;
}
function allSunk(player) {
  return player.ships.every((s) => shipSunk(player, s));
}

/* ---------------- Brett-DOM aufbauen ---------------- */
function buildBoard(container) {
  container.innerHTML = "";
  const corner = document.createElement("div");
  corner.className = "lbl";
  container.appendChild(corner);
  for (let c = 0; c < SIZE; c++) {
    const l = document.createElement("div");
    l.className = "lbl";
    l.textContent = COLS[c];
    container.appendChild(l);
  }
  for (let r = 0; r < SIZE; r++) {
    const rl = document.createElement("div");
    rl.className = "lbl";
    rl.textContent = r + 1;
    container.appendChild(rl);
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cell";
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.disabled = true;
      container.appendChild(cell);
    }
  }
}
function cellAt(container, r, c) {
  return container.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
}

/* ============================================================
   MENÜ
   ============================================================ */
function initMenu() {
  $("#menu-form").addEventListener("submit", (e) => {
    e.preventDefault();
    sound.ensure();
    const p1 = $("#p1name").value.trim() || "Spieler 1";
    const p2 = $("#p2name").value.trim() || "Spieler 2";
    state.players = [makePlayer(p1), makePlayer(p2)];
    state.rules.extraTurnOnHit = $("#opt-extra").checked;
    startPlacement(0);
  });

  $("#soundToggle").addEventListener("click", () => {
    sound.enabled = !sound.enabled;
    const btn = $("#soundToggle");
    btn.setAttribute("aria-pressed", String(sound.enabled));
    btn.querySelector(".sound-icon").textContent = sound.enabled ? "🔊" : "🔇";
    if (sound.enabled) sound.ping();
  });
}

/* ============================================================
   PLATZIERUNGS-PHASE
   ============================================================ */
const placeBoard = $("#place-board");

function startPlacement(playerIndex) {
  state.place.player = playerIndex;
  state.place.orientation = "h";
  const player = state.players[playerIndex];
  state.place.selected = player.ships.find((s) => !s.placed)?.key ?? null;

  $("#place-name").textContent = player.name;
  $("#place-tag").textContent = `Aufstellung · ${playerIndex + 1}/2`;

  buildBoard(placeBoard);
  attachPlacementHandlers();
  renderPlacement();
  show("placement");
}

function attachPlacementHandlers() {
  placeBoard.querySelectorAll(".cell").forEach((cell) => {
    const r = +cell.dataset.r;
    const c = +cell.dataset.c;
    cell.disabled = false;
    cell.addEventListener("mouseenter", () => showPreview(r, c));
    cell.addEventListener("mouseleave", clearPreview);
    cell.addEventListener("focus", () => showPreview(r, c));
    cell.addEventListener("blur", clearPreview);
    cell.addEventListener("contextmenu", (e) => { e.preventDefault(); rotate(); });
    cell.addEventListener("click", () => tryPlaceAt(r, c));
  });
}

function clearPreview() {
  placeBoard.querySelectorAll(".preview-ok, .preview-bad").forEach((el) => {
    el.classList.remove("preview-ok", "preview-bad");
  });
}

function showPreview(r, c) {
  clearPreview();
  const sel = state.place.selected;
  if (!sel) return;
  const player = state.players[state.place.player];
  const ship = player.ships.find((s) => s.key === sel);
  const cells = shipCells(r, c, ship.size, state.place.orientation);
  const ok = canPlace(player, cells);
  cells.forEach(([rr, cc]) => {
    if (!inBounds(rr, cc)) return;
    const el = cellAt(placeBoard, rr, cc);
    if (el) el.classList.add(ok ? "preview-ok" : "preview-bad");
  });
}

function tryPlaceAt(r, c) {
  const sel = state.place.selected;
  if (!sel) return;
  const player = state.players[state.place.player];
  if (placeShip(player, sel, r, c, state.place.orientation)) {
    sound.ping();
    state.place.selected = player.ships.find((s) => !s.placed)?.key ?? null;
    clearPreview();
    renderPlacement();
    showPreview(r, c);
  } else {
    sound.splash();
  }
}

function rotate() {
  state.place.orientation = state.place.orientation === "h" ? "v" : "h";
  const hovered = placeBoard.querySelector(".preview-ok, .preview-bad");
  if (hovered) showPreview(+hovered.dataset.r, +hovered.dataset.c);
}

function renderPlacement() {
  const player = state.players[state.place.player];

  // Brettzellen zurücksetzen und Schiffe einzeichnen
  placeBoard.querySelectorAll(".cell").forEach((el) => {
    el.classList.remove("ship");
  });
  player.ships.forEach((ship) => {
    ship.cells.forEach(([r, c]) => cellAt(placeBoard, r, c)?.classList.add("ship"));
  });

  // Dock
  const list = $("#dock-list");
  list.innerHTML = "";
  player.ships.forEach((ship) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dock-ship";
    if (ship.placed) btn.classList.add("is-placed");
    if (ship.key === state.place.selected) btn.classList.add("is-selected");

    const pips = document.createElement("span");
    pips.className = "dock-pips";
    for (let i = 0; i < ship.size; i++) {
      const p = document.createElement("span");
      p.className = "dock-pip";
      pips.appendChild(p);
    }
    const info = document.createElement("span");
    info.className = "dock-info";
    info.innerHTML = `<span class="dock-name">${ship.name}</span><span class="dock-size">Länge ${ship.size}</span>`;

    const check = document.createElement("span");
    check.className = "dock-check";
    check.textContent = "✓";

    btn.append(pips, info, check);
    btn.addEventListener("click", () => {
      if (ship.placed) removeShip(player, ship.key);
      state.place.selected = ship.key;
      renderPlacement();
    });
    li.appendChild(btn);
    list.appendChild(li);
  });

  const ready = player.ships.every((s) => s.placed);
  $("#btn-ready").disabled = !ready;
}

function initPlacementControls() {
  $("#btn-rotate").addEventListener("click", rotate);
  $("#btn-reset").addEventListener("click", () => {
    const player = state.players[state.place.player];
    player.ships.forEach((s) => removeShip(player, s.key));
    state.place.selected = player.ships[0].key;
    renderPlacement();
  });
  $("#btn-random").addEventListener("click", () => {
    const player = state.players[state.place.player];
    randomizeFleet(player);
    state.place.selected = null;
    sound.ping();
    renderPlacement();
  });
  $("#btn-ready").addEventListener("click", () => {
    if (state.place.player === 0) {
      // Übergabe an Spieler 2 zum Platzieren
      goToPass(state.players[1].name, () => startPlacement(1));
    } else {
      // Beide bereit -> Gefecht beginnt mit Spieler 1
      state.current = 0;
      goToPass(state.players[0].name, () => startBattle());
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "r" && screens.placement.classList.contains("is-active")) {
      rotate();
    }
  });
}

/* ============================================================
   ÜBERGABE-SCREEN
   ============================================================ */
let passCallback = null;
function goToPass(name, cb) {
  passCallback = cb;
  $("#pass-name").textContent = name;
  show("pass");
}
function initPass() {
  $("#btn-reveal").addEventListener("click", () => {
    const cb = passCallback;
    passCallback = null;
    if (cb) cb();
  });
}

/* ============================================================
   GEFECHTS-PHASE
   ============================================================ */
const enemyBoard = $("#enemy-board");
const ownBoard = $("#own-board");

function opponentIndex() { return state.current === 0 ? 1 : 0; }

function startBattle() {
  state.busy = false;
  buildBoard(enemyBoard);
  buildBoard(ownBoard);
  attachFireHandlers();
  renderBattle();
  $("#battle-msg").textContent = "Feuer frei – wähle ein Zielfeld.";
  show("battle");
}

function attachFireHandlers() {
  enemyBoard.querySelectorAll(".cell").forEach((cell) => {
    cell.addEventListener("click", () => fire(+cell.dataset.r, +cell.dataset.c));
  });
}

function renderBattle() {
  const me = state.players[state.current];
  const foe = state.players[opponentIndex()];

  $("#turn-name").textContent = me.name;

  // Feindgewässer: nur beschossene Felder zeigen
  enemyBoard.querySelectorAll(".cell").forEach((el) => {
    const r = +el.dataset.r, c = +el.dataset.c;
    const cell = foe.grid[r][c];
    el.classList.remove("hit", "miss", "sunk");
    el.disabled = false;
    if (cell.fired) {
      el.disabled = true;
      if (cell.ship) {
        const ship = foe.ships.find((s) => s.key === cell.ship);
        el.classList.add(shipSunk(foe, ship) ? "sunk" : "hit");
      } else {
        el.classList.add("miss");
      }
    }
  });

  // Eigene Flotte: Schiffe + erlittene Treffer
  ownBoard.querySelectorAll(".cell").forEach((el) => {
    const r = +el.dataset.r, c = +el.dataset.c;
    const cell = me.grid[r][c];
    el.classList.remove("ship", "hit", "miss", "sunk");
    el.disabled = true;
    if (cell.ship) {
      const ship = me.ships.find((s) => s.key === cell.ship);
      if (cell.fired) el.classList.add(shipSunk(me, ship) ? "sunk" : "hit");
      else el.classList.add("ship");
    } else if (cell.fired) {
      el.classList.add("miss");
    }
  });

  $("#enemy-status").textContent = `Schiffe übrig: ${shipsRemaining(foe)}`;
  $("#own-status").textContent = `Intakt: ${shipsRemaining(me)}`;
  renderFleetStatus(me);
}

function renderFleetStatus(me) {
  const box = $("#fleet-status");
  box.innerHTML = "";
  me.ships.forEach((ship) => {
    const row = document.createElement("div");
    row.className = "fleet-row";
    const sunk = shipSunk(me, ship);
    if (sunk) row.classList.add("is-sunk");

    const label = document.createElement("span");
    label.textContent = ship.name;
    const pips = document.createElement("span");
    pips.className = "fleet-pips";
    ship.cells.forEach(([r, c]) => {
      const p = document.createElement("span");
      p.className = "fleet-pip";
      if (me.grid[r][c].fired) p.classList.add("is-hit");
      pips.appendChild(p);
    });
    row.append(label, pips);
    box.appendChild(row);
  });
}

function spawnPing(r, c, type) {
  const el = cellAt(enemyBoard, r, c);
  if (!el) return;
  const ping = document.createElement("span");
  ping.className = `ping ping--${type}`;
  el.appendChild(ping);
  setTimeout(() => ping.remove(), 700);
}

function fire(r, c) {
  if (state.busy) return;
  const foe = state.players[opponentIndex()];
  const cell = foe.grid[r][c];
  if (cell.fired) return;

  cell.fired = true;
  const isHit = !!cell.ship;
  spawnPing(r, c, isHit ? "hit" : "miss");

  let message;
  if (isHit) {
    const ship = foe.ships.find((s) => s.key === cell.ship);
    if (shipSunk(foe, ship)) {
      message = `Versenkt! ${foe.name}s ${ship.name} ist im Meer verschwunden.`;
      sound.sunk();
    } else {
      message = `Treffer auf ${COLS[c]}${r + 1}!`;
      sound.hit();
    }
  } else {
    message = `Wasser bei ${COLS[c]}${r + 1}.`;
    sound.splash();
  }
  $("#battle-msg").textContent = message;
  renderBattle();

  // Sieg?
  if (allSunk(foe)) {
    state.busy = true;
    setTimeout(() => endGame(state.current), 700);
    return;
  }

  // Zug wechseln (oder bei Treffer weiterfeuern)
  state.busy = true;
  if (state.rules.extraTurnOnHit && isHit) {
    setTimeout(() => {
      state.busy = false;
      $("#battle-msg").textContent = message + " Du bist nochmal dran!";
    }, 650);
  } else {
    setTimeout(() => {
      state.current = opponentIndex();
      goToPass(state.players[state.current].name, () => startBattle());
    }, 850);
  }
}

/* ============================================================
   SPIELENDE
   ============================================================ */
function endGame(winnerIndex) {
  const winner = state.players[winnerIndex];
  const loser = state.players[winnerIndex === 0 ? 1 : 0];
  sound.win();

  $("#winner-name").textContent = winner.name;

  // Statistik des Siegers: Schüsse auf die gegnerische Flotte
  let shots = 0, hits = 0;
  loser.grid.forEach((row) => row.forEach((cell) => {
    if (cell.fired) { shots++; if (cell.ship) hits++; }
  }));
  const acc = shots ? Math.round((hits / shots) * 100) : 0;

  $("#over-stats").innerHTML = `
    <div><dt>Schüsse</dt><dd>${shots}</dd></div>
    <div><dt>Treffer</dt><dd>${hits}</dd></div>
    <div><dt>Trefferquote</dt><dd>${acc}%</dd></div>
    <div><dt>Verbleibend</dt><dd>${shipsRemaining(winner)}/5</dd></div>`;

  $("#screen-over").classList.add("is-active");
}

function closeOverlay() { $("#screen-over").classList.remove("is-active"); }

function initGameOver() {
  $("#btn-rematch").addEventListener("click", () => {
    closeOverlay();
    const names = state.players.map((p) => p.name);
    state.players = [makePlayer(names[0]), makePlayer(names[1])];
    startPlacement(0);
  });
  $("#btn-menu").addEventListener("click", () => {
    closeOverlay();
    show("menu");
  });
}

/* ============================================================
   START
   ============================================================ */
function init() {
  initMenu();
  initPlacementControls();
  initPass();
  initGameOver();
}
document.addEventListener("DOMContentLoaded", init);
