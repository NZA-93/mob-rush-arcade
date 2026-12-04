import { MAX_RUNNERS } from "../js/constants.js";
import { generateLevel } from "../js/level.js";
import { beginRun, columnAim, createState, loadLevel, step } from "../js/sim.js";

const MAX_LEVEL = 60;
const ISOLATED_BUDGET_S = 140;
const CONTINUOUS_BUDGET_S = 1200;
const DT = 1 / 60;

const CARD_PRIORITY = {
  freeze: 8,
  shield: 7,
  overdrive: 6,
  bomb: 5,
  laser: 5,
  clone: 4,
  spread: 4,
  rapid: 3,
  pierce: 2,
  homing: 1,
};

function aimBest(state) {
  return columnAim(state, state.bestCol);
}

function aimRed(state) {
  let lowest = null;
  let maxY = -1;
  for (let i = 0; i < state.runners.length; i++) {
    const r = state.runners[i];
    if (!r.alive || r.team !== 1) continue;
    if (r.y > maxY) {
      maxY = r.y;
      lowest = r;
    }
  }
  if (lowest && maxY > state.layout.gateZoneTop) {
    return lowest.x;
  }
  return state.counts[1] > 0 ? state.cen1x : aimBest(state);
}

function aimCards(state) {
  let pick = null;
  let bestScore = -1;
  for (let i = 0; i < state.cards.length; i++) {
    const c = state.cards[i];
    if (c.y < state.cannonY - 130 || c.y > state.cannonY + 24) continue;
    const score = CARD_PRIORITY[c.kind] || 1;
    if (score > bestScore) {
      bestScore = score;
      pick = c;
    }
  }
  if (pick) return pick.x;
  return aimBest(state);
}

export const POLICIES = {
  best: aimBest,
  red: aimRed,
  cards: aimCards,
};

export function runIsolated(level, policyName, budgetS = ISOLATED_BUDGET_S) {
  const aimFn = POLICIES[policyName];
  const s = createState();
  beginRun(s);
  if (level !== 1) {
    loadLevel(s, level);
    s.phase = "play";
    s.score = 0;
    s.charge = 0;
    s.chargeReady = false;
  }
  const frames = Math.round(budgetS * 60);
  let maxBlue = 0;
  let maxRed = 0;
  let maxAlive = 0;
  for (let i = 0; i < frames; i++) {
    step(s, DT, { aimX: aimFn(s), move: 0, firing: true });
    if (s.counts[0] > maxBlue) maxBlue = s.counts[0];
    if (s.counts[1] > maxRed) maxRed = s.counts[1];
    const alive = s.counts[0] + s.counts[1];
    if (alive > maxAlive) maxAlive = alive;
    if (s.phase === "clear" || s.phase === "dead") break;
  }
  return {
    level,
    policy: policyName,
    phase: s.phase,
    time: s.frame * DT,
    maxBlue,
    maxRed,
    maxAlive,
    hpLeft: Math.ceil(s.base.hp),
    baseHp: s.base.max,
    score: s.score,
  };
}

export function runContinuous(policyName, maxLevel = MAX_LEVEL, budgetS = CONTINUOUS_BUDGET_S) {
  const aimFn = POLICIES[policyName];
  const s = createState();
  beginRun(s);
  const frames = Math.round(budgetS * 60);
  let lastLevel = 1;
  let levelStart = 0;
  let maxBlue = 0;
  let maxRed = 0;
  let maxAlive = 0;
  const cleared = [];

  for (let i = 0; i < frames; i++) {
    step(s, DT, { aimX: aimFn(s), move: 0, firing: true });
    if (s.counts[0] > maxBlue) maxBlue = s.counts[0];
    if (s.counts[1] > maxRed) maxRed = s.counts[1];
    const alive = s.counts[0] + s.counts[1];
    if (alive > maxAlive) maxAlive = alive;

    if (s.level !== lastLevel) {
      cleared.push({ level: lastLevel, time: s.time - levelStart });
      levelStart = s.time;
      lastLevel = s.level;
      if (s.level > maxLevel) break;
    }
    if (s.phase === "dead") break;
  }

  return {
    policy: policyName,
    phase: s.phase,
    reachedLevel: s.level,
    clearedCount: cleared.length,
    totalTime: s.time,
    score: s.score,
    maxBlue,
    maxRed,
    maxAlive,
    cleared,
  };
}

