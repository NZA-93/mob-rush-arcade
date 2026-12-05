/** Tiny WebAudio synth + threat-reactive arcade music. No samples, license-clean. */

const BASS_NOTES = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
const ARP_NOTES = [220, 261.63, 329.63, 392, 329.63, 261.63, 440, 392];
const BOSS_BASS = [98, 98, 116.54, 98, 130.81, 116.54, 92.5, 98];

export function createAudio() {
  const last = {
    shoot: 0,
    good: 0,
    bad: 0,
    hit: 0,
    base: 0,
    giant: 0,
    ready: 0,
    pick: 0,
    bomb: 0,
    freeze: 0,
    boss: 0,
    split: 0,
    beam: 0,
  };
  let ctx = null;
  let sfxBus = null;
  let musicBus = null;
  let noiseBuf = null;
  let muted = false;
  let sfxVolume = 0.85;
  let musicVolume = 0.45;
  let musicStep = 0;
  let musicAcc = 0;

  function applyGains() {
    if (sfxBus) sfxBus.gain.value = muted ? 0 : 0.25 * sfxVolume;
    if (musicBus) musicBus.gain.value = muted ? 0 : 0.14 * musicVolume;
  }

  function unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      if (!ctx) {
        ctx = new AC();
        sfxBus = ctx.createGain();
        sfxBus.connect(ctx.destination);
        musicBus = ctx.createGain();
        musicBus.connect(ctx.destination);
        applyGains();
        const len = Math.floor(ctx.sampleRate * 0.25);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === "suspended") {
        const pending = ctx.resume();
        if (pending && typeof pending.catch === "function") pending.catch(() => {});
      }
    } catch {
      ctx = null;
    }
  }

  function setMuted(value) {
    muted = !!value;
    applyGains();
  }

  function setSfxVolume(v) {
    sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    applyGains();
  }

  function setMusicVolume(v) {
    musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
    applyGains();
  }

  function tone(freq, dur, type, gain, to, delay = 0, bus = sfxBus) {
    if (!ctx || muted || !bus) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(1, freq), t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
    g.gain.setValueAtTime(Math.max(0.0001, gain), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, gain, freq, bus = sfxBus) {
    if (!ctx || muted || !noiseBuf || !bus) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gain), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(bus);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function throttled(key, gap) {
    if (!ctx) return false;
    const now = ctx.currentTime;
    if (now - last[key] < gap) return false;
    last[key] = now;
    return true;
  }

  function flush(sfx) {
    if (!ctx || muted || sfxVolume <= 0.001) return;
    try {
      flushNow(sfx);
    } catch {
      ctx = null;
    }
  }

  function flushNow(sfx) {
    if (sfx.shoot && throttled("shoot", 0.09)) {
      noise(0.03, 0.05, 400);
      tone(210, 0.04, "sine", 0.04, 140);
    }
    if (sfx.good && throttled("good", 0.07)) {
      tone(523, 0.07, "sine", 0.06, 660);
      tone(784, 0.09, "sine", 0.05, 988, 0.05);
    }
    if (sfx.bad && throttled("bad", 0.08)) {
      tone(196, 0.1, "square", 0.04, 90);
    }
    if (sfx.hit && throttled("hit", 0.045)) {
      noise(0.04, 0.05, 900);
    }
    if (sfx.base && throttled("base", 0.06)) {
      tone(92, 0.12, "sine", 0.08, 48);
      noise(0.08, 0.06, 200);
    }
    if (sfx.giant && throttled("giant", 0.12)) {
      tone(70, 0.22, "sawtooth", 0.05, 180);
      tone(140, 0.16, "square", 0.03, 60);
    }
    if (sfx.ready && throttled("ready", 0.1)) {
      tone(880, 0.07, "sine", 0.06, 1320);
    }
    if (sfx.pick && throttled("pick", 0.12)) {
      tone(660, 0.07, "sine", 0.06, 880);
      tone(990, 0.1, "triangle", 0.05, 1320, 0.06);
    }
    if (sfx.bomb && throttled("bomb", 0.1)) {
      noise(0.12, 0.08, 180);
      tone(90, 0.18, "sine", 0.08, 40);
    }
    if (sfx.freeze && throttled("freeze", 0.2)) {
      tone(1400, 0.12, "sine", 0.04, 700);
      tone(1800, 0.16, "triangle", 0.03, 900, 0.04);
    }
    if (sfx.boss && throttled("boss", 0.25)) {
      tone(65, 0.34, "sawtooth", 0.07, 42);
      tone(130, 0.28, "square", 0.04, 82, 0.06);
      noise(0.18, 0.06, 160);
    }
    if (sfx.split && throttled("split", 0.09)) {
      tone(420, 0.08, "triangle", 0.05, 680);
      tone(580, 0.09, "sine", 0.04, 340, 0.04);
    }
    if (sfx.beam && throttled("beam", 0.08)) {
      tone(980, 0.07, "sawtooth", 0.035, 360);
    }
    if (sfx.win) {
      tone(523, 0.12, "sine", 0.07, 523, 0);
      tone(659, 0.12, "sine", 0.07, 659, 0.1);
      tone(784, 0.14, "sine", 0.07, 784, 0.2);
      tone(1046, 0.22, "sine", 0.06, 1046, 0.3);
    }
    if (sfx.lose) {
      tone(240, 0.45, "sawtooth", 0.05, 40);
      noise(0.3, 0.05, 300);
    }
  }

  function tickMusic(dt, opts = {}) {
    if (!ctx || muted || musicVolume <= 0.001 || ctx.state !== "running") return;
    if (!opts.playing || opts.paused) {
      musicAcc = 0;
      return;
    }
    const threat = Math.max(0, Math.min(1, opts.threat || 0));
    const bpm = 112 + threat * 30 + (opts.isBoss ? 8 : 0);
    const stepDur = 60 / bpm / 2; // 8th notes
    musicAcc += dt;
    if (musicAcc < stepDur) return;
    musicAcc -= stepDur;
    if (musicAcc > stepDur) musicAcc = 0;

    try {
      const idx = musicStep % 8;
      const bassTable = opts.isBoss ? BOSS_BASS : BASS_NOTES;
      const root = bassTable[idx];
      // Steady warm bass pulse on every beat, faster double-time when threat rises.
      if (musicStep % 2 === 0 || threat > 0.45) {
        tone(root, stepDur * 0.85, "triangle", 0.26, root * 0.96, 0, musicBus);
      }
      // Melodic synth arpeggio intensifies with threat.
      if (threat > 0.15 || opts.isBoss || musicStep % 4 === 0) {
        const arp = ARP_NOTES[(musicStep + (opts.level || 1)) % ARP_NOTES.length];
        const amp = 0.09 + threat * 0.12;
        tone(arp * (opts.isBoss ? 0.94 : 1), stepDur * 0.65, "sine", amp, arp, 0, musicBus);
      }
      // Subtle hi-hat pulse under danger or boss pressure.
      if ((threat > 0.4 || opts.isBoss) && musicStep % 2 === 1) {
        noise(0.025, 0.06 + threat * 0.07, 4200, musicBus);
      }
      musicStep = (musicStep + 1) & 1023;
    } catch {
      ctx = null;
    }
  }

  return {
    unlock,
    flush,
    tickMusic,
    setMuted,
    setSfxVolume,
    setMusicVolume,
    get muted() {
      return muted;
    },
  };
}
