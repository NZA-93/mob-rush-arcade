/** Five-level visual and mechanical zones. Pure data so sim and 3D share it cleanly. */
export const ZONES = [
  {
    id: "neon",
    name: "NEON ALLEY",
    mechanic: "classic",
    palette: {
      bg: 0x10182a,
      ground: 0x0d121c,
      rail: 0x9eb4cc,
      fort: 0x8a2436,
      battlement: 0xc43a52,
    },
  },
  {
    id: "forge",
    name: "SOLAR FORGE",
    mechanic: "pulse",
    palette: {
      bg: 0x1d130f,
      ground: 0x160e0b,
      rail: 0xd49c6a,
      fort: 0x9a3016,
      battlement: 0xe06030,
    },
  },
  {
    id: "cryo",
    name: "CRYO VAULT",
    mechanic: "boost",
    palette: {
      bg: 0x0c1b28,
      ground: 0x091520,
      rail: 0x8ad8f0,
      fort: 0x26547c,
      battlement: 0x5aa8e0,
    },
  },
  {
    id: "toxic",
    name: "TOXIC LAB",
    mechanic: "swarm",
    palette: {
      bg: 0x141026,
      ground: 0x0f0c1d,
      rail: 0x84d89a,
      fort: 0x5a247a,
      battlement: 0x9a48c8,
    },
  },
  {
    id: "citadel",
    name: "CRIMSON CITADEL",
    mechanic: "elite",
    palette: {
      bg: 0x1a0c14,
      ground: 0x140910,
      rail: 0xd8889e,
      fort: 0x7c1428,
      battlement: 0xd83254,
    },
  },
];

export function zoneFor(level) {
  const L = Math.max(1, level | 0);
  const idx = Math.floor((L - 1) / 5);
  const base = ZONES[idx % ZONES.length];
  return {
    ...base,
    index: idx % ZONES.length,
    cycle: Math.floor(idx / ZONES.length) + 1,
    isBoss: L % 5 === 0,
  };
}
