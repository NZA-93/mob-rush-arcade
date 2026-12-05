import { BUFFS } from "./buffs.js";
import { TUTORIAL_KEY, VIEW_W } from "./constants.js";
import { createAudio } from "./audio.js";
import { computeLayout } from "./level.js";
import { updateAutoQuality } from "./quality.js";
import { commitRunRecords, formatShareText, loadRecords, saveRecords } from "./records.js";
import { createView } from "./render3d.js";
import { dailyDateKey, dailyRunInfo, hashSeed, randomSeedCode, seedFromCode } from "./seeds.js";
import { loadSettings, saveSettings } from "./settings.js";
import { beginRun, boot, clearSfx, createState, spawnRunner, step } from "./sim.js";

const canvas = document.getElementById("game");
const stage = document.getElementById("stage");
const hud = document.getElementById("hud");
const view = createView(canvas);
const audio = createAudio();
const state = createState();

const scoreEl = document.getElementById("score");
const levelEl = document.getElementById("level");
const bestEl = document.getElementById("best");
const overlay = document.getElementById("overlay");
const eyebrowEl = document.getElementById("eyebrow");
const titleEl = document.getElementById("title");
const blurbEl = document.getElementById("blurb");
const recordsLineEl = document.getElementById("records-line");
const summaryEl = document.getElementById("summary");
const resultEl = document.getElementById("result");
const startBtn = document.getElementById("start");
const dailyBtn = document.getElementById("daily");
const shareBtn = document.getElementById("share");
const overlaySettingsBtn = document.getElementById("overlay-settings");
const pauseBtn = document.getElementById("pause");
const settingsBtn = document.getElementById("settings-btn");
const restartBtn = document.getElementById("restart");
const muteBtn = document.getElementById("mute");
const buffsEl = document.getElementById("buffs");
const threatEl = document.getElementById("threat");
const flashEl = document.getElementById("flash");

const tutorialEl = document.getElementById("tutorial");
const tutorialTextEl = document.getElementById("tutorial-text");
const tutorialSkipBtn = document.getElementById("tutorial-skip");

const settingsSheet = document.getElementById("settings-sheet");
const optSfx = document.getElementById("opt-sfx");
const optMusic = document.getElementById("opt-music");
const optAutoFire = document.getElementById("opt-autofire");
const optHaptics = document.getElementById("opt-haptics");
const optQuality = document.getElementById("opt-quality");
const optMotion = document.getElementById("opt-motion");
const optColorBlind = document.getElementById("opt-colorblind");
const optTutorial = document.getElementById("opt-tutorial");
const optClose = document.getElementById("opt-close");

let records = loadRecords(null);
let settings = loadSettings(null);
let urlSeed = null;

const keys = new Set();
let aimX = null;
let firing = false;
let pointerId = null;
let paused = false;
let pausedBySettings = false;
let shownScore = -1;
let shownLevel = -1;
let shownBest = -1;
let shownBuff = "";
let wasDead = false;

// Interactive first-run tutorial state (0: aim & fire, 1: multiply, 2: card, 3: break base, 4: done).
let tutorialStep = 4;
let tutorialStartX = VIEW_W / 2;
let tutorialMoved = false;
let tutorialFired = false;

const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
reduceQuery.addEventListener?.("change", () => applySettings());

function applySettings() {
  audio.setMuted(settings.muted);
  audio.setSfxVolume(settings.sfxVolume);
  audio.setMusicVolume(settings.musicVolume);
  muteBtn.setAttribute("aria-pressed", settings.muted ? "true" : "false");
  muteBtn.textContent = settings.muted ? "OFF" : "SFX";

  if (settings.quality === "high" || settings.quality === "lite") {
    state.quality = settings.quality;
  }
  state.reduced =
    settings.reducedMotion === "on"
      ? true
      : settings.reducedMotion === "off"
        ? false
        : reduceQuery.matches;
  state.colorBlind = !!settings.colorBlind;

  optSfx.value = String(Math.round(settings.sfxVolume * 100));
  optMusic.value = String(Math.round(settings.musicVolume * 100));
  optAutoFire.setAttribute("aria-pressed", settings.autoFire ? "true" : "false");
  optAutoFire.textContent = settings.autoFire ? "ON" : "OFF";
  optHaptics.setAttribute("aria-pressed", settings.haptics ? "true" : "false");
  optHaptics.textContent = settings.haptics ? "ON" : "OFF";
  optQuality.textContent = settings.quality.toUpperCase();
  optMotion.textContent = settings.reducedMotion.toUpperCase();
  optColorBlind.setAttribute("aria-pressed", settings.colorBlind ? "true" : "false");
  optColorBlind.textContent = settings.colorBlind ? "ON" : "OFF";
}

