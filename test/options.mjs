import assert from "node:assert/strict";
import { BUFFS } from "../js/buffs.js";
import { columnAim, createState, beginRun, clearRunners, loadLevel, spawnRunner, step } from "../js/sim.js";
import { zoneFor } from "../js/zones.js";

function fresh() {
  const state = createState();
  beginRun(state);
  state.windup = 0;
  state.phase = "play";
  return state;
}

function countTeam(state, team) {
  let n = 0;
  for (let i = 0; i < state.runners.length; i++) {
    const r = state.runners[i];
    if (r.alive && r.team === team) n += 1;
  }
  return n;
}

const choice = fresh();
const group = 7;
choice.cards.push(
  { x: choice.cannonX, y: choice.cannonY - 8, kind: "spread", group, vy: 40, alive: true },
  { x: choice.cannonX + 120, y: choice.cannonY - 8, kind: "rapid", group, vy: 40, alive: true }
);
step(choice, 1 / 60, { firing: false });
assert.equal(choice.shot.id, "spread");
assert.equal(choice.cards.length, 0, "taking one card clears the whole row");
assert.ok(choice.shot.t <= BUFFS.spread.dur && choice.shot.t > BUFFS.spread.dur - 0.05);

const missed = fresh();
missed.cards.push({ x: missed.cannonX + 140, y: missed.cannonY - 8, kind: "bomb", group: 3, vy: 40, alive: true });
step(missed, 1 / 60, { firing: false });
assert.equal(missed.shot, null);
assert.equal(missed.cards.length, 1);

const spread = fresh();
spread.shot = { id: "spread", t: 12, max: 12 };
spread.fireCd = 0;
const before = countTeam(spread, 0);
step(spread, 1 / 60, { firing: true });
assert.equal(countTeam(spread, 0) - before, 3);

const pierce = fresh();
pierce.shot = { id: "pierce", t: 12, max: 12 };
pierce.fireCd = 0;
step(pierce, 1 / 60, { firing: true });
const blob = pierce.runners.find((r) => r.alive && r.team === 0);
assert.ok(blob);
assert.equal(blob.hp, 6);
assert.ok(blob.r >= 12);

const bomb = fresh();
bomb.shot = null;
bomb.windup = 99;
const mine = spawnRunner(bomb, 0, 200, 320, { hp: 1, bomb: true, vy: 0, vx: 0 });
const nearA = spawnRunner(bomb, 1, 220, 330, { hp: 1, vy: 0, vx: 0 });
const nearB = spawnRunner(bomb, 1, 180, 340, { hp: 1, vy: 0, vx: 0 });
mine.hp = 0.2;
const nearC = spawnRunner(bomb, 1, 200, 320, { hp: 1, vy: 0, vx: 0 });
step(bomb, 1 / 60, { firing: false });
assert.equal(mine.alive, false);
assert.equal(nearA.alive, false);
assert.equal(nearB.alive, false);
assert.equal(nearC.alive, false);

const shield = fresh();
shield.windup = 99;
shield.shieldT = 5;
shield.shieldHp = 5;
const blocked = spawnRunner(shield, 1, shield.cannonX, shield.loseY, { hp: 3, vy: 0, vx: 0 });
step(shield, 1 / 60, { firing: false });
assert.equal(shield.phase, "play");
assert.equal(shield.shieldHp, 2);
assert.equal(blocked.alive, false);

const freeze = fresh();
freeze.windup = 0;
freeze.freezeT = 2;
const red = spawnRunner(freeze, 1, 200, 400, { hp: 1, vy: 120, vx: 0 });
const y0 = red.y;
step(freeze, 1 / 60, { firing: false });
assert.equal(red.y, y0);

const swap = fresh();
swap.shot = { id: "rapid", t: 4, max: 12 };
swap.cards.push({ x: swap.cannonX, y: swap.cannonY, kind: "homing", group: 9, vy: 10, alive: true });
step(swap, 1 / 60, { firing: false });
assert.equal(swap.shot.id, "homing");
swap.cards.push({ x: swap.cannonX, y: swap.cannonY, kind: "shield", group: 10, vy: 10, alive: true });
step(swap, 1 / 60, { firing: false });
assert.equal(swap.shot.id, "homing", "a shield does not replace the shot");
assert.ok(swap.shieldT > 0);

