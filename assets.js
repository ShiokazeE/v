(function () {
  window.App = window.App || {};

  const STORAGE_KEY = "shiokaze_ascii_profile_v3";

  // Профиль по умолчанию (отредактируйте под себя перед загрузкой на GitHub)
  const DEFAULT_PROFILE = {
    name: "shiokaze",
    role: "frontend · tools · dark minimalism",
    bio: "собираю тихие интерфейсы, интерактивные сцены на canvas и небольшие утилиты. люблю контраст между цифровым шумом и спокойствием.",
    email: "hello@shiokaze.dev",
    github: "https://github.com/ShiokazeE",
    telegram: "https://t.me/shiokaze",
    projects: [
      {
        title: "quiet-field",
        meta: "canvas / web audio",
        desc: "процедурный 3D ascii-цветок с переходом в физическое пшеничное поле",
        url: "https://shiokazee.github.io",
        silhouette: "tree"
      },
      {
        title: "vesper-net",
        meta: "python / desktop",
        desc: "минималистичный сетевой клиент и автоматизация маршрутов под windows",
        url: "https://github.com/ShiokazeE",
        silhouette: "pylon"
      },
      {
        title: "silent-scroll",
        meta: "html / css / lerp",
        desc: "многослойный параллакс и тёмная веб-визитка с плавной инерцией",
        url: "https://shiokazee.github.io",
        silhouette: "lighthouse"
      },
      {
        title: "mod-dock",
        meta: "python / xml",
        desc: "менеджер сборок с проверкой конфликтов и пресетами в один клик",
        url: "https://github.com/ShiokazeE",
        silhouette: "terminal"
      }
    ]
  };

  // Палитры времени суток
  const PALETTES = {
    night: {
      skyTop: [7, 8, 13],
      skyMid: [14, 15, 22],
      skyHor: [26, 23, 22],
      hillFar: [18, 17, 20],
      hillNear: [13, 12, 14],
      wheatDark: [54, 46, 30],
      wheatMid: [118, 96, 56],
      wheatLight: [204, 174, 108],
      wheatTip: [244, 224, 168],
      flowerBase: [112, 68, 82],
      flowerRim: [215, 206, 214],
      flowerCore: [238, 196, 98],
      hasStars: true,
      hasMoon: true,
      hasFireflies: true,
      hasBirds: false
    },
    dusk: {
      skyTop: [14, 11, 14],
      skyMid: [28, 20, 19],
      skyHor: [68, 42, 26],
      hillFar: [28, 19, 16],
      hillNear: [19, 14, 11],
      wheatDark: [64, 44, 22],
      wheatMid: [146, 102, 46],
      wheatLight: [222, 168, 86],
      wheatTip: [252, 222, 152],
      flowerBase: [136, 44, 58],
      flowerRim: [228, 190, 176],
      flowerCore: [246, 192, 82],
      hasStars: true,
      hasMoon: false,
      hasFireflies: true,
      hasBirds: true
    },
    day: {
      skyTop: [22, 24, 25],
      skyMid: [38, 39, 36],
      skyHor: [62, 58, 46],
      hillFar: [34, 32, 25],
      hillNear: [24, 22, 17],
      wheatDark: [72, 62, 36],
      wheatMid: [152, 132, 74],
      wheatLight: [216, 192, 118],
      wheatTip: [248, 234, 184],
      flowerBase: [128, 92, 92],
      flowerRim: [218, 208, 196],
      flowerCore: [226, 188, 104],
      hasStars: false,
      hasMoon: false,
      hasFireflies: false,
      hasBirds: true
    }
  };

  // 5 ASCII-силуэтов на дальнем холме
  const SILHOUETTES = {
    tree: [
      "    .:*:.    ",
      "  .:*****:.  ",
      " .*********. ",
      "  '*##|##*'  ",
      "      |      ",
      "     /|\\     "
    ],
    pylon: [
      "     /|\\     ",
      "  --/-+-\\--  ",
      "    / | \\    ",
      "  -/--+--\\-  ",
      "   /  |  \\   ",
      "  /___|___\\  "
    ],
    lighthouse: [
      "    \\ * /    ",
      "    [===]    ",
      "     |#|     ",
      "    /| |\\    ",
      "   / |#| \\   ",
      "  /__|_|__\\  "
    ],
    tower: [
      "      *      ",
      "     )|(     ",
      "     /|\\     ",
      "    / | \\    ",
      "   /--|--\\   ",
      "  /   |   \\  "
    ],
    terminal: [
      "  .-------.  ",
      "  | >_    |  ",
      "  | ...   |  ",
      "  '-------'  ",
      "    __|__    ",
      "   /_____\\   "
    ]
  };

  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_PROFILE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_PROFILE),
        ...parsed,
        projects: Array.isArray(parsed.projects) && parsed.projects.length
          ? parsed.projects
          : structuredClone(DEFAULT_PROFILE.projects)
      };
    } catch {
      return structuredClone(DEFAULT_PROFILE);
    }
  }

  function saveProfile(profile) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {}
  }

  function resetProfile() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    return structuredClone(DEFAULT_PROFILE);
  }

  const Utils = {
    clamp(v, lo = 0, hi = 1) {
      return v < lo ? lo : v > hi ? hi : v;
    },
    lerp(a, b, t) {
      return a + (b - a) * t;
    },
    easeOutCubic(t) {
      t = Utils.clamp(t, 0, 1);
      return 1 - Math.pow(1 - t, 3);
    },
    easeInOutSine(t) {
      t = Utils.clamp(t, 0, 1);
      return -(Math.cos(Math.PI * t) - 1) / 2;
    },
    rand(min, max) {
      return min + Math.random() * (max - min);
    },
    rgb(r, g, b, a = 1) {
      const rr = Math.max(0, Math.min(255, r | 0));
      const gg = Math.max(0, Math.min(255, g | 0));
      const bb = Math.max(0, Math.min(255, b | 0));
      return a >= 0.999 ? `rgb(${rr},${gg},${bb})` : `rgba(${rr},${gg},${bb},${a.toFixed(3)})`;
    },
    detectTimeMode() {
      const h = new Date().getHours();
      if (h >= 21 || h < 5) return "night";
      if ((h >= 5 && h < 8) || (h >= 17 && h < 21)) return "dusk";
      return "day";
    }
  };

  // --- Процедурный Web Audio API ---
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.started = false;
      this.droneGain = null;
      this.tinnitusOsc = null;
      this.tinnitusGain = null;
      this.fieldFilter = null;
      this.windGain = null;
      this.padGain = null;
      this.rustleGain = null;
      this.rustlePan = null;
      this.noiseBuf = null;
    }

    init() {
      if (this.started) {
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;

      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this._setupAct1();
      this._setupAct2();
      this.started = true;
    }

    _setupAct1() {
      const ctx = this.ctx;
      this.droneGain = ctx.createGain();
      this.droneGain.gain.value = 0.0001;

      const dFilter = ctx.createBiquadFilter();
      dFilter.type = "lowpass";
      dFilter.frequency.value = 115;

      const osc1 = ctx.createOscillator();
      osc1.type = "sawtooth";
      osc1.frequency.value = 44;

      const osc2 = ctx.createOscillator();
      osc2.type = "sine";
      osc2.frequency.value = 46.5;

      osc1.connect(dFilter);
      osc2.connect(dFilter);
      dFilter.connect(this.droneGain);
      this.droneGain.connect(this.master);
      osc1.start();
      osc2.start();

      this.tinnitusOsc = ctx.createOscillator();
      this.tinnitusOsc.type = "sine";
      this.tinnitusOsc.frequency.value = 2850;
      this.tinnitusGain = ctx.createGain();
      this.tinnitusGain.gain.value = 0.0001;
      this.tinnitusOsc.connect(this.tinnitusGain);
      this.tinnitusGain.connect(this.master);
      this.tinnitusOsc.start();
    }

    _setupAct2() {
      const ctx = this.ctx;
      this.fieldFilter = ctx.createBiquadFilter();
      this.fieldFilter.type = "lowpass";
      this.fieldFilter.frequency.value = 2600;
      this.fieldFilter.connect(this.master);

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.noiseBuf;
      windSrc.loop = true;
      const windBand = ctx.createBiquadFilter();
      windBand.type = "bandpass";
      windBand.frequency.value = 460;
      windBand.Q.value = 0.9;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0.0001;
      windSrc.connect(windBand);
      windBand.connect(this.windGain);
      this.windGain.connect(this.fieldFilter);
      windSrc.start();

      const rustleSrc = ctx.createBufferSource();
      rustleSrc.buffer = this.noiseBuf;
      rustleSrc.loop = true;
      const rustleFilter = ctx.createBiquadFilter();
      rustleFilter.type = "bandpass";
      rustleFilter.frequency.value = 1850;
      rustleFilter.Q.value = 1.6;
      this.rustleGain = ctx.createGain();
      this.rustleGain.gain.value = 0.0001;
      this.rustlePan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      rustleSrc.connect(rustleFilter);
      rustleFilter.connect(this.rustleGain);
      if (this.rustlePan) {
        this.rustleGain.connect(this.rustlePan);
        this.rustlePan.connect(this.fieldFilter);
      } else {
        this.rustleGain.connect(this.fieldFilter);
      }
      rustleSrc.start();

      this.padGain = ctx.createGain();
      this.padGain.gain.value = 0.0001;
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = "lowpass";
      padFilter.frequency.value = 720;
      this.padGain.connect(padFilter);
      padFilter.connect(this.fieldFilter);

      [146.83, 220.0, 277.18, 329.63, 369.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = i === 0 ? 0.24 : 0.12;
        osc.connect(g);
        g.connect(this.padGain);
        osc.start();
      });
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.06);
      }
      return this.muted;
    }

    playFracture() {
      if (!this.started || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.7);

      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 1400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      n.connect(f);
      f.connect(ng);
      ng.connect(this.master);
      n.start(now);
      n.stop(now + 0.35);
    }

    playHeartbeat(intensity = 1) {
      if (!this.started || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const hit = (offset, freq, vol) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + offset);
        osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.14);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.linearRampToValueAtTime(vol * intensity, now + offset + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.2);
      };
      hit(0, 68, 0.24);
      hit(0.16, 56, 0.16);
    }

    playBurnCrack() {
      if (!this.started || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 2600;
      f.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      n.connect(f);
      f.connect(g);
      g.connect(this.master);
      n.start(now);
      n.stop(now + 0.08);
    }

    playExhale() {
      if (!this.started || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(900, now);
      f.frequency.exponentialRampToValueAtTime(240, now + 0.9);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      n.connect(f);
      f.connect(g);
      g.connect(this.master);
      n.start(now);
      n.stop(now + 1.0);
    }

    playWindGust() {
      if (!this.started || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;

      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.setValueAtTime(280, now);
      f.frequency.linearRampToValueAtTime(640, now + 1.4);
      f.frequency.linearRampToValueAtTime(300, now + 3.2);
      f.Q.value = 1.2;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.13, now + 1.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + 3.4);

      src.connect(f);
      f.connect(g);
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(-0.85, now);
        pan.pan.linearRampToValueAtTime(0.85, now + 3.0);
        g.connect(pan);
        pan.connect(this.fieldFilter);
      } else {
        g.connect(this.fieldFilter);
      }
      src.start(now);
      src.stop(now + 3.5);
    }

    update({ act2Mix, overload, rustleLevel, rustlePan, stillness }) {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      const act1Mix = Math.max(0, 1 - act2Mix);

      this.droneGain.gain.setTargetAtTime(act1Mix * (0.14 + overload * 0.14), now, 0.12);
      this.tinnitusGain.gain.setTargetAtTime(act1Mix * (0.006 + overload * 0.045), now, 0.08);
      this.tinnitusOsc.frequency.setTargetAtTime(2800 + overload * 1100, now, 0.1);

      const calm = 1 - stillness * 0.65;
      this.windGain.gain.setTargetAtTime(act2Mix * 0.085 * calm, now, 0.25);
      this.padGain.gain.setTargetAtTime(act2Mix * (0.085 + stillness * 0.04), now, 0.35);
      this.fieldFilter.frequency.setTargetAtTime(2600 - stillness * 1950, now, 0.2);

      this.rustleGain.gain.setTargetAtTime(act2Mix * Math.min(0.18, rustleLevel), now, 0.05);
      if (this.rustlePan) {
        this.rustlePan.pan.setTargetAtTime(Math.max(-1, Math.min(1, rustlePan)), now, 0.05);
      }
    }
  }

  window.App.Config = { DEFAULT_PROFILE, PALETTES, SILHOUETTES, loadProfile, saveProfile, resetProfile };
  window.App.Utils = Utils;
  window.App.Audio = new SoundEngine();
})();
