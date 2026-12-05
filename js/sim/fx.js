import { LANE_L, LANE_R, MAX_FLOATERS, MAX_PARTICLES } from "../constants.js";

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function makeParticle() {
  return { alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 2, color: "#fff" };
}

export function makeFloater() {
  return { alive: false, x: 0, y: 0, text: "", life: 0, max: 1, color: "#fff" };
}

export function addSplat(state, x, y, team, radius) {
  const s = state.splats[state.splatI];
  state.splatI = (state.splatI + 1) % state.splats.length;
  s.alive = true;
  s.age = 0;
  s.life = 0.34;
  s.x = x;
  s.y = y;
  s.team = team;
  s.r = radius;
}

export function addRing(state, x, y, color, maxRadius = 64, life = 0.42) {
  if (!state.rings) return;
  const r = state.rings[state.ringI];
  state.ringI = (state.ringI + 1) % state.rings.length;
  r.alive = true;
  r.age = 0;
  r.life = life;
  r.x = x;
  r.y = y;
  r.maxR = maxRadius;
  r.color = color;
}

export function burst(state, x, y, color, n, speed) {
  const lite = state.quality === "lite";
  const count = lite ? Math.min(n, 3) : n;
  for (let k = 0; k < count; k++) {
    const p = state.particles[state.pCursor];
    state.pCursor = (state.pCursor + 1) % MAX_PARTICLES;
    const a = state.rng() * Math.PI * 2;
    const s = speed * (0.35 + state.rng() * 0.75);
    p.alive = true;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s;
    p.life = 0.22 + state.rng() * 0.28;
    p.max = p.life;
    p.r = 1.6 + state.rng() * 2.4;
    p.color = color;
  }
}

export function floatText(state, x, y, text, color) {
  const f = state.floaters[state.fCursor];
  state.fCursor = (state.fCursor + 1) % MAX_FLOATERS;
  f.alive = true;
  f.x = x;
  f.y = y;
  f.text = text;
  f.color = color;
  f.life = 0.72;
  f.max = 0.72;
  return f;
}

export function updateFx(state, dt) {
  state.shake *= Math.exp(-5.2 * dt);
  if (state.shake < 0.05) state.shake = 0;
  state.flash *= Math.exp(-4.2 * dt);
  if (state.flash < 0.01) state.flash = 0;
  state.baseFlash *= Math.exp(-6 * dt);
  state.muzzle *= Math.exp(-16 * dt);
  state.recoil *= Math.exp(-12 * dt);
  if (state.introT > 0) state.introT -= dt;

  const ps = state.particles;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.alive = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 28 * dt;
  }

  const fs = state.floaters;
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i];
    if (!f.alive) continue;
    f.life -= dt;
    if (f.life <= 0) {
      f.alive = false;
      continue;
    }
    f.y -= 32 * dt;
  }

  for (let i = 0; i < state.gates.length; i++) {
    const g = state.gates[i];
    if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 2.4);
  }

  const splats = state.splats;
  for (let i = 0; i < splats.length; i++) {
    const s = splats[i];
    if (!s.alive) continue;
    s.age += dt;
    if (s.age >= s.life) s.alive = false;
  }

  const rings = state.rings;
  if (rings) {
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      if (!r.alive) continue;
      r.age += dt;
      if (r.age >= r.life) r.alive = false;
    }
  }
}

export function celebrate(state, dt) {
  state.party -= dt;
  if (state.party > 0) return;
  state.party = 0.1;
  const x = LANE_L + state.rng() * (LANE_R - LANE_L);
  const y = state.layout.baseBottom + 20 + state.rng() * 80;
  const colors = ["#3cf0ff", "#ffe08a", "#ff5d7c", "#b8ffcf"];
  burst(state, x, y, colors[(state.rng() * colors.length) | 0], 10, 180);
}
