import {
  CELL,
  LANE_L,
  LANE_R,
  MAX_ENEMY,
  MAX_PLAYER,
  MAX_RUNNERS,
  MAX_VIEW_H,
  SCORE_CLEAR,
  SCORE_HIT,
  SCORE_KILL,
  VIEW_W,
} from "../constants.js";
import { addRing, addSplat, burst, clamp, floatText } from "./fx.js";

const COLS = Math.ceil(VIEW_W / CELL);
const ROWS = Math.ceil(MAX_VIEW_H / CELL);
const head = new Int16Array(COLS * ROWS);
const nextIx = new Int16Array(MAX_RUNNERS);

export function makeRunner(i) {
  return {
    i,
    alive: false,
    team: 0,
    kind: "normal",
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    hp: 1,
    maxHp: 1,
    r: 6.4,
    giant: false,
    mask: 0,
    phase: 0,
    bias: 0,
    wait: 0,
    born: -1,
    bomb: false,
    homing: false,
    beam: false,
    squash: 0,
  };
}

export function clearRunners(state) {
  state.free.length = 0;
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const r = state.runners[i];
    r.alive = false;
    r.i = i;
    state.free.push(i);
  }
  state.counts[0] = 0;
  state.counts[1] = 0;
}

export function spawnRunner(state, team, x, y, opts = {}) {
  const cap = team === 0 ? MAX_PLAYER : MAX_ENEMY;
  if (state.counts[team] >= cap) {
    if (team === 0 && opts.fromCannon) {
      // Never jam the player cannon at cap: recycle one non-giant runner far up-lane.
      let victim = null;
      let donor = null;
      for (let k = 0; k < MAX_RUNNERS; k++) {
        const u = state.runners[k];
        if (!u.alive || u.team !== 0 || u.giant) continue;
        if (!victim || u.y < victim.y) {
          donor = victim;
          victim = u;
        } else if (!donor) {
          donor = u;
        }
      }
      if (!victim) return null;
      if (donor && donor !== victim && donor.hp < 12) {
        donor.hp += victim.hp;
        donor.maxHp = Math.max(donor.maxHp, donor.hp);
      }
      killRunner(state, victim, false);
    } else {
      return null;
    }
  }
  const i = state.free.pop();
  if (i === undefined) return null;
  const r = state.runners[i];
  const speed = team === 0 ? state.tune.playerSpeed : state.tune.enemySpeed;
  r.alive = true;
  r.team = team;
  r.kind = opts.kind ?? "normal";
  r.x = x;
  r.y = y;
  r.prevX = x;
  r.prevY = y;
  r.vx = opts.vx ?? (state.rng() * 2 - 1) * 22;
  r.vy = opts.vy ?? (team === 0 ? -speed : speed);
  r.hp = opts.hp ?? 1;
  r.maxHp = opts.maxHp ?? r.hp;
  r.giant = !!opts.giant;
  r.r = opts.r ?? (r.giant ? 14 : 6.5);
  r.mask = opts.mask ?? 0;
  r.phase = state.rng() * Math.PI * 2;
  r.bias = opts.bias ?? (team === 1 ? (state.rng() * 2 - 1) * 18 : 0);
  r.wait = opts.wait ?? 0;
  r.born = state.frame;
  r.bomb = !!opts.bomb;
  r.homing = !!opts.homing;
  r.beam = !!opts.beam;
  r.cardHit = 0;
  r.squash = 0;
  state.counts[team] += 1;
  return r;
}

function streakMultiplier(streak) {
  if (streak >= 140) return 3;
  if (streak >= 90) return 2.5;
  if (streak >= 50) return 2;
  if (streak >= 25) return 1.5;
  if (streak >= 10) return 1.25;
  return 1;
}

export function awardCombat(state, rawPoints, killCount = 0) {
  if (killCount > 0) {
    state.kills = (state.kills || 0) + killCount;
    state.streak = (state.streak || 0) + killCount;
    state.streakT = 2.6;
    state.mult = streakMultiplier(state.streak);
    if (state.mult > (state.maxMult || 1)) state.maxMult = state.mult;
  } else if (state.streak > 0) {
    state.streakT = Math.max(state.streakT || 0, 2.2);
  }
  state.score += Math.round(rawPoints * (state.mult || 1));
}

