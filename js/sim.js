import {
  LANE_L,
  LANE_R,
  MAX_FLOATERS,
  MAX_PARTICLES,
  MAX_RUNNERS,
  SCORE_CLEAR,
  SCORE_HIT,
  SCORE_KILL,
  VIEW_W,
} from "./constants.js";
import { computeLayout, generateLevel, placeGateY, playerLanePower } from "./level.js";
import { mulberry32 } from "./rng.js";
import { fire, resetBuffs, shotInterval, tickBuffs } from "./sim/buffs.js";
import { moveCards, spawnCardRow } from "./sim/cards.js";
import { celebrate, clamp, makeFloater, makeParticle, updateFx } from "./sim/fx.js";
import { columnAim, tickGates, tryGates } from "./sim/gates.js";
import {
  boundaries,
  census,
  clearRunners,
  collide,
  makeRunner,
  moveRunners,
  spawnBossTitan,
  spawnEnemies,
  spawnRunner,
} from "./sim/runners.js";
import { zoneFor } from "./zones.js";

export function createState() {
  const runners = new Array(MAX_RUNNERS);
  for (let i = 0; i < MAX_RUNNERS; i++) runners[i] = makeRunner(i);
  const particles = new Array(MAX_PARTICLES);
  for (let i = 0; i < MAX_PARTICLES; i++) particles[i] = makeParticle();
  const floaters = new Array(MAX_FLOATERS);
  for (let i = 0; i < MAX_FLOATERS; i++) floaters[i] = makeFloater();

  const state = {
    phase: "menu",
    level: 1,
    score: 0,
    best: 0,
    runSeed: 0,
    runCode: "",
    runMode: "standard",
    dailyDate: "",
    runTime: 0,
    kills: 0,
    cardsTaken: 0,
    streak: 0,
    streakT: 0,
    mult: 1,
    maxMult: 1,
    time: 0,
    frame: 0,
    runners,
    free: [],
    counts: [0, 0],
    particles,
    pCursor: 0,
    floaters,
    fCursor: 0,
    gates: [],
    obstacles: [],
    motions: [],
    cols: 2,
    bestCol: 0,
    zone: zoneFor(1),
    isBoss: false,
    bossPhase: 0,
    bossT: 0,
    tune: null,
    rng: mulberry32(1),
    layout: computeLayout(780, 72, 28),
    base: { x: LANE_L, y: 0, w: LANE_R - LANE_L, h: 54, hp: 30, max: 30 },
    cannonX: VIEW_W / 2,
    cannonY: 700,
    loseY: 680,
    charge: 0,
    chargeReady: false,
    fireCd: 0,
    spawnT: 1,
    windup: 0,
    shake: 0,
    flash: 0,
    flashRGB: "255,255,255",
    baseFlash: 0,
    muzzle: 0,
    recoil: 0,
    introT: 0,
    clearT: 0,
    party: 0,
    dmgFloat: 0,
    bursts: 0,
    playerPower: 0,
    enemyPower: 0,
    prevP0: -1,
    prevP1: -1,
    pop0: 1,
    pop1: 1,
    cen0x: VIEW_W / 2,
    cen0y: 600,
    cen1x: VIEW_W / 2,
    cen1y: 180,
    threat: 0,
    reduced: false,
    quality: "high",
    epoch: 0,
    cards: [],
    cardT: 2.8,
    cardSerial: 1,
    cardRng: mulberry32(1),
    shot: null,
    shieldT: 0,
    shieldHp: 0,
    freezeT: 0,
    overdriveT: 0,
    splats: Array.from({ length: 40 }, () => ({
      alive: false,
      age: 0,
      life: 0.32,
      x: 0,
      y: 0,
      team: 0,
      r: 6,
    })),
    splatI: 0,
    rings: Array.from({ length: 16 }, () => ({
      alive: false,
      age: 0,
      life: 0.42,
      x: 0,
      y: 0,
      maxR: 64,
      color: "#3cf0ff",
    })),
    ringI: 0,
    sfx: {
      shoot: 0,
      good: 0,
      bad: 0,
      hit: 0,
      base: 0,
      giant: 0,
      win: 0,
      lose: 0,
      ready: 0,
      pick: 0,
      bomb: 0,
      freeze: 0,
      boss: 0,
      split: 0,
      beam: 0,
    },
  };
  clearRunners(state);
  return state;
}