function fmtRow(r) {
  const status = r.phase.padEnd(5);
  return `${status} ${r.time.toFixed(1).padStart(5)}s B${String(r.maxBlue).padStart(3)}/R${String(r.maxRed).padStart(3)}`;
}

const args = new Set(process.argv.slice(2));
const reportOnly = args.has("--report");
const verbose = args.has("--verbose") || reportOnly;

const results = new Map();
const layout = createState().layout;
const failures = [];

if (verbose) {
  console.log("Isolated levels 1.." + MAX_LEVEL + " (best / red / cards):");
  console.log("Lvl | best                 | red                  | cards");
}

for (let level = 1; level <= MAX_LEVEL; level++) {
  const row = {};
  for (const name of Object.keys(POLICIES)) {
    const r = runIsolated(level, name);
    row[name] = r;
    if (r.maxAlive > MAX_RUNNERS) {
      failures.push(`L${level} (${name}): runner cap exceeded (${r.maxAlive} > ${MAX_RUNNERS})`);
    }
    if (r.phase === "dead" && r.time < 10) {
      failures.push(`L${level} (${name}): lost in ${r.time.toFixed(1)}s (< 10s)`);
    }
  }
  results.set(level, row);

  const gen = generateLevel(level, layout);
  const badBest = gen.gates.filter(
    (g) => g.col === gen.bestCol && g.t >= 0.5 && (g.kind === "sub" || g.kind === "div")
  );
  if (badBest.length > 0) {
    failures.push(`L${level}: best column ${gen.bestCol} has negative player-half gate (${badBest.map((g) => g.label).join(",")})`);
  }

  if (verbose) {
    console.log(
      `L${String(level).padStart(2)} | ${fmtRow(row.best)} | ${fmtRow(row.red)} | ${fmtRow(row.cards)}`
    );
  }
}

// Smooth clear-time progression check for the baseline best-lane policy on cleared levels.
let prevCleared = null;
for (let level = 1; level <= 30; level++) {
  const r = results.get(level).best;
  if (r.phase !== "clear") continue;
  if (prevCleared && level === prevCleared.level + 1) {
    const ratio = r.time / Math.max(1, prevCleared.time);
    const diff = Math.abs(r.time - prevCleared.time);
    if ((ratio > 1.85 || ratio < 0.54) && diff > 8) {
      failures.push(
        `L${prevCleared.level}->L${level} (best): abrupt clear-time jump ${prevCleared.time.toFixed(1)}s -> ${r.time.toFixed(1)}s`
      );
    }
  }
  prevCleared = r;
}

// Continuous runs across all three policies.
const continuous = {};
for (const name of Object.keys(POLICIES)) {
  const c = runContinuous(name);
  continuous[name] = c;
  if (c.maxAlive > MAX_RUNNERS) {
    failures.push(`continuous (${name}): runner cap exceeded (${c.maxAlive})`);
  }
  if (c.clearedCount < 10) {
    failures.push(`continuous (${name}): cleared only ${c.clearedCount} levels (want >= 10)`);
  }
}

console.log("\nContinuous runs (budget " + CONTINUOUS_BUDGET_S + "s):");
for (const [name, c] of Object.entries(continuous)) {
  console.log(
    `  ${name.padEnd(5)}: ${c.phase.padEnd(5)} reached=L${c.reachedLevel} cleared=${c.clearedCount} t=${c.totalTime.toFixed(1)}s score=${c.score} peak=B${c.maxBlue}/R${c.maxRed}`
  );
}

if (failures.length > 0) {
  console.log(`\nSweep findings (${failures.length}):`);
  for (const f of failures) console.log("  -", f);
  if (!reportOnly) process.exit(1);
} else {
  console.log("\nsweep ok (levels 1.." + MAX_LEVEL + ", 3 policies)");
}