function persistSettings() {
  applySettings();
  try {
    saveSettings(localStorage, settings);
  } catch {
    /* ignore */
  }
}

function loadStore() {
  try {
    records = loadRecords(localStorage);
    state.best = records.bestScore;
    settings = loadSettings(localStorage);
    tutorialStep = localStorage.getItem(TUTORIAL_KEY) === "1" ? 4 : 0;
  } catch {
    state.best = 0;
  }
  applySettings();
  const params = new URLSearchParams(location.search);
  if (params.has("daily")) {
    urlSeed = dailyRunInfo();
  } else if (params.get("seed")) {
    urlSeed = seedFromCode(params.get("seed"));
  }
}

function finishTutorial() {
  tutorialStep = 4;
  tutorialEl.hidden = true;
  try {
    localStorage.setItem(TUTORIAL_KEY, "1");
  } catch {
    /* ignore */
  }
}

function syncTutorial() {
  if (tutorialStep >= 4 || state.phase !== "play" || paused) {
    tutorialEl.hidden = true;
    return;
  }
  if (state.level > 1) {
    finishTutorial();
    return;
  }
  if (tutorialStep === 0) {
    if (Math.abs(state.cannonX - tutorialStartX) > 22) tutorialMoved = true;
    if (state.playerPower > 0) tutorialFired = true;
    if (tutorialMoved && tutorialFired) tutorialStep = 1;
  } else if (tutorialStep === 1) {
    if (state.playerPower >= 14) tutorialStep = 2;
  } else if (tutorialStep === 2) {
    if (state.cardsTaken > 0 || state.base.hp < state.base.max * 0.55) tutorialStep = 3;
  }
  const copy = [
    settings.autoFire
      ? "STEP 1/4: Drag or move left/right to aim your railgun."
      : "STEP 1/4: Drag left/right to aim and hold to fire.",
    "STEP 2/4: Aim through green x2 / +10 gates to multiply.",
    "STEP 3/4: Shoot or catch glowing bonus crates for power-ups!",
    "STEP 4/4: Break the enemy citadel before red reaches your cannon!",
  ];
  tutorialTextEl.textContent = copy[tutorialStep] || "";
  tutorialEl.hidden = false;
}

function saveBest() {
  if (state.score > state.best) {
    state.best = state.score;
    records.bestScore = state.best;
    try {
      saveRecords(localStorage, records);
    } catch {
      /* private mode */
    }
  }
}

function fmt(n) {
  return Math.max(0, n | 0).toLocaleString("en-US");
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function readInsets() {
  const probe = document.getElementById("safe-probe");
  const cs = getComputedStyle(probe);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
  };
}