export function clearSfx(sfx) {
  sfx.shoot = 0;
  sfx.good = 0;
  sfx.bad = 0;
  sfx.hit = 0;
  sfx.base = 0;
  sfx.giant = 0;
  sfx.win = 0;
  sfx.lose = 0;
  sfx.ready = 0;
  sfx.pick = 0;
  sfx.bomb = 0;
  sfx.freeze = 0;
  sfx.boss = 0;
  sfx.split = 0;
  sfx.beam = 0;
}

function syncPositions(state) {
  const L = state.layout;
  state.cannonY = L.cannonY;
  state.loseY = L.loseY;
  state.base.x = L.laneL;
  state.base.y = L.baseY;
  state.base.w = L.laneR - L.laneL;
  state.base.h = L.baseH;
  for (let i = 0; i < state.gates.length; i++) {
    const g = state.gates[i];
    const shift = g.motion ? g.motion.shift : 0;
    g.x = g.baseX + shift;
    g.y = placeGateY(g.t, L) - g.h * 0.5;
  }
  for (let i = 0; i < state.obstacles.length; i++) {
    const o = state.obstacles[i];
    o.y = placeGateY(o.t, L) - o.h * 0.5;
  }
}

export function loadLevel(state, level) {
  state.level = level;
  clearRunners(state);
  for (let i = 0; i < MAX_PARTICLES; i++) state.particles[i].alive = false;
  for (let i = 0; i < MAX_FLOATERS; i++) state.floaters[i].alive = false;
  const gen = generateLevel(level, state.layout, state.runSeed || 0);
  state.tune = gen.tune;
  state.zone = gen.zone;
  state.isBoss = gen.isBoss;
  state.bossPhase = 0;
  state.bossT = gen.isBoss ? 6.5 : 0;
  state.gates = gen.gates;
  state.obstacles = gen.obstacles;
  state.motions = gen.motions;
  state.cols = gen.cols;
  state.bestCol = gen.bestCol;
  const seedMix = Math.imul(state.runSeed | 0, 2246822519);
  state.rng = mulberry32((Math.imul(level, 9176) + 42 + seedMix) >>> 0);
  state.base.max = gen.tune.baseHp;
  state.base.hp = gen.tune.baseHp;
  state.windup = gen.tune.windup;
  state.spawnT = gen.tune.spawnEvery * 0.65;
  state.fireCd = 0;
  state.introT = 0.9;
  state.clearT = 0;
  state.dmgFloat = 0;
  state.threat = 0;
  state.baseFlash = 0;
  state.cards.length = 0;
  state.cardT = 2.8;
  state.epoch += 1;
  state.cardRng = mulberry32((Math.imul(level, 4049) + 91 + Math.imul(state.runSeed | 0, 3266489917)) >>> 0);
  syncPositions(state);

  const n = gen.tune.initialEnemy;
  const bottom = state.layout.baseBottom;
  const stagger = Math.min(1.6, 0.45 + n * 0.032);
  for (let i = 0; i < n; i++) {
    const x = LANE_L + 18 + state.rng() * (LANE_R - LANE_L - 36);
    const y = bottom + 8 + (i % 3) * 6;
    spawnRunner(state, 1, x, y, {
      vx: (state.rng() * 2 - 1) * 16,
      wait: n > 1 ? (i / (n - 1)) * stagger : 0,
    });
  }
  census(state);
}

export function boot(state) {
  state.phase = "menu";
  state.score = 0;
  state.charge = 0;
  state.chargeReady = false;
  state.cannonX = VIEW_W / 2;
  state.level = 1;
  resetBuffs(state);
  loadLevel(state, 1);
}

export function beginRun(state, opts = {}) {
  state.score = 0;
  state.charge = 0;
  state.chargeReady = false;
  state.cannonX = VIEW_W / 2;
  state.shake = 0;
  state.runSeed = opts.seed ?? 0;
  state.runCode = opts.code ?? "";
  state.runMode = opts.mode ?? "standard";
  state.dailyDate = opts.dateKey ?? "";
  state.runTime = 0;
  state.kills = 0;
  state.cardsTaken = 0;
  state.streak = 0;
  state.streakT = 0;
  state.mult = 1;
  state.maxMult = 1;
  state.phase = "play";
  resetBuffs(state);
  loadLevel(state, 1);
}

