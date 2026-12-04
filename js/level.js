import { LANE_L, LANE_R, VIEW_W } from "./constants.js";
import { mulberry32 } from "./rng.js";
import { zoneFor } from "./zones.js";

/**
 * Difficulty curve. Every stat that should hurt more at higher levels lives here.
 * No purchases, no upgrades — the level number is the only dial.
 */
export function tuneFor(level) {
  const L = Math.max(1, level);
  const zone = zoneFor(L);
  const quad = L * Math.min(L, 22);
  const fastChance = L < 4 ? 0 : Math.min(0.24, (L - 3) * 0.018);
  const armoredChance = L < 7 ? 0 : Math.min(0.22, (L - 6) * 0.013 + (zone.mechanic === "elite" ? 0.04 : 0));
  const splitterChance = L < 11 ? 0 : Math.min(0.18, (L - 10) * 0.012 + (zone.mechanic === "swarm" ? 0.05 : 0));
  return {
    level: L,
    zone,
    isBoss: zone.isBoss,
    baseHp: Math.round(370 + L * 68 + quad * 3.4),
    enemySpeed: Math.min(138, 58 + L * 3.2),
    playerSpeed: 236,
    spawnEvery: Math.max(0.32, 0.8 - L * 0.022),
    spawnCount: Math.min(5, 1 + Math.floor((L - 1) / 6)),
    initialEnemy: Math.min(34, Math.round(8 + L * 0.9)),
    gateRows: Math.min(5, 2 + Math.floor((L - 1) / 3)),
    moveChance: L < 3 ? 0 : Math.min(0.82, (L - 2) * 0.11),
    obstacleCount: L < 4 ? 0 : Math.min(3, Math.floor((L - 2) / 3)),
    obstacleSpeed: (28 + L * 4.2) * (zone.mechanic === "elite" ? 1.12 : zone.mechanic === "swarm" ? 1.15 : 1),
    fireEvery: Math.max(0.05, 0.08 - L * 0.0006),
    chargePerShot: 5.25,
    giantHp: Math.min(24, 8 + Math.floor(L * 0.7)),
    windup: Math.max(0.45, 0.68 - L * 0.01),
    fastChance,
    armoredChance,
    armoredHp: Math.min(4, 2 + Math.floor(Math.max(0, L - 6) / 14)),
    splitterChance,
    bossHp: Math.min(36, 10 + Math.round(L * 0.65)),
  };
}

export function computeLayout(viewH, topInset, bottomInset) {
  const h = Math.max(640, Math.min(MAX_SAFE_H, viewH));
  const baseY = Math.max(8, topInset + 4);
  const baseH = 54;
  const baseBottom = baseY + baseH;
  const cannonY = h - Math.max(18, bottomInset) - 30;
  const loseY = cannonY - 32;
  // Room above the first gate so the opening enemy line actually walks through it.
  const gateZoneTop = baseBottom + 52;
  const gateZoneBot = Math.max(gateZoneTop + 110, loseY - 124);
  return {
    viewW: VIEW_W,
    viewH: h,
    laneL: LANE_L,
    laneR: LANE_R,
    baseY,
    baseH,
    baseBottom,
    cannonY,
    loseY,
    gateZoneTop,
    gateZoneBot,
  };
}

const MAX_SAFE_H = 1100;

function labelFor(kind, value) {
  if (kind === "mul") return "x" + value;
  if (kind === "add") return "+" + value;
  if (kind === "sub") return "-" + value;
  return "/" + value;
}

function setSpec(g, kind, value) {
  g.kind = kind;
  g.value = value;
  g.label = labelFor(kind, value);
  g.budget = kind === "sub" ? value : 0;
  g.pass = 0;
  g.triggered = false;
}

function strongPositive(rng, level) {
  const roll = rng();
  if (level >= 2 && roll < 0.3) return ["mul", 3];
  if (roll < 0.72) return ["mul", 2];
  if (level >= 5 && roll < 0.86) return ["add", 20];
  return ["add", 10];
}

function weakPositive(rng) {
  const roll = rng();
  if (roll < 0.35) return ["mul", 2];
  if (roll < 0.7) return ["add", 10];
  return ["add", 5];
}

function negativeSpec(rng, level) {
  const roll = rng();
  if (level >= 12 && roll < 0.18) return ["div", 3];
  if (level >= 6 && roll < 0.48) return ["div", 2];
  if (level >= 8 && roll < 0.78) return ["sub", 10];
  return ["sub", 5];
}