export function resetStreak(state) {
  state.streak = 0;
  state.streakT = 0;
  state.mult = 1;
}

export function explode(state, x, y) {
  const rad = 64;
  const rad2 = rad * rad;
  state.sfx.bomb = 1;
  state.shake = Math.min(14, state.shake + 3.8);
  state.flash = Math.min(1, state.flash + 0.18);
  state.flashRGB = "255,176,90";
  addRing(state, x, y, "#ffaa44", rad * 1.15, 0.38);
  burst(state, x, y, "#ffb15a", 14, 210);
  const runners = state.runners;
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const e = runners[i];
    if (!e.alive || e.team !== 1) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    if (dx * dx + dy * dy > rad2) continue;
    const d = Math.min(3, e.hp);
    e.hp -= d;
    e.squash = 1;
    awardCombat(state, d * SCORE_KILL, e.hp <= 0 ? 1 : 0);
    if (e.hp <= 0) killRunner(state, e, true);
  }
}

export function killRunner(state, r, fromCombat = false) {
  if (!r.alive) return;
  const bomb = r.bomb && r.team === 0;
  const kind = r.kind;
  const mask = r.mask;
  const x = r.x;
  const y = r.y;
  const team = r.team;
  const radius = r.r;
  r.alive = false;
  r.bomb = false;
  r.homing = false;
  r.beam = false;
  r.kind = "normal";
  state.counts[team] = Math.max(0, state.counts[team] - 1);
  addSplat(state, x, y, team, radius);
  if (bomb) explode(state, x, y);
  if (team === 1 && fromCombat && state.phase === "play") {
    if (kind === "splitter") {
      state.sfx.split = 1;
      burst(state, x, y, "#e879f9", 8, 130);
      for (const side of [-1, 1]) {
        spawnRunner(state, 1, clamp(x + side * 11, LANE_L + 8, LANE_R - 8), y, {
          kind: "normal",
          vx: side * 44,
          vy: state.tune.enemySpeed * 1.04,
          hp: 1,
          r: 5.4,
          mask,
        });
      }
    } else if (kind === "boss") {
      const bonus = 200 * Math.max(1, Math.ceil(state.level / 5));
      state.score += bonus;
      state.sfx.boss = 1;
      state.shake = Math.min(16, state.shake + 6);
      state.flash = Math.min(1, state.flash + 0.35);
      state.flashRGB = "255,220,130";
      burst(state, x, y, "#ffd15a", 18, 220);
      addRing(state, x, y, "#ffd15a", 95, 0.55);
      floatText(state, x, y, "BOSS DOWN +" + bonus, "#ffe08a");
    }
  }
  state.free.push(r.i);
}

function avoidObstacles(state, r, dt) {
  if (r.beam) return;
  const list = state.obstacles;
  const dir = r.team === 0 ? -1 : 1;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    const inX = r.x > o.x - r.r - 2 && r.x < o.x + o.w + r.r + 2;
    if (!inX) continue;
    const ahead =
      dir < 0
        ? r.y <= o.y + o.h + 26 && r.y >= o.y - 2
        : r.y >= o.y - 26 && r.y <= o.y + o.h + 2;
    if (!ahead) continue;
    const mid = o.x + o.w * 0.5;
    const target = r.x < mid ? o.x - r.r - 4 : o.x + o.w + r.r + 4;
    const dx = target - r.x;
    const step = Math.sign(dx) * Math.min(Math.abs(dx), (o.bumper ? 300 : 240) * dt);
    r.x += step;
  }
}

function ejectObstacles(state, r) {
  if (r.beam) return;
  const list = state.obstacles;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (
      r.x > o.x - r.r &&
      r.x < o.x + o.w + r.r &&
      r.y > o.y - r.r &&
      r.y < o.y + o.h + r.r
    ) {
      const mid = o.x + o.w * 0.5;
      const push = o.bumper ? 12 : 8;
      r.x += r.x < mid ? -push : push;
      r.y += r.team === 0 ? 5 : -5;
    }
  }
}

