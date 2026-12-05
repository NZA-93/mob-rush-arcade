/** Timed shot and utility choices. They expire. Nothing here is a permanent upgrade. */
export const BUFFS = {
  spread: { name: "SPREAD", line: "3-WAY", dur: 12, color: "#7ecbff" },
  rapid: { name: "RAPID", line: "FAST", dur: 12, color: "#ffe08a" },
  pierce: { name: "PIERCE", line: "HEAVY", dur: 12, color: "#d7ecff" },
  homing: { name: "HOMING", line: "SEEK", dur: 12, color: "#c9a6ff" },
  shield: { name: "SHIELD", line: "WALL", dur: 10, color: "#8af0ff" },
  bomb: { name: "BOMBS", line: "BOOM", dur: 12, color: "#ffb15a" },
  freeze: { name: "FREEZE", line: "STOP", dur: 5.0, color: "#b9f6ff" },
  clone: { name: "SURGE", line: "TWIN", dur: 11, color: "#7eff9e" },
  laser: { name: "BEAM", line: "ZAP", dur: 10, color: "#5affd4" },
  overdrive: { name: "GIANT+", line: "MEGA", dur: 10, color: "#ffe866" },
};

export function buffPool(level) {
  const pool = ["spread", "rapid", "pierce"];
  if (level >= 2) pool.push("shield", "homing", "clone");
  if (level >= 3) pool.push("bomb", "freeze");
  if (level >= 4) pool.push("laser");
  if (level >= 5) pool.push("overdrive");
  return pool;
}