const aimed = fresh();
const bestX = columnAim(aimed, aimed.bestCol);
aimed.cannonX = bestX;
for (let i = 0; i < 60 * 8; i++) {
  step(aimed, 1 / 60, { firing: true, aimX: columnAim(aimed, aimed.bestCol) });
}
assert.equal(aimed.shot, null, "staying on the multiplier does not collect a card");
assert.equal(aimed.shieldT, 0);
assert.equal(aimed.freezeT, 0);

// New Phase 2 cards: clone (SURGE), laser (BEAM), overdrive (GIANT+).
{
  const s = fresh();
  s.shot = { id: "clone", t: 10, max: 10 };
  s.fireCd = 0;
  const beforeClone = countTeam(s, 0);
  step(s, 1 / 60, { firing: true });
  assert.equal(countTeam(s, 0) - beforeClone, 2, "clone card fires twin runners");
}
{
  const s = fresh();
  s.shot = { id: "laser", t: 10, max: 10 };
  s.fireCd = 0;
  step(s, 1 / 60, { firing: true });
  const beam = s.runners.find((r) => r.alive && r.team === 0 && r.beam);
  assert.ok(beam, "laser card spawns a beam runner");
  assert.equal(beam.hp, 4);
}
{
  const s = fresh();
  s.shot = { id: "spread", t: 6, max: 12 };
  s.cards.push({ x: s.cannonX, y: s.cannonY, kind: "overdrive", group: 11, vy: 10, alive: true });
  step(s, 1 / 60, { firing: false });
  assert.equal(s.shot.id, "spread", "overdrive does not replace active shot");
  assert.ok(s.overdriveT > 0, "overdrive timer activates");
}

// Enemy splitter splits on combat death.
{
  const s = fresh();
  clearRunners(s);
  s.windup = 99;
  const sp = spawnRunner(s, 1, 200, 320, { kind: "splitter", hp: 2, vx: 0, vy: 0 });
  spawnRunner(s, 0, 200, 320, { hp: 2, vx: 0, vy: 0 });
  step(s, 1 / 60, { firing: false });
  assert.equal(sp.alive, false);
  assert.equal(countTeam(s, 1), 2, "splitter spawns 2 children on combat kill");
}

// Zones and boss levels every 5th level.
{
  assert.equal(zoneFor(1).id, "neon");
  assert.equal(zoneFor(5).isBoss, true);
  assert.equal(zoneFor(6).id, "forge");
  assert.equal(zoneFor(11).id, "cryo");
  assert.equal(zoneFor(16).id, "toxic");
  assert.equal(zoneFor(21).id, "citadel");

  const s = fresh();
  loadLevel(s, 5);
  s.phase = "play";
  s.windup = 0;
  assert.equal(s.isBoss, true);
  s.base.hp = Math.floor(s.base.max * 0.65);
  step(s, 1 / 60, { firing: false });
  assert.equal(s.bossPhase, 1, "boss base threshold spawns phase 1 titan");
  assert.ok(s.runners.some((r) => r.alive && r.team === 1 && r.kind === "boss"));
}

// Shooting a bonus card mid-lane claims it after 4 hits.
{
  const s = fresh();
  clearRunners(s);
  s.windup = 99;
  s.cards.push({ x: 200, y: 360, kind: "rapid", group: 42, vy: 0, hits: 0, need: 4, alive: true });
  for (let i = 0; i < 4; i++) {
    spawnRunner(s, 0, 200 + (i - 1.5) * 4, 360, { vy: 0, vx: 0, hp: 1 });
  }
  step(s, 1 / 60, { firing: false });
  assert.equal(s.shot?.id, "rapid", "shooting a bonus card claims it mid-lane");
  assert.equal(s.cards.length, 0);
}

console.log("options ok");