function layoutStage() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const portrait = vw / vh < 0.82;
  if (portrait) {
    stage.classList.add("fill");
    stage.style.width = "";
    stage.style.height = "";
  } else {
    stage.classList.remove("fill");
    const h = Math.min(vh - 24, 900);
    const w = Math.round(h * (VIEW_W / 780));
    stage.style.height = h + "px";
    stage.style.width = w + "px";
  }
  const rect = stage.getBoundingClientRect();
  const viewH = clamp(VIEW_W * (rect.height / Math.max(1, rect.width)), 660, 1040);
  view.resize(rect.width, rect.height);
  const safe = readInsets();
  const scale = viewH / Math.max(1, rect.height);
  const topInset = hud.offsetHeight * scale;
  const bottomInset = safe.bottom * scale + 16;
  state.layout = computeLayout(viewH, topInset, bottomInset);
}

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function viewX(clientX) {
  const rect = canvas.getBoundingClientRect();
  return ((clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W;
}

function renderMenuRecords() {
  const bits = [];
  if (records.bestScore > 0) bits.push(`BEST ${fmt(records.bestScore)}`);
  if (records.bestLevel > 0) bits.push(`MAX L${records.bestLevel}`);
  const today = dailyDateKey();
  if (records.dailyDate === today && records.dailyBestScore > 0) {
    bits.push(`DAILY ${fmt(records.dailyBestScore)}`);
  }
  recordsLineEl.textContent = bits.join("  ·  ");
  recordsLineEl.hidden = bits.length === 0;
}

function showMenu() {
  paused = false;
  eyebrowEl.textContent = urlSeed ? `SEEDED · ${urlSeed.code}` : "ARCADE";
  titleEl.textContent = "MOB RUSH";
  blurbEl.textContent = "Aim the cannon. Multiply your crowd. Break the base.";
  summaryEl.hidden = true;
  resultEl.hidden = true;
  startBtn.textContent = urlSeed ? `PLAY ${urlSeed.code}` : "TAP TO START";
  dailyBtn.hidden = false;
  dailyBtn.textContent = `DAILY RUN (${dailyDateKey().slice(5)})`;
  shareBtn.hidden = true;
  overlaySettingsBtn.hidden = false;
  renderMenuRecords();
  overlay.hidden = false;
}

function showPause() {
  paused = true;
  firing = false;
  pointerId = null;
  keys.clear();
  eyebrowEl.textContent = state.zone ? state.zone.name : "PAUSED";
  titleEl.textContent = "PAUSED";
  blurbEl.textContent = `Level ${state.level}  ·  Score ${fmt(state.score)}`;
  recordsLineEl.hidden = true;
  summaryEl.hidden = true;
  resultEl.hidden = true;
  startBtn.textContent = "RESUME";
  dailyBtn.hidden = true;
  shareBtn.hidden = true;
  overlaySettingsBtn.hidden = false;
  overlay.hidden = false;
  syncTutorial();
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  pausedBySettings = false;
  hideOverlay();
  syncTutorial();
}

function addSummaryCell(label, value, badge, wide = false) {
  const cell = document.createElement("div");
  cell.className = wide ? "cell wide" : "cell";
  const sp = document.createElement("span");
  sp.textContent = label;
  const b = document.createElement("b");
  b.textContent = value;
  if (badge) {
    const pill = document.createElement("em");
    pill.className = "pill";
    pill.textContent = badge;
    b.appendChild(pill);
  }
  cell.append(sp, b);
  summaryEl.appendChild(cell);
}

function showDead() {
  paused = false;
  const badges = commitRunRecords(records, state);
  state.best = records.bestScore;
  try {
    saveRecords(localStorage, records);
  } catch {
    /* ignore */
  }
  eyebrowEl.textContent = state.runMode === "daily" ? state.runCode : `SEED ${state.runCode || "CLASSIC"}`;
  titleEl.textContent = "OVERRUN";
  blurbEl.textContent = "The red crowd reached your cannon.";
  recordsLineEl.hidden = true;
  resultEl.hidden = true;
  summaryEl.textContent = "";
  addSummaryCell("SCORE", fmt(state.score), badges.newBestScore ? "NEW BEST" : badges.newDailyBest ? "NEW DAILY" : "");
  addSummaryCell("LEVEL", `L${state.level}`, badges.newBestLevel ? "NEW BEST" : "");
  addSummaryCell("TIME", fmtTime(state.runTime), "");
  addSummaryCell("ENEMIES BEATEN", fmt(state.kills), "");
  addSummaryCell("CARDS TAKEN", String(state.cardsTaken | 0), "");
  addSummaryCell("PEAK STREAK", `x${(state.maxMult || 1).toFixed(state.maxMult % 1 ? 2 : 0)}`, "");
  addSummaryCell(
    state.runMode === "daily" ? "DAILY BEST" : "BEST SCORE",
    fmt(state.runMode === "daily" ? records.dailyBestScore : records.bestScore),
    "",
    true
  );
  summaryEl.hidden = false;
  startBtn.textContent = state.runMode === "daily" ? "RETRY DAILY" : "PLAY AGAIN";
  dailyBtn.hidden = state.runMode === "daily";
  dailyBtn.textContent = `DAILY RUN (${dailyDateKey().slice(5)})`;
  shareBtn.hidden = false;
  shareBtn.textContent = "SHARE RUN";
  overlaySettingsBtn.hidden = true;
  overlay.hidden = false;
  syncTutorial();
}

function hideOverlay() {
  overlay.hidden = true;
}

function openSettings() {
  if (state.phase === "play" && !paused) {
    pausedBySettings = true;
    showPause();
  }
  settingsSheet.hidden = false;
}

function closeSettings() {
  settingsSheet.hidden = true;
  if (pausedBySettings && state.phase === "play") {
    resumeGame();
  }
}

let crashed = false;
let wantResume = false;
let seenEpoch = 0;

function showRecover() {
  crashed = true;
  wantResume = false;
  paused = false;
  eyebrowEl.textContent = "RECOVERY";
  titleEl.textContent = "TAP TO RESTART";
  blurbEl.textContent = "The picture froze. Tap to restart.";
  recordsLineEl.hidden = true;
  summaryEl.hidden = true;
  resultEl.hidden = true;
  dailyBtn.hidden = true;
  shareBtn.hidden = true;
  overlaySettingsBtn.hidden = true;
  startBtn.textContent = "TAP TO RESTART";
  overlay.hidden = false;
}

function buildRunOpts(mode) {
  if (mode === "daily") return dailyRunInfo();
  if (mode === "url" && urlSeed) return urlSeed;
  const code = randomSeedCode();
  return { mode: "standard", code, seed: hashSeed(code) };
}

function startGame(mode) {
  if (view.isLost()) {
    wantResume = true;
    try {
      view.recover();
    } catch {
      /* the browser restores the context on its own */
    }
    return;
  }
  crashed = false;
  wantResume = false;
  paused = false;
  pausedBySettings = false;
  settingsSheet.hidden = true;
  try {
    audio.unlock();
  } catch {
    /* sound is optional */
  }
  const chosenMode =
    mode || (state.phase === "menu" && urlSeed ? "url" : state.runMode === "daily" ? "daily" : "standard");
  beginRun(state, buildRunOpts(chosenMode));
  tutorialStartX = state.cannonX;
  tutorialMoved = false;
  tutorialFired = false;
  hideOverlay();
  wasDead = false;
  syncHud(true);
  syncTutorial();
}

async function shareRun() {
  const text = formatShareText(state, location.href);
  try {
    if (navigator.share) {
      await navigator.share({ title: "Mob Rush", text });
      shareBtn.textContent = "SHARED!";
      return;
    }
  } catch {
    /* user cancelled or unavailable, fall through to clipboard */
  }
  try {
    await navigator.clipboard?.writeText(text);
    shareBtn.textContent = "COPIED TO CLIPBOARD";
  } catch {
    shareBtn.textContent = state.runCode || "SHARE READY";
  }
}

function toggleMute() {
  audio.unlock();
  settings.muted = !settings.muted;
  persistSettings();
}

function inputState() {
  let move = 0;
  if (keys.has("arrowleft") || keys.has("a")) move -= 1;
  if (keys.has("arrowright") || keys.has("d")) move += 1;
  const keyFire = keys.has(" ") || keys.has("spacebar");
  return {
    aimX,
    move,
    firing: !paused && state.phase === "play" && (settings.autoFire || firing || keyFire),
  };
}

function syncHud(force) {
  if (force || state.score !== shownScore) {
    shownScore = state.score;
    scoreEl.textContent = fmt(state.score);
  }
  if (force || state.level !== shownLevel) {
    shownLevel = state.level;
    levelEl.textContent = String(state.level);
  }
  if (force || state.best !== shownBest) {
    shownBest = state.best;
    bestEl.textContent = fmt(state.best);
  }
  document.body.dataset.phase = paused ? "paused" : state.phase;
  if (state.phase === "dead" && !wasDead) {
    wasDead = true;
    showDead();
  }
  if (state.phase !== "dead") wasDead = false;
  document.title = state.phase === "play" ? `L${state.level} · ${fmt(state.score)} · Mob Rush` : "Mob Rush";
  const bits = [];
  if (state.mult > 1) bits.push(`STREAK x${state.mult}`);
  if (state.shot) bits.push(`${BUFFS[state.shot.id].name} ${Math.ceil(state.shot.t)}s`);
  if (state.shieldT > 0) bits.push(`SHIELD ${Math.ceil(state.shieldT)}s`);
  if (state.freezeT > 0) bits.push(`FREEZE ${Math.ceil(state.freezeT)}s`);
  if (state.overdriveT > 0) bits.push(`GIANT+ ${Math.ceil(state.overdriveT)}s`);
  if (state.chargeReady) bits.push("GIANT");
  const line = bits.join("   ");
  if (line !== shownBuff) {
    shownBuff = line;
    buffsEl.textContent = line;
    buffsEl.hidden = line.length === 0;
  }
  const flash = state.flash || 0;
  flashEl.style.opacity = flash > 0.02 ? String(Math.min(0.45, flash * 0.5)) : "0";
  flashEl.style.background = `rgb(${state.flashRGB || "255,255,255"})`;
  const danger = state.phase === "play" && !paused && state.threat > 0.55 ? (state.threat - 0.55) / 0.45 : 0;
  threatEl.style.opacity = danger > 0.02 ? String(Math.min(0.62, danger * 0.65)) : "0";
}

let last = performance.now();
let acc = 0;
let fpsFrames = 0;
let fpsTime = 0;
const STEP = 1000 / 60;

function buzz(ms) {
  if (!settings.haptics) return;
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* iOS throws when vibration is outside a gesture */
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  if (crashed) return;
  let dt = now - last;
  last = now;
  if (document.hidden) {
    acc = 0;
    return;
  }
  try {
    frameStep(dt);
  } catch (err) {
    console.error(err);
    showRecover();
  }
}

function frameStep(dt) {
  if (dt > 250) dt = 250;
  fpsFrames += 1;
  fpsTime += dt;
  if (fpsTime > 1000) {
    const fps = (fpsFrames * 1000) / fpsTime;
    if (settings.quality === "auto" && state.phase === "play" && !paused) {
      updateAutoQuality(state, fps);
    }
    state.fps = fps;
    fpsFrames = 0;
    fpsTime = 0;
  }

  if (!paused) {
    acc += dt;
    let steps = 0;
    clearSfx(state.sfx);
    while (acc >= STEP && steps < 3) {
      step(state, STEP / 1000, inputState());
      acc -= STEP;
      steps += 1;
    }
    audio.flush(state.sfx);
    if (state.sfx.win) buzz(16);
    else if (state.sfx.lose) buzz(36);
    else if (state.sfx.giant) buzz(10);
    saveBest();
    syncTutorial();
  } else {
    acc = 0;
  }

  audio.tickMusic(dt / 1000, {
    playing: state.phase === "play",
    paused,
    threat: state.threat,
    isBoss: state.isBoss,
    level: state.level,
  });

  if (state.epoch !== seenEpoch) {
    const previous = seenEpoch;
    seenEpoch = state.epoch;
    if (previous > 0) view.releaseLevel();
  }
  view.draw(state);
  syncHud(false);
}

function onDown(e) {
  if (paused || !settingsSheet.hidden) return;
  if (pointerId !== null && pointerId !== e.pointerId) return;
  pointerId = e.pointerId;
  aimX = viewX(e.clientX);
  firing = true;
  audio.unlock();
  try {
    canvas.setPointerCapture?.(e.pointerId);
  } catch {
    /* capture is optional */
  }
}

function onMove(e) {
  if (paused || !settingsSheet.hidden) return;
  if (e.pointerType === "mouse" || e.pointerId === pointerId) aimX = viewX(e.clientX);
  if (e.buttons === 1) {
    firing = true;
    pointerId = e.pointerId;
    audio.unlock();
  }
}

function onUp(e) {
  if (e.pointerId !== pointerId) return;
  pointerId = null;
  firing = false;
}

startBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (paused && state.phase === "play") resumeGame();
  else startGame();
});
dailyBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  startGame("daily");
});
shareBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  shareRun();
});
overlaySettingsBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  openSettings();
});
pauseBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  if (state.phase === "play") {
    if (paused) resumeGame();
    else showPause();
  }
});
settingsBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  openSettings();
});
restartBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  startGame();
});
muteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleMute();
});
tutorialSkipBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  finishTutorial();
});
overlay.addEventListener("pointerdown", (e) => {
  if (e.target === overlay && !paused) startGame();
});