/**
 * t = 0 is the top of the gate zone (enemy side). t = 1 is the bottom (player side).
 * Upper gates hit the red crowd first. Lower gates hit your stream first.
 */
function chooseSpec(rng, level, t, isBest) {
  const playerSide = t >= 0.5;
  const enemySide = t <= 0.34;

  if (level < 3) {
    if (playerSide && isBest) return strongPositive(rng, level);
    if (playerSide) return weakPositive(rng);
    return weakPositive(rng);
  }

  let negChance = 0;
  if (playerSide && isBest) negChance = Math.min(0.18, Math.max(0, (level - 10) * 0.025));
  else if (playerSide) negChance = Math.min(0.7, 0.22 + (level - 3) * 0.045);
  else if (enemySide) negChance = level < 7 ? 0.08 : Math.max(0.04, 0.28 - level * 0.008);
  else negChance = isBest ? 0.12 : Math.min(0.55, 0.16 + level * 0.02);

  if (rng() < negChance) return negativeSpec(rng, level);

  if (enemySide && level >= 6 && rng() < Math.min(0.75, (level - 5) * 0.06)) {
    return strongPositive(rng, level >= 11 ? level : 1);
  }
  if (playerSide && isBest) return strongPositive(rng, level);
  if (rng() < 0.55) return strongPositive(rng, Math.max(1, level - 1));
  return weakPositive(rng);
}

function specScore(g) {
  if (g.kind === "sub") return -g.value;
  if (g.kind === "div") return -24;
  if (g.kind === "add") return g.value * 0.4;
  return g.value * 10;
}

/** Power of the gates the player actually reaches before the clash (lower half). */
export function playerLanePower(gates) {
  const mine = gates.filter((g) => g.t >= 0.5);
  const use = (mine.length ? mine : gates).slice().sort((a, b) => b.t - a.t);
  let v = 10;
  for (const g of use) {
    if (g.kind === "mul") v *= g.value;
    else if (g.kind === "add") v += g.value;
    else if (g.kind === "sub") v = Math.max(0, v - g.value);
    else v = Math.max(0, v / g.value);
  }
  return v;
}

function sustainedMul(gates, pred) {
  let m = 1;
  for (const g of gates) {
    if (pred && !pred(g)) continue;
    if (g.kind === "mul") m *= g.value;
    else if (g.kind === "div") m /= g.value;
  }
  return m;
}

function wavePower(start, gates, pred) {
  let v = start;
  const use = gates.filter(pred).sort((a, b) => a.t - b.t);
  for (const g of use) {
    if (g.kind === "mul") v *= g.value;
    else if (g.kind === "add") v += g.value;
    else if (g.kind === "sub") v = Math.max(0, v - g.value);
    else v = Math.max(0, v / g.value);
  }
  return v;
}

function upgrade(g) {
  if (g.kind === "sub" || g.kind === "div") setSpec(g, "add", 10);
  else if (g.kind === "add") setSpec(g, "mul", 2);
  else if (g.kind === "mul" && g.value < 3) setSpec(g, "mul", 3);
  else setSpec(g, "add", g.value + 10);
}

function soften(g) {
  if (g.kind === "mul" && g.value >= 3) setSpec(g, "mul", 2);
  else if (g.kind === "add" && g.value > 10) setSpec(g, "add", 10);
  else if (g.kind === "mul" && g.value === 2) setSpec(g, "add", 10);
  else if (g.kind === "add" && g.value > 5) setSpec(g, "add", 5);
  else return false;
  return true;
}

function softenToFlat(g) {
  if (g.kind === "mul" && g.value >= 3) setSpec(g, "mul", 2);
  else if (g.kind === "mul" && g.value === 2) setSpec(g, "add", 5);
  else if (g.kind === "add" && g.value > 5) setSpec(g, "add", 5);
  else if (g.kind === "add" && g.value <= 5) setSpec(g, "sub", 5);
  else return false;
  return true;
}

function rawPlayerDps(tune) {
  return (1 / tune.fireEvery) * (1 + (tune.giantHp * tune.chargePerShot) / 100);
}

