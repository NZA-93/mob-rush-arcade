/** Graphics quality hysteresis: steps down under sustained low FPS and recovers when FPS stays smooth. */

export function updateAutoQuality(state, fps) {
  if (fps < 40) {
    state.lowFps = (state.lowFps || 0) + 1;
    state.highFps = 0;
  } else if (fps >= 55) {
    state.highFps = (state.highFps || 0) + 1;
    state.lowFps = 0;
  } else {
    state.lowFps = 0;
    state.highFps = 0;
  }

  if (state.quality === "high" && state.lowFps >= 2) {
    state.quality = "lite";
    state.lowFps = 0;
    return true;
  }
  if (state.quality === "lite" && state.highFps >= 4) {
    state.quality = "high";
    state.highFps = 0;
    return true;
  }
  return false;
}