// Settings sheet controls.
optSfx.addEventListener("input", () => {
  audio.unlock();
  settings.sfxVolume = Number(optSfx.value) / 100;
  persistSettings();
});
optMusic.addEventListener("input", () => {
  audio.unlock();
  settings.musicVolume = Number(optMusic.value) / 100;
  persistSettings();
});
optAutoFire.addEventListener("click", () => {
  settings.autoFire = !settings.autoFire;
  persistSettings();
});
optHaptics.addEventListener("click", () => {
  settings.haptics = !settings.haptics;
  persistSettings();
});
optQuality.addEventListener("click", () => {
  const order = ["auto", "high", "lite"];
  settings.quality = order[(order.indexOf(settings.quality) + 1) % order.length];
  persistSettings();
});
optMotion.addEventListener("click", () => {
  const order = ["system", "on", "off"];
  settings.reducedMotion = order[(order.indexOf(settings.reducedMotion) + 1) % order.length];
  persistSettings();
});
optColorBlind.addEventListener("click", () => {
  settings.colorBlind = !settings.colorBlind;
  persistSettings();
});
optTutorial.addEventListener("click", () => {
  tutorialStep = 0;
  tutorialMoved = false;
  tutorialFired = false;
  try {
    localStorage.removeItem(TUTORIAL_KEY);
  } catch {
    /* ignore */
  }
  closeSettings();
  if (state.phase !== "play") startGame("standard");
  syncTutorial();
});
optClose.addEventListener("click", () => closeSettings());

