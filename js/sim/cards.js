import { BUFFS, buffPool } from "../buffs.js";
import { LANE_L, LANE_R, MAX_RUNNERS, VIEW_W } from "../constants.js";
import { addRing, burst, clamp, floatText } from "./fx.js";
import { columnAim } from "./gates.js";

function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** Cards sit off the best gate column, so grabbing or shooting one is an active choice. */
export function offerXs(state, n) {
  const best = columnAim(state, state.bestCol);
  const lane = LANE_R - LANE_L;
  const candidates = [];
  for (let i = 0; i < state.cols; i++) {
    if (i === state.bestCol) continue;
    candidates.push(columnAim(state, i));
  }
  candidates.push(LANE_L + lane * 0.2, LANE_L + lane * 0.5, LANE_L + lane * 0.8);
  const xs = [];
  for (let i = 0; i < candidates.length && xs.length < n; i++) {
    const x = clamp(candidates[i], LANE_L + 42, LANE_R - 42);
    if (Math.abs(x - best) < 64) continue;
    if (xs.some((v) => Math.abs(v - x) < 62)) continue;
    xs.push(x);
  }
  if (xs.length < n) {
    xs.length = 0;
    for (let i = 0; i < n; i++) {
      const candidate = LANE_L + lane * ((i + 1) / (n + 1));
      if (Math.abs(candidate - best) >= 64) xs.push(candidate);
    }
  }
  if (xs.length === 0) {
    xs.push(best < VIEW_W * 0.5 ? LANE_R - 54 : LANE_L + 54);
  }
  return xs;
}

export function spawnCardRow(state) {
  const n = state.level < 3 ? 2 : 3;
  const pool = shuffle(state.cardRng, buffPool(state.level).slice());
  const xs = offerXs(state, Math.min(n, pool.length));
  const kinds = pool.slice(0, xs.length);
  const group = state.cardSerial++;
  const speed = 76 + state.level * 2.6;
  const y = state.layout.baseBottom + 24;
  for (let i = 0; i < kinds.length; i++) {
    state.cards.push({
      x: xs[i],
      y,
      w: 78,
      h: 44,
      kind: kinds[i],
      group,
      vy: speed,
      hits: 0,
      need: 5,
      flash: 0,
      alive: true,
    });
  }
  const floater = floatText(
    state,
    VIEW_W * 0.5,
    (state.layout.baseBottom + state.cannonY) * 0.42,
    "BONUS DROP!",
    "#f4fbff"
  );
  floater.life = 1.4;
  floater.max = 1.4;
}

export function takeCard(state, card) {
  const info = BUFFS[card.kind];
  state.cardsTaken = (state.cardsTaken || 0) + 1;
  state.sfx.pick = 1;
  state.flash = Math.min(1, state.flash + 0.28);
  state.flashRGB = "210,245,255";
  state.shake = Math.min(8, state.shake + 2.4);
  addRing(state, card.x, card.y, info.color, 84, 0.46);
  burst(state, card.x, card.y, info.color, 14, 170);
  floatText(state, card.x, card.y, info.name + "!", info.color);
  if (card.kind === "shield") {
    state.shieldT = info.dur;
    state.shieldHp = 36 + state.level * 3;
    // Emergency knockback clears enemies right on top of the cannon line.
    const runners = state.runners;
    for (let i = 0; i < MAX_RUNNERS; i++) {
      const e = runners[i];
      if (!e.alive || e.team !== 1) continue;
      if (e.y > state.loseY - 120) {
        e.y = Math.max(state.layout.baseBottom + 24, e.y - 72);
        e.squash = 1;
      }
    }
    return;
  }
  if (card.kind === "freeze") {
    state.freezeT = info.dur;
    state.sfx.freeze = 1;
    addRing(state, VIEW_W * 0.5, state.layout.viewH * 0.5, "#9aefff", 180, 0.55);
    return;
  }
  if (card.kind === "overdrive") {
    state.overdriveT = info.dur;
    return;
  }
  state.shot = { id: card.kind, t: info.dur, max: info.dur };
}

export function moveCards(state, dt) {
  if (state.cards.length === 0) return;
  let taken = null;
  let bestDist = 1e9;
  const catchTop = state.cannonY - 56;
  const catchBot = state.cannonY + 34;

  for (let i = 0; i < state.cards.length; i++) {
    const c = state.cards[i];
    c.y += c.vy * dt;
    if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 3.5);
    if (c.y < catchTop || c.y > catchBot) continue;
    const dist = Math.abs(state.cannonX - c.x);
    if (dist < 54 && dist < bestDist) {
      bestDist = dist;
      taken = c;
    }
  }

  // Players can also shoot bonus crates from mid-lane with blue runners to claim them!
  if (!taken && state.phase === "play") {
    const runners = state.runners;
    for (let j = 0; j < state.cards.length && !taken; j++) {
      const c = state.cards[j];
      if (c.y < state.layout.baseBottom + 48 || c.y > state.cannonY - 36) continue;
      const need = c.need || 5;
      for (let i = 0; i < MAX_RUNNERS; i++) {
        const r = runners[i];
        if (!r.alive || r.team !== 0) continue;
        if (Math.abs(r.x - c.x) > 30 || Math.abs(r.y - c.y) > 20) continue;
        if (r.cardHit === c.group) continue;
        r.cardHit = c.group;
        c.hits = (c.hits || 0) + (r.giant ? need : 1);
        c.flash = 1;
        burst(state, c.x, c.y, BUFFS[c.kind].color, 4, 90);
        if (c.hits >= need) {
          taken = c;
          break;
        }
      }
    }
  }

  if (taken) {
    const group = taken.group;
    takeCard(state, taken);
    for (let i = state.cards.length - 1; i >= 0; i--) {
      if (state.cards[i].group === group) state.cards.splice(i, 1);
    }
    return;
  }
  for (let i = state.cards.length - 1; i >= 0; i--) {
    if (state.cards[i].y > state.layout.viewH + 36) state.cards.splice(i, 1);
  }
}