function steerHoming(r, enemies, dt, strong) {
  let best = null;
  let bestD = strong ? 1e12 : 1800;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!e.alive) continue;
    if (e.y > r.y + (strong ? 28 : 8)) continue;
    if (!strong && r.y - e.y > 38) continue;
    const dx = e.x - r.x;
    if (!strong && Math.abs(dx) > 22) continue;
    const dy = e.y - r.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  if (!best) return;
  const gain = strong ? 9.5 : 2.6;
  const cap = strong ? 320 : 95;
  r.vx += clamp((best.x - r.x) * gain, -cap, cap) * dt;
}

export function moveRunners(state, dt, tryGatesFn) {
  const runners = state.runners;
  const freezeEnemy = state.windup > 0 || state.freezeT > 0;
  let enemies = null;
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const r = runners[i];
    if (!r.alive || r.born === state.frame) continue;
    if (r.squash > 0) r.squash = Math.max(0, r.squash - dt * 3.4);
    if (freezeEnemy && r.team === 1) continue;
    if (r.wait > 0) {
      r.wait -= dt;
      continue;
    }
    const prevY = r.y;
    r.prevX = r.x;
    r.prevY = prevY;
    avoidObstacles(state, r, dt);
    r.vx *= Math.exp(-1.8 * dt);
    if (r.team === 0) {
      if (!enemies) {
        enemies = [];
        for (let j = 0; j < MAX_RUNNERS; j++) {
          const e = runners[j];
          if (e.alive && e.team === 1) enemies.push(e);
        }
      }
      if (enemies.length > 0) steerHoming(r, enemies, dt, r.homing);
    }
    // Red runners walk toward the cannon, so the fight is head-on instead of a flank.
    if (r.team === 1) {
      const target = state.cannonX + r.bias;
      const span = Math.max(1, state.loseY - state.layout.baseBottom);
      const progress = clamp((r.y - state.layout.baseBottom) / span, 0, 1);
      const rate = 1.4 + progress * 5;
      r.x += (target - r.x) * Math.min(0.5, rate * dt);
    }
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    if (r.x < LANE_L + r.r) {
      r.x = LANE_L + r.r;
      r.vx = Math.abs(r.vx);
    } else if (r.x > LANE_R - r.r) {
      r.x = LANE_R - r.r;
      r.vx = -Math.abs(r.vx);
    }
    ejectObstacles(state, r);
    tryGatesFn(state, r, prevY);
  }
}

function fight(state, a, b) {
  const d = Math.min(a.hp, b.hp);
  if (d <= 0) return;
  a.hp -= d;
  b.hp -= d;
  a.squash = 1;
  b.squash = 1;
  awardCombat(state, d * SCORE_KILL, b.hp <= 0 ? 1 : 0);
  state.sfx.hit = 1;
  state.shake = Math.min(12, state.shake + 0.42);
  if (state.bursts < 22) {
    state.bursts += 1;
    burst(state, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, "#ffe7a8", state.bursts < 8 ? 6 : 3, 100);
  }
  const aDead = a.hp <= 0;
  const bDead = b.hp <= 0;
  if (bDead) killRunner(state, b, true);
  if (aDead) killRunner(state, a, true);
}

export function collide(state) {
  head.fill(-1);
  const runners = state.runners;
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const r = runners[i];
    if (!r.alive) continue;
    const cx = (r.x / CELL) | 0;
    const cy = (r.y / CELL) | 0;
    if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) continue;
    const k = cy * COLS + cx;
    nextIx[i] = head[k];
    head[k] = i;
  }

  for (let i = 0; i < MAX_RUNNERS; i++) {
    const a = runners[i];
    if (!a.alive || a.team !== 0 || a.born === state.frame) continue;
    const cx = (a.x / CELL) | 0;
    const cy = (a.y / CELL) | 0;
    let stop = false;
    for (let oy = -1; oy <= 1 && !stop; oy++) {
      const yy = cy + oy;
      if (yy < 0 || yy >= ROWS) continue;
      for (let ox = -1; ox <= 1 && !stop; ox++) {
        const xx = cx + ox;
        if (xx < 0 || xx >= COLS) continue;
        let idx = head[yy * COLS + xx];
        while (idx !== -1 && !stop) {
          const b = runners[idx];
          const nxt = nextIx[idx];
          if (b !== a && b.alive && b.team === 1 && b.born !== state.frame) {
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const rad = a.r + b.r;
            if (dx * dx + dy * dy <= rad * rad) fight(state, a, b);
            if (!a.alive || a.team !== 0 || a.born === state.frame) stop = true;
          }
          idx = nxt;
        }
      }
    }
  }
}