/**
 * One fixed step. `input.aimX` is in view space, `input.firing` is held,
 * `input.move` is -1 | 0 | 1 for the keyboard.
 */
export function step(state, dt, input = {}) {
  if (dt > 0.05) dt = 0.05;
  state.time += dt;
  state.frame += 1;
  state.bursts = 0;

  if (state.phase === "menu" || state.phase === "dead") {
    syncPositions(state);
    updateFx(state, dt);
    return;
  }

  for (let i = 0; i < state.motions.length; i++) {
    const m = state.motions[i];
    m.shift += m.vx * dt;
    if (m.shift > m.max) {
      m.shift = m.max;
      m.vx *= -1;
    } else if (m.shift < m.min) {
      m.shift = m.min;
      m.vx *= -1;
    }
  }
  for (let i = 0; i < state.obstacles.length; i++) {
    const o = state.obstacles[i];
    if (!o.vx) continue;
    o.x += o.vx * dt;
    if (o.x > o.maxX) {
      o.x = o.maxX;
      o.vx *= -1;
    } else if (o.x < o.minX) {
      o.x = o.minX;
      o.vx *= -1;
    }
  }
  syncPositions(state);

  const pad = 30;
  if (input.aimX != null) {
    const target = clamp(input.aimX, LANE_L + pad, LANE_R - pad);
    const follow = 1 - Math.exp(-16 * dt);
    state.cannonX += (target - state.cannonX) * follow;
  }
  if (input.move) state.cannonX += input.move * 320 * dt;
  state.cannonX = clamp(state.cannonX, LANE_L + pad, LANE_R - pad);

  if (state.phase === "play") {
    state.runTime += dt;
    if (state.streakT > 0) {
      state.streakT -= dt;
      if (state.streakT <= 0) {
        state.streakT = 0;
        state.streak = 0;
        state.mult = 1;
      }
    }
    state.windup = Math.max(0, state.windup - dt);
    tickBuffs(state, dt);
    tickGates(state, dt);
    if (input.firing) {
      state.fireCd -= dt;
      let shots = 0;
      const every = shotInterval(state);
      while (state.fireCd <= 0 && shots < 3) {
        fire(state);
        state.fireCd += every;
        shots += 1;
      }
    } else {
      state.fireCd = Math.min(state.fireCd, shotInterval(state));
    }
    if (state.windup <= 0) {
      state.spawnT -= dt;
      if (state.spawnT <= 0) {
        state.spawnT += state.tune.spawnEvery;
        spawnEnemies(state);
      }
      if (state.isBoss && state.bossT > 0) {
        state.bossT -= dt;
        if (state.bossT <= 0) {
          state.bossT = 0;
          spawnBossTitan(state);
        }
      }
      state.cardT -= dt;
      if (state.cardT <= 0 && state.cards.length === 0) {
        spawnCardRow(state);
        state.cardT = Math.max(7.2, 12.4 - state.level * 0.22);
      }
    }
    moveCards(state, dt);
  }

  moveRunners(state, dt, tryGates);
  collide(state);
  boundaries(state);

  if (state.phase === "clear") {
    state.clearT -= dt;
    celebrate(state, dt);
    if (state.clearT <= 0) {
      const charge = state.charge;
      const ready = state.chargeReady;
      const score = state.score;
      const cannonX = state.cannonX;
      loadLevel(state, state.level + 1);
      state.charge = charge;
      state.chargeReady = ready;
      state.score = score;
      state.cannonX = cannonX;
      state.phase = "play";
    }
  }

  updateFx(state, dt);
  // Pop smoothing uses the real dt (census above assumed 1/60).
  census(state);
  const k = 1 - Math.exp(-9 * dt);
  state.pop0 += (1 - state.pop0) * k;
  state.pop1 += (1 - state.pop1) * k;
}

export {
  clearRunners,
  columnAim,
  playerLanePower,
  SCORE_CLEAR,
  SCORE_HIT,
  SCORE_KILL,
  spawnBossTitan,
  spawnRunner,
};
