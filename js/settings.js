import { MUTE_KEY, SETTINGS_KEY } from "./constants.js";

export function defaultSettings() {
  return {
    sfxVolume: 0.85,
    musicVolume: 0.45,
    muted: false,
    autoFire: true,
    haptics: true,
    quality: "auto",
    reducedMotion: "system",
    colorBlind: false,
  };
}

function clamp01(v, fallback) {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
}

export function loadSettings(storage) {
  const s = defaultSettings();
  if (!storage) return s;
  try {
    if (storage.getItem(MUTE_KEY) === "1") s.muted = true;
    const raw = storage.getItem(SETTINGS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === "object") {
        s.sfxVolume = clamp01(p.sfxVolume, s.sfxVolume);
        s.musicVolume = clamp01(p.musicVolume, s.musicVolume);
        if (typeof p.muted === "boolean") s.muted = p.muted;
        if (typeof p.autoFire === "boolean") s.autoFire = p.autoFire;
        if (typeof p.haptics === "boolean") s.haptics = p.haptics;
        if (p.quality === "auto" || p.quality === "high" || p.quality === "lite") s.quality = p.quality;
        if (p.reducedMotion === "system" || p.reducedMotion === "on" || p.reducedMotion === "off") {
          s.reducedMotion = p.reducedMotion;
        }
        if (typeof p.colorBlind === "boolean") s.colorBlind = p.colorBlind;
      }
    }
  } catch {
    /* ignore corrupt storage */
  }
  return s;
}

export function saveSettings(storage, s) {
  if (!storage) return;
  try {
    storage.setItem(MUTE_KEY, s.muted ? "1" : "0");
    storage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
}