export function boundaries(state) {
  const runners = state.runners;
  const baseLine = state.layout.baseBottom;
  let leaked = false;
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const r = runners[i];
    if (!r.alive || r.born === state.frame) continue;
    if (r.team === 0 && r.y <= baseLine) {
      if (state.phase === "play") {
        const d = r.hp;
        state.base.hp -= d;
        awardCombat(state, d * SCORE_HIT, 0);
        state.dmgFloat += d;
        state.baseFlash = 1;
        state.shake = Math.min(16, state.shake + Math.min(7, 1.2 + d * 0.28));
        state.sfx.base = 1;
        state.flash = Math.min(1, state.flash + 0.1);
        state.flashRGB = "255,236,210";
        if (state.bursts < 16) {
          state.bursts += 1;
          burst(state, r.x, baseLine, "#ffd2a4", 8, 140);
        }
      }
      killRunner(state, r);
    } else if (r.team === 1 && state.shieldT > 0 && state.shieldHp > 0 && r.y >= state.loseY - 28) {
      const absorbed = Math.min(r.hp, state.shieldHp);
      r.hp -= absorbed;
      state.shieldHp -= absorbed;
      r.squash = 1;
      awardCombat(state, absorbed * SCORE_KILL, r.hp <= 0 ? 1 : 0);
      state.sfx.hit = 1;
      if (state.bursts < 10) {
        state.bursts += 1;
        burst(state, r.x, r.y, "#9aefff", 5, 90);
      }
      if (r.hp <= 0) killRunner(state, r, true);
      else r.y = state.loseY - 32;
      if (state.shieldHp <= 0) state.shieldT = 0;
    } else if (r.team === 1 && r.y >= state.loseY) {
      if (state.phase === "play") leaked = true;
      killRunner(state, r, false);
    }
  }

  if (state.dmgFloat > 0) {
    floatText(state, VIEW_W * 0.5, state.layout.baseY + 16, "-" + state.dmgFloat, "#ffe1c4");
    state.dmgFloat = 0;
  }

  // Boss base phase thresholds at 66% and 33% HP spawn a Boss Titan.
  if (state.phase === "play" && state.isBoss && state.base.hp > 0 && state.base.max > 0) {
    const frac = state.base.hp / state.base.max;
    if (frac <= 0.66 && state.bossPhase < 1) {
      state.bossPhase = 1;
      spawnBossTitan(state);
    } else if (frac <= 0.33 && state.bossPhase < 2) {
      state.bossPhase = 2;
      spawnBossTitan(state);
    }
  }

  if (state.phase === "play" && state.base.hp <= 0) {
    state.base.hp = 0;
    state.phase = "clear";
    state.clearT = 1.35;
    state.party = 0;
    const bonus = SCORE_CLEAR * state.level;
    state.score += bonus;
    state.sfx.win = 1;
    state.flash = 0.85;
    state.flashRGB = "210,255,230";
    state.shake = Math.min(16, state.shake + 6);
    floatText(state, VIEW_W * 0.5, state.layout.viewH * 0.42, "+" + bonus, "#d9ffe8");
    return;
  }
  if (state.phase === "play" && leaked) {
    state.phase = "dead";
    state.sfx.lose = 1;
    state.flash = 0.9;
    state.flashRGB = "255,70,90";
    state.shake = 14;
  }
}

