import { BUFFS, buffPool } from "../buffs.js";
import { LANE_L, LANE_R, VIEW_W } from "../constants.js";
import { clamp, floatText } from "./fx.js";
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

/** Cards sit off the best gate column, so grabbing one means leaving the multiplier. */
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
    if (Math.abs(x - best) < 48) continue;
    if (xs.some((v) => Math.abs(v - x) < 62)) continue;
    xs.push(x);
  }
  if (xs.length < n) {
    xs.length = 0;
    for (let i = 0; i < n; i++) xs.push(LANE_L + lane * ((i + 1) / (n + 1)));
  }
  return xs;
}

export function spawnCardRow(state) {
  const n = state.level < 3 ? 2 : 3;
  const pool = shuffle(state.cardRng, buffPool(state.level).slice());
  const kinds = pool.slice(0, n);
  const xs = offerXs(state, kinds.length);
  const group = state.cardSerial++;
  const speed = 86 + state.level * 3.4;
  const y = state.layout.baseBottom + 18;
  for (let i = 0; i < kinds.length; i++) {
    state.cards.push({
      x: xs[i],
      y,
      w: 74,
      h: 40,
      kind: kinds[i],
      group,
      vy: speed,
      alive: true,
    });
  }
  const floater = floatText(
    state,
    VIEW_W * 0.5,
    (state.layout.baseBottom + state.cannonY) * 0.42,
    "PICK ONE",
    "#f4fbff"
  );
  floater.life = 1.5;
  floater.max = 1.5;
}

export function takeCard(state, card) {
  const info = BUFFS[card.kind];
  state.cardsTaken = (state.cardsTaken || 0) + 1;
  state.sfx.pick = 1;
  state.flash = Math.min(1, state.flash + 0.28);
  state.flashRGB = "210,245,255";
  state.shake = Math.min(8, state.shake + 2);
  floatText(state, card.x, card.y, info.name, info.color);
  if (card.kind === "shield") {
    state.shieldT = info.dur;
    state.shieldHp = 26 + state.level * 2;
    return;
  }
  if (card.kind === "freeze") {
    state.freezeT = info.dur;
    state.sfx.freeze = 1;
    return;
  }
  if (card.kind === "overdrive") {
    state.overdriveT = info.dur;
    return;
  }
  state.shot = { id: card.kind, t: info.dur, max: info.dur };
}

export function moveCards(state, dt) {
  let taken = null;
  let bestDist = 1e9;
  const catchTop = state.cannonY - 20;
  for (let i = 0; i < state.cards.length; i++) {
    const c = state.cards[i];
    c.y += c.vy * dt;
    if (c.y < catchTop || c.y > state.cannonY + 26) continue;
    const dist = Math.abs(state.cannonX - c.x);
    if (dist < 38 && dist < bestDist) {
      bestDist = dist;
      taken = c;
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