function targetMulBand(level, tune) {
  const targetClear = Math.min(56, 13.5 + (level - 1) * 1.35);
  const netDps = tune.baseHp / Math.max(8, targetClear - 3.5);
  const enemyFlow = (tune.spawnCount / tune.spawnEvery) * 1.15;
  const want = (netDps + enemyFlow) / rawPlayerDps(tune);
  if (level <= 4 || want < 2.25) return { minFull: 2, maxFull: 2, minPlayer: 2 };
  if (want < 3.35) return { minFull: 3, maxFull: 3, minPlayer: 2 };
  if (want < 4.7) return { minFull: 4, maxFull: 4, minPlayer: 3 };
  return { minFull: 6, maxFull: 6, minPlayer: 4 };
}

function ensureFair(gates, cols, level, tune) {
  if (level < 3) {
    for (const g of gates) {
      if (g.kind === "sub" || g.kind === "div") setSpec(g, "add", g.value >= 10 ? 10 : 5);
    }
  }

  const byCol = [];
  for (let c = 0; c < cols; c++) byCol.push(gates.filter((g) => g.col === c));

  const playerHalf = (g) => g.t >= 0.5;
  const enemyHalf = (g) => g.t < 0.5;
  const enemyReach = (g) => g.t <= 0.5;

  // Prevent bottom-row div traps, stacked negative dead-zones, or multi-column div walls.
  let bottomNegs = 0;
  let playerDivCols = 0;
  for (const colGates of byCol) {
    const sorted = colGates.slice().sort((a, b) => b.t - a.t);
    const bot = sorted[0];
    if (bot && bot.kind === "div") setSpec(bot, "sub", level >= 8 ? 10 : 5);
    if (bot && (bot.kind === "sub" || bot.kind === "div")) {
      bottomNegs += 1;
      if (bottomNegs > 1) setSpec(bot, "add", 5);
    }
    let negCount = 0;
    let hasDiv = false;
    for (const g of sorted) {
      if (g.t < 0.5) continue;
      if (g.kind === "div") {
        if (playerDivCols >= 1) {
          setSpec(g, "sub", level >= 8 ? 10 : 5);
        } else {
          hasDiv = true;
        }
      }
      if (g.kind === "sub" || g.kind === "div") {
        negCount += 1;
        if (negCount > 1) setSpec(g, "add", 5);
      }
    }
    if (hasDiv) playerDivCols += 1;
  }

  // Pick initial best column by sustained multiplier + lane power.
  let bestCol = 0;
  let best = -Infinity;
  for (let c = 0; c < cols; c++) {
    const colGates = byCol[c];
    const p = sustainedMul(colGates, playerHalf) * 20 + playerLanePower(colGates);
    if (p > best) {
      best = p;
      bestCol = c;
    }
  }

  const lane = byCol[bestCol];
  const band = targetMulBand(level, tune);

  // Best column: clean player half, no enemy-half div, and a bottom multiplier right in front of the cannon.
  for (const g of lane) {
    if (g.t >= 0.5 && (g.kind === "sub" || g.kind === "div")) setSpec(g, "add", 5);
    if (g.t < 0.5 && g.kind === "div") setSpec(g, "add", 5);
  }
  const bottom = lane.slice().sort((a, b) => b.t - a.t)[0];
  if (bottom && bottom.kind !== "mul") setSpec(bottom, "mul", 2);

  // Hit the minimum player-half multiplier on bestCol so early clashes are always winnable.
  for (let guard = 0; guard < 8 && sustainedMul(lane, playerHalf) < band.minPlayer; guard++) {
    let victim = null;
    let score = Infinity;
    for (const g of lane) {
      if (g.t < 0.5) continue;
      if (g.kind === "mul" && g.value >= 3) continue;
      const s = specScore(g) + (g === bottom ? -50 : 0);
      if (s < score) {
        score = s;
        victim = g;
      }
    }
    if (!victim) break;
    upgrade(victim);
  }

  // Hit the minimum full-lane multiplier on bestCol so base-clear time tracks base HP.
  for (let guard = 0; guard < 8 && sustainedMul(lane) < band.minFull; guard++) {
    let victim = null;
    let score = Infinity;
    for (const g of lane) {
      if (g.kind === "mul" && g.value >= 3) continue;
      const s = specScore(g) + (g.t >= 0.5 ? -20 : 0);
      if (s < score) {
        score = s;
        victim = g;
      }
    }
    if (!victim) break;
    upgrade(victim);
  }

  // Cap full-lane sustained multiplier across every column so clear time stays smooth.
  for (const colGates of byCol) {
    for (let guard = 0; guard < 10 && sustainedMul(colGates) > band.maxFull; guard++) {
      let victim = null;
      let score = -Infinity;
      const colBot = colGates.slice().sort((a, b) => b.t - a.t)[0];
      for (const g of colGates) {
        if (g.kind !== "mul") continue;
        // Prefer softening upper-row multipliers first so the cannon's immediate gate stays multiplying.
        const s = specScore(g) + (g.t < 0.5 ? 40 : 0) + (g === colBot ? -60 : 0);
        if (s > score) {
          score = s;
          victim = g;
        }
      }
      if (!victim || !soften(victim)) break;
    }
  }

  // Bound the opening red wave against what the cannon can fire before first contact.
  const travelS = 520 / tune.enemySpeed;
  const cannonPreContact = travelS * 0.6 * rawPlayerDps(tune) * Math.min(2.5, sustainedMul(lane, playerHalf));
  const openingBudget = Math.min(56, Math.max(20, cannonPreContact * 0.52));
  const perColStart = tune.initialEnemy / cols;

  const totalOpeningWave = () => {
    let sum = 0;
    for (const colGates of byCol) sum += wavePower(perColStart, colGates, enemyReach);
    return sum;
  };

  // Cap per-column enemy-side sustained multiplier so ongoing waves stay answerable.
  for (const colGates of byCol) {
    for (let guard = 0; guard < 8 && sustainedMul(colGates, enemyHalf) > 2; guard++) {
      let victim = null;
      let score = -Infinity;
      for (const g of colGates) {
        if (g.t >= 0.5 || g.kind !== "mul") continue;
        const s = specScore(g);
        if (s > score) {
          score = s;
          victim = g;
        }
      }
      if (!victim || !soften(victim)) break;
    }
  }

  // Soften enemy-side gates until the opening red wave fits within openingBudget.
  for (let guard = 0; guard < 24 && totalOpeningWave() > openingBudget; guard++) {
    let victim = null;
    let score = -Infinity;
    for (const g of gates) {
      if (g.t >= 0.5) continue;
      if (g.kind === "sub" || g.kind === "div") continue;
      if (level < 3 && g.kind === "add" && g.value <= 5) continue;
      // Avoid breaking bestCol's minimum full multiplier if we can soften another column first.
      const onBest = g.col === bestCol && g.kind === "mul" && sustainedMul(lane) <= band.minFull;
      const s = specScore(g) - (onBest ? 100 : 0);
      if (s > score) {
        score = s;
        victim = g;
      }
    }
    if (!victim) break;
    const changed = level < 3 ? soften(victim) : softenToFlat(victim);
    if (!changed) break;
  }

  // If softening enemy-side gates dropped bestCol below minFull, restore on the player half.
  for (let guard = 0; guard < 6 && sustainedMul(lane) < band.minFull; guard++) {
    let victim = null;
    let score = Infinity;
    for (const g of lane) {
      if (g.t < 0.5) continue;
      if (g.kind === "mul" && g.value >= 3) continue;
      const s = specScore(g);
      if (s < score) {
        score = s;
        victim = g;
      }
    }
    if (!victim) break;
    upgrade(victim);
  }

  // Keep playerLanePower >= 20 on bestCol (and cap wild +add stacking).
  for (let guard = 0; guard < 4 && playerLanePower(lane) < 20; guard++) {
    if (bottom && bottom.kind !== "mul") setSpec(bottom, "mul", 2);
    else break;
  }

  return bestCol;
}

