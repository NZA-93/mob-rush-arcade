import assert from "node:assert/strict";
import { generateLevel } from "../js/level.js";
import { updateAutoQuality } from "../js/quality.js";
import { commitRunRecords, defaultRecords, formatShareText, loadRecords, saveRecords } from "../js/records.js";
import { dailyRunInfo, hashSeed, randomSeedCode, seedFromCode } from "../js/seeds.js";
import { defaultSettings, loadSettings, saveSettings } from "../js/settings.js";
import { beginRun, clearRunners, createState, spawnRunner, step } from "../js/sim.js";

// Deterministic seed & daily helpers.
const d1 = dailyRunInfo("2026-12-04");
const d2 = dailyRunInfo("2026-12-04");
const d3 = dailyRunInfo("2026-12-05");
assert.equal(d1.seed, d2.seed, "same date produces identical daily seed");
assert.equal(d1.code, "DAILY-2026-12-04");
assert.notEqual(d1.seed, d3.seed, "different dates produce different daily seeds");
assert.equal(seedFromCode("daily-2026-12-04").seed, d1.seed, "seedFromCode parses daily code");
assert.equal(randomSeedCode(() => 0.1).length, 6);

// Different run seeds alter layouts; identical seeds reproduce identically.
const layout = createState().layout;
const sig = (lvl) => lvl.gates.map((g) => `${g.kind}${g.value}@${g.col}:${g.row}`).join("|");
const a1 = generateLevel(8, layout, hashSeed("ALPHA1"));
const a2 = generateLevel(8, layout, hashSeed("ALPHA1"));
assert.equal(sig(a1), sig(a2), "same run seed reproduces same level");
let anyDiff = false;
for (let L = 5; L <= 15; L++) {
  if (sig(generateLevel(L, layout, hashSeed("ALPHA1"))) !== sig(generateLevel(L, layout, hashSeed("BETA99")))) {
    anyDiff = true;
    break;
  }
}
assert.ok(anyDiff, "different run seeds produce different layouts");

// Streak multiplier and run stats.
{
  const s = createState();
  beginRun(s, { mode: "daily", code: d1.code, seed: d1.seed, dateKey: d1.dateKey });
  clearRunners(s);
  s.windup = 99;
  // Spawn 15 enemies and a strength-15 giant to build a kill streak.
  spawnRunner(s, 0, 200, 320, { hp: 15, giant: true, r: 16, vx: 0, vy: 0 });
  for (let i = 0; i < 15; i++) {
    spawnRunner(s, 1, 200, 320, { hp: 1, r: 6, vx: 0, vy: 0 });
  }
  step(s, 1 / 60, { firing: false });
  assert.equal(s.kills, 15, "kills counted");
  assert.ok(s.mult > 1, `streak multiplier activates (${s.mult})`);
  assert.ok(s.maxMult >= 1.25);
  assert.ok(s.score > 150, `streak boosts score beyond 1x (${s.score})`);
  assert.ok(s.runTime > 0, "runTime advances during play");

  // Streak decays back to 1x after window expires.
  for (let i = 0; i < 180; i++) step(s, 1 / 60, { firing: false });
  assert.equal(s.mult, 1, "streak decays after inactivity");
}

// Local records persistence and share text.
{
  const map = new Map();
  const fakeStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const rec = defaultRecords();
  const s = createState();
  beginRun(s, { mode: "daily", code: d1.code, seed: d1.seed, dateKey: d1.dateKey });
  s.score = 12340;
  s.level = 7;
  s.kills = 88;
  s.runTime = 125;
  const badges = commitRunRecords(rec, s, "2026-12-04");
  assert.equal(badges.newBestScore, true);
  assert.equal(badges.newBestLevel, true);
  assert.equal(badges.newDailyBest, true);
  saveRecords(fakeStorage, rec);
  const reloaded = loadRecords(fakeStorage);
  assert.equal(reloaded.bestScore, 12340);
  assert.equal(reloaded.bestLevel, 7);
  assert.equal(reloaded.dailyBestScore, 12340);

  const share = formatShareText(s, "https://example.com/mob-rush/");
  assert.ok(share.includes("DAILY-2026-12-04"));
  assert.ok(share.includes("12,340"));
  assert.ok(share.includes("?seed=DAILY-2026-12-04"));
}

// Settings persistence and validation.
{
  const map = new Map();
  const fakeStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
  const s = defaultSettings();
  s.sfxVolume = 0.6;
  s.musicVolume = 0.3;
  s.haptics = false;
  s.quality = "lite";
  s.reducedMotion = "on";
  s.colorBlind = true;
  saveSettings(fakeStorage, s);
  const loaded = loadSettings(fakeStorage);
  assert.equal(loaded.sfxVolume, 0.6);
  assert.equal(loaded.musicVolume, 0.3);
  assert.equal(loaded.haptics, false);
  assert.equal(loaded.quality, "lite");
  assert.equal(loaded.reducedMotion, "on");
  assert.equal(loaded.colorBlind, true);
}

// Auto graphics quality steps down under low FPS and recovers under sustained high FPS.
{
  const q = { quality: "high", lowFps: 0, highFps: 0 };
  updateAutoQuality(q, 32);
  assert.equal(q.quality, "high", "single low FPS sample does not thrash");
  updateAutoQuality(q, 34);
  assert.equal(q.quality, "lite", "two low FPS samples step down to lite");
  updateAutoQuality(q, 58);
  updateAutoQuality(q, 59);
  updateAutoQuality(q, 58);
  assert.equal(q.quality, "lite", "recovery requires 4 smooth samples");
  updateAutoQuality(q, 60);
  assert.equal(q.quality, "high", "sustained smooth FPS recovers to high");
}

console.log("runs ok");
