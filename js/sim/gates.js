import { SCORE_KILL } from "../constants.js";
import { burst, floatText } from "./fx.js";
import { awardCombat, killRunner, resetStreak, spawnRunner } from "./runners.js";

function floatGate(state, g, x, y) {
  if (state.time - g.lastFloat < 0.16) return;
  g.lastFloat = state.time;
  const bad = g.kind === "sub" || g.kind === "div";
  floatText(state, x, y, g.label, bad ? "#ffd0dc" : "#d9ffe8");
}

/** Aim helper: center of the lowest gate in a column (the first one you hit). */
export function columnAim(state, col) {
  let g = null;
  for (let i = 0; i < state.gates.length; i++) {
    const gate = state.gates[i];
    if (gate.col !== col) continue;
    if (!g || gate.t > g.t) g = gate;
  }
  return g ? g.x + g.w * 0.5 : state.cannonX;
}

function labelFor(kind, value) {
  if (kind === "mul") return "x" + value;
  if (kind === "add") return "+" + value;
  if (kind === "sub") return "-" + value;
  return "/" + value;
}

export function tickGates(state, dt) {
  for (let i = 0; i < state.gates.length; i++) {
    const g = state.gates[i];
    if (!g.pulse) continue;
    g.pulse.timer += dt;
    if (g.pulse.timer < g.pulse.period) continue;
    g.pulse.timer -= g.pulse.period;
    g.pulse.alt = !g.pulse.alt;
    g.kind = g.pulse.alt ? g.pulse.bKind : g.pulse.aKind;
    g.value = g.pulse.alt ? g.pulse.bValue : g.pulse.aValue;
    g.label = labelFor(g.kind, g.value);
    g.budget = g.kind === "sub" ? g.value : 0;
    g.pass = 0;
    g.triggered = false;
    g.flash = 0.85;
  }
}

/**
 * Gates rewrite the crowd. Multipliers clone bodies (giants double their
 * strength instead). +N dumps extras once, to whoever touches it first.
 * -N and /N shave strength, which is the same currency as the fight.
 */
export function applyGate(state, r, g) {
  g.flash = 1;
  if (g.boost && r.team === 0) {
    const cap = -state.tune.playerSpeed * 1.45;
    r.vy = Math.max(cap, r.vy * 1.32);
    burst(state, r.x, r.y, "#7ce8ff", 3, 90);
  }
  if (g.kind === "mul") {
    if (r.kind === "boss") {
      r.hp = Math.min(80, r.hp + 6);
      r.maxHp = Math.max(r.maxHp, r.hp);
    } else if (r.giant) {
      r.hp = Math.min(80, r.hp * g.value);
      r.maxHp = r.hp;
    } else {
      for (let k = 1; k < g.value; k++) {
        spawnRunner(state, r.team, r.x + (state.rng() * 2 - 1) * 12, r.y + (r.team === 0 ? -7 : 7), {
          kind: r.kind,
          vx: (state.rng() * 2 - 1) * 28,
          vy: r.vy * (0.94 + state.rng() * 0.1),
          mask: r.mask,
          hp: r.team === 1 ? Math.min(2, r.hp) : 1,
          r: r.r,
          beam: r.beam,
          homing: r.homing,
        });
      }
    }
    floatGate(state, g, r.x, r.y);
    state.sfx.good = 1;
    return;
  }

  if (g.kind === "add") {
    if (!g.triggered) {
      g.triggered = true;
      const line = g.y + g.h * 0.5;
      const y = line + (r.team === 0 ? -12 : 12);
      const speed = r.team === 0 ? -state.tune.playerSpeed : state.tune.enemySpeed;
      for (let k = 0; k < g.value; k++) {
        const x = g.x + 10 + state.rng() * Math.max(8, g.w - 20);
        spawnRunner(state, r.team, x, y, {
          vx: (state.rng() * 2 - 1) * 26,
          vy: speed * (0.94 + state.rng() * 0.12),
          mask: r.mask | g.bit,
        });
      }
      floatGate(state, g, g.x + g.w * 0.5, g.y);
      state.sfx.good = 1;
    }
    return;
  }

  if (g.kind === "sub") {
    if (g.budget <= 0 || r.hp <= 0) return;
    const d = Math.min(g.budget, r.hp);
    g.budget -= d;
    r.hp -= d;
    if (r.team === 1) awardCombat(state, d * SCORE_KILL, r.hp <= 0 ? 1 : 0);
    else resetStreak(state);
    if (r.hp <= 0) {
      burst(state, r.x, r.y, r.team === 0 ? "#ff6d8a" : "#ffd2dc", 6, 110);
      killRunner(state, r);
    }
    floatGate(state, g, r.x, r.y);
    state.sfx.bad = 1;
    return;
  }

  if (g.kind === "div") {
    g.pass += 1;
    if (r.team === 0) resetStreak(state);
    if (r.hp > 1) {
      const next = Math.max(1, Math.floor(r.hp / g.value));
      const lost = r.hp - next;
      r.hp = next;
      if (r.team === 1 && lost > 0) awardCombat(state, lost * SCORE_KILL, 0);
      floatGate(state, g, r.x, r.y);
      state.sfx.bad = 1;
      return;
    }
    if (g.pass % g.value !== 1) {
      if (r.team === 1) awardCombat(state, SCORE_KILL, 1);
      burst(state, r.x, r.y, r.team === 0 ? "#ff6d8a" : "#ffd2dc", 5, 100);
      killRunner(state, r);
      floatGate(state, g, r.x, r.y);
      state.sfx.bad = 1;
    }
  }
}

export function tryGates(state, r, prevY) {
  if (!r.alive) return;
  const up = r.team === 0;
  for (let i = 0; i < state.gates.length; i++) {
    const g = state.gates[i];
    if (r.mask & g.bit) continue;
    const line = g.y + g.h * 0.5;
    const crossed = up ? prevY > line && r.y <= line : prevY < line && r.y >= line;
    if (!crossed) continue;
    if (r.x < g.x || r.x > g.x + g.w) continue;
    r.mask |= g.bit;
    applyGate(state, r, g);
    if (!r.alive) return;
  }
}