/**
 * Build a level layout in normalized gate-zone space so it survives resize.
 * Columns line up into lanes. Some rows slide. Later levels add red gates
 * and moving blocks.
 */
export function generateLevel(level, layout, seedOffset = 0) {
  const rng = mulberry32((Math.imul(level, 10007) + 13 + Math.imul(seedOffset | 0, 2654435761)) >>> 0);
  const tune = tuneFor(level);
  const zone = tune.zone;
  const zoneH = Math.max(120, layout.gateZoneBot - layout.gateZoneTop);
  const maxRows = Math.max(2, Math.min(5, Math.floor(zoneH / 76)));
  const rows = Math.min(tune.gateRows, maxRows);
  const cols = level >= 8 && rng() < 0.42 ? 3 : 2;
  const draftBest = Math.floor(rng() * cols);

  const gates = [];
  const motions = [];
  let bit = 0;

  for (let r = 0; r < rows; r++) {
    const t = rows === 1 ? 0.62 : r / (rows - 1);
    const bottomRow = r === rows - 1;
    const moveRoll = bottomRow ? tune.moveChance * 0.4 : tune.moveChance;
    const moving = moveRoll > 0 && rng() < moveRoll;
    const ampCap = cols === 3 ? 18 : 28;
    const amp = moving ? Math.min(ampCap, 10 + level * 1.2) : 0;
    const gap = cols === 3 ? 8 : 10;
    const laneW = LANE_R - LANE_L;
    const inset = Math.max(0, amp);
    const usable = laneW - inset * 2 - gap * (cols - 1);
    const colW = usable / cols;
    const origin = LANE_L + (laneW - (colW * cols + gap * (cols - 1))) / 2;

    let motion = null;
    if (moving) {
      const dir = rng() < 0.5 ? -1 : 1;
      motion = {
        shift: (rng() * 2 - 1) * amp * 0.35,
        vx: dir * Math.min(92, 32 + level * 2.1),
        min: -amp,
        max: amp,
      };
      motions.push(motion);
    }

    for (let c = 0; c < cols; c++) {
      const [kind, value] = chooseSpec(rng, level, t, c === draftBest);
      const g = {
        col: c,
        row: r,
        t,
        baseX: origin + c * (colW + gap),
        w: colW,
        h: 46,
        x: 0,
        y: 0,
        motion,
        bit: 1 << bit,
        flash: 0,
        lastFloat: -10,
        kind: "add",
        value: 5,
        label: "+5",
        budget: 0,
        pass: 0,
        triggered: false,
      };
      bit += 1;
      setSpec(g, kind, value);
      gates.push(g);
    }
  }

  const bestCol = ensureFair(gates, cols, level, tune);

  // Zone signature gate mechanics without violating the best-column fairness guarantee.
  if (zone.mechanic === "pulse") {
    const candidate = gates.find((g) => g.col !== bestCol && g.t >= 0.5 && g.t < 1) ||
      gates.find((g) => g.col !== bestCol && g.t < 0.5);
    if (candidate) {
      const altKind = candidate.kind === "sub" || candidate.kind === "div" ? "add" : "mul";
      const altValue = altKind === "add" ? 10 : 2;
      candidate.pulse = {
        aKind: candidate.kind,
        aValue: candidate.value,
        bKind: altKind,
        bValue: altValue,
        period: 3.4,
        timer: 0,
        alt: false,
      };
    }
  } else if (zone.mechanic === "boost") {
    const candidate = gates.find((g) => g.col === bestCol && g.t >= 0.5 && g.kind !== "sub" && g.kind !== "div");
    if (candidate) candidate.boost = true;
  }

  const obstacles = [];
  const gapCount = Math.max(0, rows - 1);
  const want = Math.min(tune.obstacleCount, gapCount);
  const gapPool = [];
  for (let g = 0; g < gapCount; g++) gapPool.push(g);
  for (let i = 0; i < want && gapPool.length > 0; i++) {
    const pick = Math.floor(rng() * gapPool.length);
    const r0 = gapPool.splice(pick, 1)[0];
    const t0 = rows === 1 ? 0.4 : r0 / (rows - 1);
    const t1 = rows === 1 ? 0.7 : (r0 + 1) / (rows - 1);
    const t = (t0 + t1) * 0.5;
    const rawW = 52 + rng() * 34;
    const w = zone.mechanic === "swarm" ? rawW * 0.85 : rawW;
    const h = 18;
    const minX = LANE_L + 6;
    const maxX = LANE_R - 6 - w;
    const moving = level >= 5 && rng() < 0.75;
    obstacles.push({
      t,
      x: minX + rng() * Math.max(1, maxX - minX),
      y: 0,
      w,
      h,
      vx: moving ? (rng() < 0.5 ? -1 : 1) * tune.obstacleSpeed : 0,
      minX,
      maxX: Math.max(minX, maxX),
      bumper: zone.mechanic === "boost",
    });
  }

  return { tune, zone, isBoss: zone.isBoss, gates, obstacles, motions, cols, rows, bestCol };
}

export function placeGateY(t, layout) {
  return layout.gateZoneTop + t * (layout.gateZoneBot - layout.gateZoneTop);
}
