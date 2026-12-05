import { BEST_KEY, RECORDS_KEY } from "./constants.js";
import { dailyDateKey } from "./seeds.js";

export function defaultRecords() {
  return {
    bestScore: 0,
    bestLevel: 0,
    runsPlayed: 0,
    dailyDate: "",
    dailyBestScore: 0,
    dailyBestLevel: 0,
  };
}

export function loadRecords(storage) {
  const rec = defaultRecords();
  if (!storage) return rec;
  try {
    const legacy = Number(storage.getItem(BEST_KEY) || 0);
    if (Number.isFinite(legacy) && legacy > 0) rec.bestScore = legacy;
    const raw = storage.getItem(RECORDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (Number.isFinite(parsed.bestScore)) rec.bestScore = Math.max(rec.bestScore, parsed.bestScore);
        if (Number.isFinite(parsed.bestLevel)) rec.bestLevel = Math.max(0, parsed.bestLevel | 0);
        if (Number.isFinite(parsed.runsPlayed)) rec.runsPlayed = Math.max(0, parsed.runsPlayed | 0);
        if (typeof parsed.dailyDate === "string") rec.dailyDate = parsed.dailyDate;
        if (Number.isFinite(parsed.dailyBestScore)) rec.dailyBestScore = Math.max(0, parsed.dailyBestScore | 0);
        if (Number.isFinite(parsed.dailyBestLevel)) rec.dailyBestLevel = Math.max(0, parsed.dailyBestLevel | 0);
      }
    }
  } catch {
    /* private mode or corrupt JSON */
  }
  return rec;
}

export function saveRecords(storage, rec) {
  if (!storage) return;
  try {
    storage.setItem(BEST_KEY, String(rec.bestScore | 0));
    storage.setItem(RECORDS_KEY, JSON.stringify(rec));
  } catch {
    /* private mode */
  }
}

export function commitRunRecords(rec, state, today = dailyDateKey()) {
  const badges = {
    newBestScore: false,
    newBestLevel: false,
    newDailyBest: false,
  };
  rec.runsPlayed += 1;
  const score = Math.max(0, state.score | 0);
  const level = Math.max(1, state.level | 0);
  if (score > rec.bestScore) {
    rec.bestScore = score;
    badges.newBestScore = true;
  }
  if (level > rec.bestLevel) {
    rec.bestLevel = level;
    badges.newBestLevel = true;
  }
  if (state.runMode === "daily") {
    const key = state.dailyDate || today;
    if (rec.dailyDate !== key) {
      rec.dailyDate = key;
      rec.dailyBestScore = 0;
      rec.dailyBestLevel = 0;
    }
    if (score > rec.dailyBestScore) {
      rec.dailyBestScore = score;
      rec.dailyBestLevel = Math.max(rec.dailyBestLevel, level);
      badges.newDailyBest = true;
    } else if (level > rec.dailyBestLevel) {
      rec.dailyBestLevel = level;
    }
  }
  return badges;
}

export function formatShareText(state, originUrl = "") {
  const modeLabel = state.runMode === "daily" ? state.runCode : `Seed ${state.runCode || "CLASSIC"}`;
  const mins = Math.floor((state.runTime || 0) / 60);
  const secs = String(Math.floor((state.runTime || 0) % 60)).padStart(2, "0");
  const base = `Mob Rush (${modeLabel}) — Score ${Math.max(0, state.score | 0).toLocaleString("en-US")} · Level ${state.level} · ${mins}:${secs} · ${state.kills | 0} beaten`;
  if (!originUrl) return base;
  const url = state.runCode
    ? `${originUrl.split("?")[0]}?seed=${encodeURIComponent(state.runCode)}`
    : originUrl.split("?")[0];
  return `${base}\n${url}`;
}