canvas.addEventListener("pointerdown", onDown);
canvas.addEventListener("pointermove", onMove);
canvas.addEventListener("pointerup", onUp);
canvas.addEventListener("pointercancel", onUp);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (e.key === " " || e.key === "ArrowLeft" || e.key === "ArrowRight") e.preventDefault();
  if (!e.repeat) {
    if (key === "escape") {
      if (!settingsSheet.hidden) closeSettings();
      else if (state.phase === "play") (paused ? resumeGame() : showPause());
      return;
    }
    if (key === "p" && state.phase === "play") {
      if (paused) resumeGame();
      else showPause();
      return;
    }
    if (key === "r") startGame();
    if (key === "m") toggleMute();
    if ((e.key === "Enter" || e.key === " ") && (state.phase === "menu" || state.phase === "dead")) {
      startGame();
    }
  }
  keys.add(key);
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => {
  keys.clear();
  firing = false;
  pointerId = null;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state.phase === "play" && !paused) {
    showPause();
  }
});

canvas.addEventListener("webglcontextlost", (event) => {
  event.preventDefault();
  showRecover();
});
canvas.addEventListener("webglcontextrestored", () => {
  try {
    view.releaseLevel({ disposeGpu: false });
    layoutStage();
    if (wantResume) startGame();
  } catch (err) {
    console.error(err);
    showRecover();
  }
});
window.addEventListener("error", (event) => {
  if (crashed) return;
  console.error(event.error || event.message);
  showRecover();
});
window.addEventListener("unhandledrejection", (event) => {
  if (crashed) return;
  console.error(event.reason);
  showRecover();
});

document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
window.addEventListener("resize", layoutStage);
window.visualViewport?.addEventListener("resize", layoutStage);

function maybeStress() {
  if (!new URLSearchParams(location.search).has("stress")) return;
  hideOverlay();
  finishTutorial();
  state.phase = "play";
  state.windup = 999;
  state.tune.spawnEvery = 9999;
  state.spawnT = 9999;
  state.base.hp = 999999;
  state.base.max = 999999;
  const h = state.layout.viewH;
  for (let i = 0; i < 320; i++) {
    spawnRunner(state, 0, 36 + (i % 36) * 9, h * 0.42 + (i % 14) * 16, { vy: -40, hp: 1 });
  }
  for (let i = 0; i < 200; i++) {
    spawnRunner(state, 1, 36 + (i % 36) * 9, h * 0.22 + (i % 10) * 14, { vy: 28, hp: 1 });
  }
}

loadStore();
boot(state);
showMenu();
layoutStage();
maybeStress();
requestAnimationFrame(() => {
  layoutStage();
  syncHud(true);
});
requestAnimationFrame(frame);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

window.__MOBRUSH = { state, audio, layoutStage, startGame, showPause, resumeGame, settings, view };
