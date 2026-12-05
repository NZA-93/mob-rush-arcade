import { LANE_L, LANE_R } from "../constants.js";
import { addRing, burst, clamp } from "./fx.js";
import { spawnRunner } from "./runners.js";

export function resetBuffs(state) {
  state.shot = null;
  state.shieldT = 0;
  state.shieldHp = 0;
  state.freezeT = 0;
  state.overdriveT = 0;
}

export function tickBuffs(state, dt) {
  if (state.shot) {
    state.shot.t -= dt;
    if (state.shot.t <= 0) state.shot = null;
  }
  if (state.shieldT > 0) {
    state.shieldT -= dt;
    if (state.shieldT <= 0) {
      state.shieldT = 0;
      state.shieldHp = 0;
    }
  }
  if (state.freezeT > 0) state.freezeT = Math.max(0, state.freezeT - dt);
  if (state.overdriveT > 0) state.overdriveT = Math.max(0, state.overdriveT - dt);
}

export function shotId(state) {
  return state.shot ? state.shot.id : null;
}

export function shotInterval(state) {
  const every = state.tune.fireEvery;
  const id = shotId(state);
  if (id === "rapid") return every * 0.42;
  if (id === "bomb") return every * 1.85;
  if (id === "pierce") return every * 1.45;
  if (id === "spread") return every * 1.2;
  if (id === "clone") return every * 1.15;
  if (id === "laser") return every * 1.35;
  return every;
}

function noteShot(state, recoil) {
  state.sfx.shoot = 1;
  state.muzzle = 1;
  state.recoil = recoil;
  const chargeScale = (shotId(state) === "rapid" ? 0.55 : 1) * (state.overdriveT > 0 ? 2.4 : 1);
  state.charge += state.tune.chargePerShot * chargeScale;
  if (state.charge >= 100) {
    state.charge = 100;
    if (!state.chargeReady) {
      state.chargeReady = true;
      state.sfx.ready = 1;
    }
  }
}

export function fire(state) {
  const id = shotId(state);
  const y = state.cannonY - 40;
  if (state.chargeReady) {
    const hp = state.tune.giantHp;
    spawnRunner(state, 0, state.cannonX, y, {
      vx: (state.rng() * 2 - 1) * 10,
      vy: -state.tune.playerSpeed * 1.04,
      hp,
      maxHp: hp,
      giant: true,
      r: 14,
      homing: id === "homing",
      fromCannon: true,
    });
    state.charge = 0;
    state.chargeReady = false;
    state.sfx.giant = 1;
    state.muzzle = 1;
    state.recoil = 10;
    state.shake = Math.min(14, state.shake + 3.5);
    addRing(state, state.cannonX, y, "#ffd15a", 62, 0.36);
    burst(state, state.cannonX, y, "#ffe08a", 14, 160);
    return;
  }

  if (id === "spread") {
    const speed = state.tune.playerSpeed;
    let any = false;
    const angles = [-0.2, 0, 0.2];
    for (let i = 0; i < angles.length; i++) {
      const a = angles[i];
      const spawned = spawnRunner(state, 0, state.cannonX, y, {
        vx: Math.sin(a) * speed * 0.62,
        vy: -Math.cos(a) * speed * (0.96 + state.rng() * 0.06),
        fromCannon: true,
      });
      if (spawned) any = true;
    }
    if (any) noteShot(state, 6);
    return;
  }

  if (id === "bomb") {
    const spawned = spawnRunner(state, 0, state.cannonX, y, {
      vx: (state.rng() * 2 - 1) * 8,
      vy: -state.tune.playerSpeed * 0.9,
      hp: 4,
      maxHp: 4,
      r: 11,
      bomb: true,
      fromCannon: true,
    });
    if (spawned) {
      noteShot(state, 8);
      burst(state, state.cannonX, y, "#ffb15a", 6, 80);
    }
    return;
  }

  if (id === "clone") {
    const speed = state.tune.playerSpeed;
    let any = false;
    for (const off of [-9, 9]) {
      const x = clamp(state.cannonX + off, LANE_L + 10, LANE_R - 10);
      const spawned = spawnRunner(state, 0, x, y, {
        vx: (state.rng() * 2 - 1) * 8,
        vy: -speed * (0.98 + state.rng() * 0.06),
        fromCannon: true,
      });
      if (spawned) any = true;
    }
    if (any) noteShot(state, 5.5);
    return;
  }

  if (id === "laser") {
    const spawned = spawnRunner(state, 0, state.cannonX, y, {
      vx: 0,
      vy: -state.tune.playerSpeed * 1.65,
      hp: 4,
      maxHp: 4,
      r: 8.5,
      beam: true,
      fromCannon: true,
    });
    if (spawned) {
      noteShot(state, 6);
      state.sfx.beam = 1;
    }
    return;
  }

  if (id === "pierce") {
    const hp = 6;
    const spawned = spawnRunner(state, 0, state.cannonX, y, {
      vx: (state.rng() * 2 - 1) * 8,
      vy: -state.tune.playerSpeed * 0.98,
      hp,
      maxHp: hp,
      r: 12,
      fromCannon: true,
    });
    if (spawned) noteShot(state, 7);
    return;
  }

  const spread = (state.rng() * 2 - 1) * (id === "rapid" ? 22 : 16);
  const x = clamp(state.cannonX + spread, LANE_L + 10, LANE_R - 10);
  const spawned = spawnRunner(state, 0, x, y, {
    vx: (state.rng() * 2 - 1) * 18,
    vy: -state.tune.playerSpeed * (0.96 + state.rng() * 0.08),
    homing: id === "homing",
    fromCannon: true,
  });
  if (spawned) noteShot(state, 5);
}