export function hasAliveBoss(state) {
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const r = state.runners[i];
    if (r.alive && r.team === 1 && r.kind === "boss") return true;
  }
  return false;
}

export function spawnBossTitan(state) {
  const y = state.layout.baseBottom + 14;
  const x = VIEW_W * 0.5 + (state.rng() * 2 - 1) * 48;
  const hp = state.tune.bossHp;
  const titan = spawnRunner(state, 1, x, y, {
    kind: "boss",
    giant: true,
    hp,
    maxHp: hp,
    r: 16,
    vx: 0,
    vy: state.tune.enemySpeed * 0.48,
    bias: 0,
  });
  if (titan) {
    state.sfx.boss = 1;
    state.shake = Math.min(14, state.shake + 4);
    burst(state, x, y, "#ff5070", 14, 170);
    addRing(state, x, y, "#ff3352", 90, 0.55);
    floatText(state, VIEW_W * 0.5, y + 26, "BOSS TITAN!", "#ffd0dc");
  }
  return titan;
}

export function spawnEnemies(state) {
  const tune = state.tune;
  const baseCount = tune.spawnCount;
  const budget = state.isBoss && hasAliveBoss(state) ? Math.max(1, Math.ceil(baseCount * 0.5)) : baseCount;
  const y = state.layout.baseBottom + 8;
  let spent = 0;
  while (spent < budget) {
    const x = LANE_L + 16 + state.rng() * (LANE_R - LANE_L - 32);
    const roll = state.rng();
    let kind = "normal";
    let hp = 1;
    let r = 6.5;
    let speedMul = 1;
    let cost = 1;
    if (roll < tune.splitterChance && spent + 3 <= budget) {
      kind = "splitter";
      hp = 2;
      r = 8.4;
      speedMul = 0.9;
      cost = 3;
    } else if (roll < tune.splitterChance + tune.armoredChance && spent + 2 <= budget) {
      kind = "armored";
      hp = tune.armoredHp;
      r = 9.2;
      speedMul = 0.78;
      cost = 2;
    } else if (roll < tune.splitterChance + tune.armoredChance + tune.fastChance) {
      kind = "fast";
      hp = 1;
      r = 5.4;
      speedMul = Math.min(1.22, 150 / Math.max(1, tune.enemySpeed));
      cost = 1;
    }
    spawnRunner(state, 1, x, y, {
      kind,
      hp,
      maxHp: hp,
      r,
      vx: (state.rng() * 2 - 1) * (kind === "fast" ? 34 : 20),
      vy: tune.enemySpeed * speedMul * (0.94 + state.rng() * 0.12),
    });
    spent += cost;
  }
}

export function census(state) {
  let c0 = 0;
  let c1 = 0;
  let p0 = 0;
  let p1 = 0;
  let x0 = 0;
  let y0 = 0;
  let x1 = 0;
  let y1 = 0;
  let threat = 0;
  const runners = state.runners;
  const loseY = state.loseY;
  for (let i = 0; i < MAX_RUNNERS; i++) {
    const r = runners[i];
    if (!r.alive) continue;
    if (r.team === 0) {
      c0 += 1;
      p0 += r.hp;
      x0 += r.x;
      y0 += r.y;
    } else {
      c1 += 1;
      p1 += r.hp;
      x1 += r.x;
      y1 += r.y;
      const d = loseY - r.y;
      if (d < 170) threat = Math.max(threat, 1 - d / 170);
    }
  }
  state.counts[0] = c0;
  state.counts[1] = c1;
  state.playerPower = p0;
  state.enemyPower = p1;
  if (c0) {
    state.cen0x = x0 / c0;
    state.cen0y = y0 / c0;
  }
  if (c1) {
    state.cen1x = x1 / c1;
    state.cen1y = y1 / c1;
  }
  state.threat = threat;
  if (p0 !== state.prevP0) {
    if (state.prevP0 >= 0) state.pop0 = 1.36;
    state.prevP0 = p0;
  }
  if (p1 !== state.prevP1) {
    if (state.prevP1 >= 0) state.pop1 = 1.36;
    state.prevP1 = p1;
  }
}
