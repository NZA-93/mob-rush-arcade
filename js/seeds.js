/** Run seed and daily run helpers. Pure & deterministic so Node tests and browser match. */

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function hashSeed(input) {
  const str = String(input ?? "");
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 1 : h;
}

export function randomSeedCode(rand = Math.random) {
  let out = "";
  for (let i = 0; i < 6; i++) {
    out += ALPHABET[Math.floor(rand() * ALPHABET.length) % ALPHABET.length];
  }
  return out;
}

export function dailyDateKey(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dailyRunInfo(date = new Date()) {
  const dateKey = typeof date === "string" ? date : dailyDateKey(date);
  const code = `DAILY-${dateKey}`;
  return {
    mode: "daily",
    dateKey,
    code,
    seed: hashSeed(code),
  };
}

export function seedFromCode(raw) {
  const clean = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 24);
  if (!clean) return null;
  if (clean.startsWith("DAILY-")) {
    return { mode: "daily", dateKey: clean.slice(6), code: clean, seed: hashSeed(clean) };
  }
  return { mode: "seeded", code: clean, seed: hashSeed(clean) };
}
