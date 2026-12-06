(function () {
  'use strict';

  /* =====================================================================
     1. МАТЕМАТИКА, ДЕТЕРМИНИРОВАННЫЙ ШУМ И ОБЩИЕ УТИЛИТЫ
     ===================================================================== */
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = t => {
    const c = clamp(t, 0, 1);
    return 1 - (1 - c) * (1 - c) * (1 - c);
  };
  const easeInOutSine = t => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) * 0.5;
  const easeInOutCubic = t => {
    const c = clamp(t, 0, 1);
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) * 0.5;
  };

  // Детерминированный быстрый хэш [0..1) — без Math.random() в плотных циклах
  function hash01(n) {
    let x = (n | 0) ^ 0x27d4eb2d;
    x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  const reducedMotionQuery = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefersReducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
  if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
    reducedMotionQuery.addEventListener('change', e => { prefersReducedMotion = Boolean(e.matches); });
  }

  const isLowEndDevice = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

  function copyToClipboard(text) {
    let ok = false;
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (_) {
      ok = false;
    }
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast-note');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
  }

  /* =====================================================================
     2. ВИЗИТКА, СБОРКА ТЕКСТА ИЗ ПЫЛЬЦЫ, ПРЕВЬЮ ДЕВАЙСОВ И СИЛУЭТЫ
     ===================================================================== */
  let hoveredSilhouette = null;
  let selectedSilhouette = null;

  function getActiveHorizonSilhouette() {
    return hoveredSilhouette || selectedSilhouette || 'tree';
  }

  const POLLEN_GLYPHS = '.:*+/·';
  let folioTextTargets = [];
  let pollenScrambleDone = false;

  function collectFolioTextTargets() {
    folioTextTargets = [];
    const nodes = [
      { el: document.getElementById('view-name'),     start: 0.00, span: 0.34 },
      { el: document.getElementById('view-subtitle'), start: 0.08, span: 0.36 },
      { el: document.getElementById('view-bio'),      start: 0.16, span: 0.44 }
    ];
    document.querySelectorAll('#view-projects .proj-year, #view-projects .proj-title, #view-projects .proj-tag').forEach((el, i) => {
      nodes.push({ el, start: 0.26 + Math.min(0.32, i * 0.03), span: 0.34 });
    });
    document.querySelectorAll('.folio-contacts .c-label, #view-email').forEach((el, i) => {
      nodes.push({ el, start: 0.46 + i * 0.05, span: 0.32 });
    });

    nodes.forEach((n, idx) => {
      if (!n.el) return;
      const full = n.el.dataset.fullText !== undefined ? n.el.dataset.fullText : n.el.textContent;
      n.el.dataset.fullText = full;
      folioTextTargets.push({ el: n.el, full, start: n.start, span: n.span, seed: idx * 31 + 7 });
    });
  }

  function updatePollenTextAssembly(progress, frameTick) {
    if (prefersReducedMotion) {
      if (!pollenScrambleDone && progress > 0.05) {
        for (let i = 0; i < folioTextTargets.length; i++) {
          const t = folioTextTargets[i];
          if (t.el.dataset.copied === '1') continue;
          t.el.textContent = t.full;
        }
        pollenScrambleDone = true;
      }
      return;
    }

    if (progress <= 0.001) {
      if (!pollenScrambleDone) {
        for (let i = 0; i < folioTextTargets.length; i++) {
          const t = folioTextTargets[i];
          if (t.el.dataset.copied === '1') continue;
          t.el.textContent = t.full.replace(/[^\s\n]/g, '·');
        }
      }
      return;
    }
    if (progress >= 0.999) {
      if (!pollenScrambleDone) {
        for (let i = 0; i < folioTextTargets.length; i++) {
          const t = folioTextTargets[i];
          if (t.el.dataset.copied === '1') continue;
          t.el.textContent = t.full;
        }
        pollenScrambleDone = true;
      }
      return;
    }

    pollenScrambleDone = false;
    const stepTick = (frameTick / 3) | 0;
    for (let i = 0; i < folioTextTargets.length; i++) {
      const t = folioTextTargets[i];
      if (t.el.dataset.copied === '1') continue;
      const local = clamp((progress - t.start) / t.span, 0, 1);
      const full = t.full;
      const len = full.length;

      if (local >= 0.995) {
        if (t.el.textContent !== full) t.el.textContent = full;
        continue;
      }

      let out = '';
      const revealIdx = local * len;
      for (let c = 0; c < len; c++) {
        const ch = full[c];
        if (ch === ' ' || ch === '\n') {
          out += ch;
        } else if (c < revealIdx - 2.2) {
          out += ch;
        } else if (c < revealIdx + 3.8) {
          const h = (c * 17 + t.seed + stepTick * 13) % POLLEN_GLYPHS.length;
          out += POLLEN_GLYPHS[h];
        } else {
          out += (local > 0.05 && ((c + t.seed) % 5 === 0)) ? '·' : ' ';
        }
      }
      t.el.textContent = out;
    }
  }

  function setupFolioInteractions() {
    const previewBox = document.getElementById('device-preview');
    const previewImg = document.getElementById('device-preview-img');
    const previewName = document.getElementById('device-preview-name');
    const previewSub = document.getElementById('device-preview-sub');

    const rows = document.querySelectorAll('#view-projects .proj-row');
    rows.forEach(row => {
      const sil = row.dataset.silhouette || 'tree';
      const isDevice = row.classList.contains('is-device');

      row.addEventListener('pointerenter', () => {
        hoveredSilhouette = sil;
        if (isDevice && previewBox && previewImg) {
          previewImg.src = row.dataset.deviceImg || '';
          previewImg.alt = row.dataset.deviceName || '';
          previewName.textContent = row.dataset.deviceName || '';
          previewSub.textContent = row.dataset.deviceSub || '';
          previewBox.classList.add('is-visible');
          previewBox.setAttribute('aria-hidden', 'false');
        }
      });

      row.addEventListener('pointerleave', () => {
        if (hoveredSilhouette === sil) hoveredSilhouette = null;
        if (isDevice && previewBox) {
          previewBox.classList.remove('is-visible');
          previewBox.setAttribute('aria-hidden', 'true');
        }
      });

      const btn = row.querySelector('.proj-trigger');
      if (btn) {
        btn.addEventListener('click', () => {
          const willOpen = !row.classList.contains('is-open');
          rows.forEach(r => {
            r.classList.remove('is-open');
            const trg = r.querySelector('.proj-trigger');
            if (trg) trg.setAttribute('aria-expanded', 'false');
          });
          if (willOpen) {
            row.classList.add('is-open');
            btn.setAttribute('aria-expanded', 'true');
            selectedSilhouette = sil;
          } else {
            selectedSilhouette = null;
          }
        });
      }
    });

    document.querySelectorAll('.contact-item[data-silhouette]').forEach(item => {
      const sil = item.dataset.silhouette;
      item.addEventListener('pointerenter', () => { hoveredSilhouette = sil; });
      item.addEventListener('pointerleave', () => { if (hoveredSilhouette === sil) hoveredSilhouette = null; });
    });

    let emailTimer = null;
    const emailBtn = document.getElementById('btn-copy-email');
    if (emailBtn) {
      emailBtn.addEventListener('click', () => {
        const em = emailBtn.dataset.email || 'temaneki000@gmail.com';
        copyToClipboard(em);
        const span = document.getElementById('view-email');
        span.dataset.copied = '1';
        span.textContent = 'скопировано';
        span.style.color = '#efe0b9';
        clearTimeout(emailTimer);
        emailTimer = setTimeout(() => {
          span.dataset.copied = '0';
          span.textContent = em;
          span.style.color = '';
        }, 1600);
      });
    }

    // Мягкий 3D-наклон карточки превью девайса за курсором
    const folioCard = document.getElementById('folio-card');
    if (folioCard && previewBox) {
      folioCard.addEventListener('pointermove', e => {
        if (!previewBox.classList.contains('is-visible')) return;
        const rect = folioCard.getBoundingClientRect();
        const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5, -0.5, 0.5);
        const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5, -0.5, 0.5);
        previewBox.style.transform = `perspective(700px) rotateY(${(nx * 14).toFixed(1)}deg) rotateX(${(-ny * 12).toFixed(1)}deg)`;
      }, { passive: true });
      folioCard.addEventListener('pointerleave', () => {
        previewBox.style.transform = '';
      });
    }

    // Живые часы в шапке визитки
    const clockEl = document.getElementById('live-clock');
    function updateClock() {
      if (!clockEl) return;
      const now = new Date();
      clockEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }
    updateClock();
    setInterval(updateClock, 15000);

    // Двойной клик по нику -> золотая падающая звезда в небе
    const nameEl = document.getElementById('view-name');
    if (nameEl) {
      nameEl.addEventListener('dblclick', () => {
        engine.spawnMeteor();
        showToast('★ загадано');
      });
    }

    collectFolioTextTargets();
  }

  /* =====================================================================
     3. ПРОЦЕДУРНЫЙ WEB AUDIO API (ПРОСТРАНСТВЕННОЕ РАСКРЫТИЕ, ВОЗДУХ
        ЛЕПЕСТКА, АКУСТИЧЕСКИЙ ВАКУУМ И МЯГКИЙ СВЕЛЛ ПЕРЕХОДА)
     ===================================================================== */
  const audioEngine = (function () {
    let ctx = null, master = null, act1Bus = null, act1MasterLP = null, act2Bus = null, act2MasterLP = null;
    let windFilter = null, windGain = null, padGain = null;
    let rustleGain = null, rustleFilter = null, rustlePanner = null;
    let gustGain = null, gustFilter = null, gustPanner = null;
    let heroAirGain = null, heroAirFilter = null, heroAirPanner = null;
    let glitchNoiseGain = null;
    let pinkBuf = null, whiteBuf = null;
    let enabled = false;

    function createNoiseBuffer(audioCtx, durationSec, pink) {
      const len = Math.floor(audioCtx.sampleRate * durationSec);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const out = buf.getChannelData(0);
      if (!pink) {
        for (let i = 0; i < len; i++) out[i] = (Math.random() * 2 - 1) * 0.35;
        return buf;
      }
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.062;
        b6 = w * 0.115926;
      }
      return buf;
    }

    function createPanner(audioCtx) {
      if (typeof audioCtx.createStereoPanner === 'function') return audioCtx.createStereoPanner();
      const g = audioCtx.createGain();
      g.pan = { value: 0, setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} };
      return g;
    }

    function setup() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      pinkBuf = createNoiseBuffer(ctx, 6.0, true);
      whiteBuf = createNoiseBuffer(ctx, 4.0, false);

      // --- АКТ I (с общим Low-Pass фильтром для плавного затухания высоких частот перед распадом) ---
      act1MasterLP = ctx.createBiquadFilter();
      act1MasterLP.type = 'lowpass';
      act1MasterLP.frequency.value = 4200;
      act1MasterLP.Q.value = 0.65;
      act1MasterLP.connect(master);

      act1Bus = ctx.createGain();
      act1Bus.gain.value = 1.0;
      act1Bus.connect(act1MasterLP);

      const droneLP = ctx.createBiquadFilter();
      droneLP.type = 'lowpass';
      droneLP.frequency.value = 115;
      droneLP.Q.value = 1.4;
      droneLP.connect(act1Bus);

      [44.5, 45.8, 67.0, 90.2].forEach((freq, i) => {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = i < 2 ? 'sine' : 'triangle';
        osc.frequency.value = freq;
        g.gain.value = i < 2 ? 0.145 : 0.028;
        osc.connect(g); g.connect(droneLP);
        osc.start();
      });

      const staticSrc = ctx.createBufferSource();
      staticSrc.buffer = pinkBuf; staticSrc.loop = true;
      const staticBP = ctx.createBiquadFilter();
      staticBP.type = 'bandpass'; staticBP.frequency.value = 2400; staticBP.Q.value = 1.9;
      const staticG = ctx.createGain(); staticG.gain.value = 0.030;
      staticSrc.connect(staticBP); staticBP.connect(staticG); staticG.connect(act1Bus);
      staticSrc.start();

      // Почти неслышное движение воздуха при приближении отделяющегося лепестка к камере
      const heroAirSrc = ctx.createBufferSource();
      heroAirSrc.buffer = pinkBuf; heroAirSrc.loop = true;
      heroAirFilter = ctx.createBiquadFilter();
      heroAirFilter.type = 'bandpass'; heroAirFilter.frequency.value = 620; heroAirFilter.Q.value = 1.1;
      heroAirGain = ctx.createGain(); heroAirGain.gain.value = 0.0001;
      heroAirPanner = createPanner(ctx);
      heroAirSrc.connect(heroAirFilter); heroAirFilter.connect(heroAirGain);
      heroAirGain.connect(heroAirPanner); heroAirPanner.connect(act1Bus);
      heroAirSrc.start();

      // --- АКТ II ---
      act2MasterLP = ctx.createBiquadFilter();
      act2MasterLP.type = 'lowpass'; act2MasterLP.frequency.value = 2800; act2MasterLP.Q.value = 0.7;
      act2MasterLP.connect(master);

      act2Bus = ctx.createGain();
      act2Bus.gain.value = 0.0;
      act2Bus.connect(act2MasterLP);

      const windSrc = ctx.createBufferSource();
      windSrc.buffer = pinkBuf; windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 390; windFilter.Q.value = 0.72;
      windGain = ctx.createGain(); windGain.gain.value = 0.14;
      windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(act2Bus);
      windSrc.start();

      const padLP = ctx.createBiquadFilter();
      padLP.type = 'lowpass'; padLP.frequency.value = 510;
      padGain = ctx.createGain(); padGain.gain.value = 0.85;
      padLP.connect(padGain); padGain.connect(act2Bus);

      [146.83, 220.0, 277.18, 329.63, 369.99].forEach((freq, i) => {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = freq;
        g.gain.value = i < 2 ? 0.04 : 0.017;
        osc.connect(g); g.connect(padLP);
        osc.start();
      });

      const rustleSrc = ctx.createBufferSource();
      rustleSrc.buffer = whiteBuf; rustleSrc.loop = true;
      const rustleHP = ctx.createBiquadFilter(); rustleHP.type = 'highpass'; rustleHP.frequency.value = 1750;
      rustleFilter = ctx.createBiquadFilter(); rustleFilter.type = 'bandpass'; rustleFilter.frequency.value = 3100; rustleFilter.Q.value = 1.25;
      rustleGain = ctx.createGain(); rustleGain.gain.value = 0.0;
      rustlePanner = createPanner(ctx);
      rustleSrc.connect(rustleHP); rustleHP.connect(rustleFilter); rustleFilter.connect(rustleGain);
      rustleGain.connect(rustlePanner); rustlePanner.connect(act2Bus);
      rustleSrc.start();

      const gustSrc = ctx.createBufferSource();
      gustSrc.buffer = pinkBuf; gustSrc.loop = true;
      gustFilter = ctx.createBiquadFilter(); gustFilter.type = 'bandpass'; gustFilter.frequency.value = 310; gustFilter.Q.value = 1.15;
      gustGain = ctx.createGain(); gustGain.gain.value = 0.0;
      gustPanner = createPanner(ctx);
      gustSrc.connect(gustFilter); gustFilter.connect(gustGain); gustGain.connect(gustPanner); gustPanner.connect(act2Bus);
      gustSrc.start();

      const glSrc = ctx.createBufferSource();
      glSrc.buffer = whiteBuf; glSrc.loop = true;
      const glBP = ctx.createBiquadFilter(); glBP.type = 'bandpass'; glBP.frequency.value = 1900; glBP.Q.value = 2.4;
      glitchNoiseGain = ctx.createGain(); glitchNoiseGain.gain.value = 0.0;
      glSrc.connect(glBP); glBP.connect(glitchNoiseGain); glitchNoiseGain.connect(master);
      glSrc.start();

      return true;
    }

    function setEnabled(nextState) {
      try {
        if (nextState && !ctx && !setup()) return false;
        if (!ctx) return false;
        if (ctx.state === 'suspended') ctx.resume();
        enabled = Boolean(nextState);
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(enabled ? 0.64 : 0.0, now, 0.34);
        return enabled;
      } catch (_) {
        return false;
      }
    }

    function playHeartbeat(isSecond, intensity) {
      if (!ctx || !enabled || intensity <= 0.025) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isSecond ? 51 : 62, now);
        osc.frequency.exponentialRampToValueAtTime(isSecond ? 23 : 26, now + 0.15);
        const peak = (isSecond ? 0.22 : 0.34) * intensity;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(peak, now + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
        osc.connect(g); g.connect(act1Bus);
        osc.start(now); osc.stop(now + 0.25);
      } catch (_) {}
    }

    // Тихий пространственный вдох при раскрытии слоёв лепестков
    function triggerPetalUnfurl(layerIdx) {
      if (!ctx || !enabled || !pinkBuf) return;
      try {
        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = pinkBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(480 + layerIdx * 190, now);
        bp.frequency.exponentialRampToValueAtTime(840 + layerIdx * 220, now + 0.85);
        bp.Q.value = 1.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.042, now + 0.28);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
        const pan = createPanner(ctx);
        if (pan.pan) pan.pan.setValueAtTime((layerIdx % 2 === 0 ? -0.35 : 0.35), now);
        src.connect(bp); bp.connect(g); g.connect(pan); pan.connect(act1Bus);
        src.start(now); src.stop(now + 1.15);
      } catch (_) {}
    }

    // Небольшой мягкий низкочастотный импульс в момент отделения лепестка
    function triggerPetalDetach() {
      if (!ctx || !enabled) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(78, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.36);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
        osc.connect(g); g.connect(act1Bus);
        osc.start(now); osc.stop(now + 0.46);
      } catch (_) {}
    }

    // Мягкий низкий пространственный звук в момент начала перехода/распада
    function triggerTransitionSwell() {
      if (!ctx || !enabled) return;
      try {
        const now = ctx.currentTime;
        const freqs = [73.42, 110.0, 146.83]; // тёплый глубокий D2-A2-D3
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          const lp = ctx.createBiquadFilter();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now);
          osc.frequency.linearRampToValueAtTime(f * 1.008, now + 3.2);
          lp.type = 'lowpass';
          lp.frequency.value = 340;
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.13 : 0.055, now + 0.95);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 3.6);
          osc.connect(lp); lp.connect(g); g.connect(master);
          osc.start(now); osc.stop(now + 3.7);
        });
      } catch (_) {}
    }

    function triggerWindGust(holdAmt) {
      if (!ctx || !enabled || !gustGain || !gustPanner || !gustFilter) return;
      try {
        const now = ctx.currentTime;
        const peak = 0.28 * (1 - holdAmt * 0.7);
        gustGain.gain.cancelScheduledValues(now);
        gustGain.gain.setValueAtTime(gustGain.gain.value, now);
        gustGain.gain.linearRampToValueAtTime(peak, now + 0.85);
        gustGain.gain.linearRampToValueAtTime(peak * 0.85, now + 2.4);
        gustGain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4);

        gustFilter.frequency.cancelScheduledValues(now);
        gustFilter.frequency.setValueAtTime(240, now);
        gustFilter.frequency.linearRampToValueAtTime(640, now + 1.4);
        gustFilter.frequency.exponentialRampToValueAtTime(250, now + 4.3);

        if (gustPanner.pan) {
          gustPanner.pan.cancelScheduledValues(now);
          gustPanner.pan.setValueAtTime(-0.88, now);
          gustPanner.pan.linearRampToValueAtTime(0.88, now + 4.2);
        }
      } catch (_) {}
    }

    function triggerGlitchBurst(strength) {
      if (!ctx || !enabled || !glitchNoiseGain) return;
      try {
        const now = ctx.currentTime;
        glitchNoiseGain.gain.cancelScheduledValues(now);
        glitchNoiseGain.gain.setValueAtTime(0.0001, now);
        glitchNoiseGain.gain.linearRampToValueAtTime(0.08 * clamp(strength, 0.2, 1), now + 0.015);
        glitchNoiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      } catch (_) {}
    }

    function pauseForHidden(hidden) {
      if (!ctx || !enabled || !master) return;
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(hidden ? 0.0 : 0.64, now, 0.08);
    }

    return {
      enableOnRitual() { return setEnabled(true); },
      toggle() { return setEnabled(!enabled); },
      pauseForHidden,
      update(morph, windStrength, gTime, holdAmt, rustleLevel, rustlePan, hushAmt, preHushRollOff, heroAirProx, heroAirPan) {
        if (!ctx || !enabled) return;
        const now = ctx.currentTime;
        // Ощущение короткого акустического вакуума во время замирания
        const vacuumGain = 1.0 - hushAmt * 0.96;
        const fearAmt = (1.0 - smoothstep(0.05, 0.72, morph)) * vacuumGain;
        const calmAmt = smoothstep(0.18, 0.92, morph);
        const breath = 1.0 - 0.25 * Math.exp(-Math.pow((morph - 0.45) / 0.12, 2));

        act1Bus.gain.setTargetAtTime(fearAmt * breath, now, 0.055);
        act2Bus.gain.setTargetAtTime(calmAmt * breath, now, 0.14);

        // Плавное исчезновение высокочастотных компонентов перед распадом
        if (act1MasterLP) {
          const lpCut = lerp(4200, 170, clamp(preHushRollOff + hushAmt * 0.65, 0, 1));
          act1MasterLP.frequency.setTargetAtTime(lpCut, now, 0.08);
        }

        // Воздух от приближающегося лепестка
        if (heroAirGain && heroAirFilter && heroAirPanner) {
          const airLevel = clamp(heroAirProx, 0, 1) * 0.095 * (1 - hushAmt);
          heroAirGain.gain.setTargetAtTime(Math.max(0.0001, airLevel), now, 0.06);
          heroAirFilter.frequency.setTargetAtTime(360 + heroAirProx * 520, now, 0.08);
          if (heroAirPanner.pan) heroAirPanner.pan.setTargetAtTime(clamp(heroAirPan, -0.85, 0.85), now, 0.06);
        }

        if (act2MasterLP) act2MasterLP.frequency.setTargetAtTime(lerp(3400, 380, holdAmt), now, 0.14);
        if (windFilter && windGain) {
          const wNorm = clamp((windStrength + 0.6) / 1.9, 0, 1);
          windFilter.frequency.setTargetAtTime(lerp(280 + wNorm * 340, 190, holdAmt), now, 0.18);
          windGain.gain.setTargetAtTime(lerp(0.10 + wNorm * 0.12, 0.035, holdAmt), now, 0.18);
        }
        if (padGain) padGain.gain.setTargetAtTime(lerp(0.75 + 0.22 * Math.sin(gTime * 0.22), 1.18, holdAmt), now, 0.22);
        if (rustleGain && rustlePanner && rustleFilter) {
          const targetR = clamp(rustleLevel, 0, 1) * 0.24 * calmAmt * (1 - holdAmt * 0.7);
          rustleGain.gain.setTargetAtTime(targetR, now, 0.055);
          rustleFilter.frequency.setTargetAtTime(2600 + clamp(rustleLevel, 0, 1) * 1400, now, 0.08);
          if (rustlePanner.pan) rustlePanner.pan.setTargetAtTime(clamp(rustlePan, -0.92, 0.92), now, 0.045);
        }
      },
      triggerHeartbeat: playHeartbeat,
      triggerPetalUnfurl,
      triggerEyeOpen() {
        if (!ctx || !enabled || !pinkBuf) return;
        try {
          const now = ctx.currentTime;
          const src = ctx.createBufferSource();
          src.buffer = pinkBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(220, now);
          bp.frequency.exponentialRampToValueAtTime(520, now + 1.4);
          bp.frequency.exponentialRampToValueAtTime(140, now + 3.2);
          bp.Q.value = 1.2;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, now);
          g.gain.linearRampToValueAtTime(0.085, now + 0.6);
          g.gain.linearRampToValueAtTime(0.11, now + 2.2);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 3.45);
          src.connect(bp); bp.connect(g); g.connect(master);
          src.start(now); src.stop(now + 3.55);
        } catch (_) {}
      },
      triggerPetalDetach,
      triggerTransitionSwell,
      triggerWindGust,
      triggerGlitchBurst
    };
  })();

  /* =====================================================================
     4. ЕДИНЫЙ КИНЕМАТОГРАФИЧНЫЙ ASCII-ДВИЖОК (ОДИН <canvas>, 60 FPS)
     ===================================================================== */
  const engine = (function () {
    const canvas = document.getElementById('scene-canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const entryVeil = document.getElementById('entry-veil');
    const folioLayer = document.getElementById('folio-layer');
    const cornerControls = document.getElementById('corner-controls');

    const RAMP = ' .,:;-=+*#%@';
    const RAMP_LEN = RAMP.length;

    const LUT_N = 64;
    const LUT_PETAL = new Uint8Array(LUT_N * 3);
    const LUT_RIM   = new Uint8Array(LUT_N * 3);
    const LUT_PEARL = new Uint8Array(LUT_N * 3); // тонкие жемчужно-серебристые отражения
    const LUT_CORE  = new Uint8Array(LUT_N * 3);
    const LUT_CALYX = new Uint8Array(LUT_N * 3);

    (function buildFlowerPalettes() {
      for (let i = 0; i < LUT_N; i++) {
        const t = i / (LUT_N - 1);
        const o = i * 3;
        let pr, pg, pb;
        if (t < 0.42) {
          const k = t / 0.42;
          pr = lerp(34, 94, k); pg = lerp(6, 20, k); pb = lerp(11, 31, k);
        } else if (t < 0.76) {
          const k = (t - 0.42) / 0.34;
          pr = lerp(94, 166, k); pg = lerp(20, 100, k); pb = lerp(31, 108, k);
        } else {
          const k = (t - 0.76) / 0.24;
          pr = lerp(166, 224, k); pg = lerp(100, 216, k); pb = lerp(108, 212, k);
        }
        LUT_PETAL[o] = pr | 0; LUT_PETAL[o + 1] = pg | 0; LUT_PETAL[o + 2] = pb | 0;

        LUT_RIM[o] = clamp(lerp(pr, 232, 0.60), 0, 255) | 0;
        LUT_RIM[o + 1] = clamp(lerp(pg, 226, 0.62), 0, 255) | 0;
        LUT_RIM[o + 2] = clamp(lerp(pb, 224, 0.64), 0, 255) | 0;

        LUT_PEARL[o] = clamp(lerp(pr, 240, 0.74), 0, 255) | 0;
        LUT_PEARL[o + 1] = clamp(lerp(pg, 236, 0.76), 0, 255) | 0;
        LUT_PEARL[o + 2] = clamp(lerp(pb, 238, 0.78), 0, 255) | 0;

        let cr, cg, cb;
        if (t < 0.62) {
          const k = t / 0.62;
          cr = lerp(62, 198, k); cg = lerp(40, 148, k); cb = lerp(12, 64, k);
        } else {
          const k = (t - 0.62) / 0.38;
          cr = lerp(198, 240, k); cg = lerp(148, 210, k); cb = lerp(64, 138, k);
        }
        LUT_CORE[o] = cr | 0; LUT_CORE[o + 1] = cg | 0; LUT_CORE[o + 2] = cb | 0;
        LUT_CALYX[o] = lerp(24, 84, t) | 0;
        LUT_CALYX[o + 1] = lerp(22, 76, t) | 0;
        LUT_CALYX[o + 2] = lerp(24, 70, t) | 0;
      }
    })();

    // Основной, заполняющий и тонкий контровой свет
    const L1L = Math.hypot(0.50, 0.62, 0.88);
    const L1X = 0.50 / L1L, L1Y = 0.62 / L1L, L1Z = 0.88 / L1L;
    const L2L = Math.hypot(-0.56, -0.44, 0.34);
    const L2X = -0.56 / L2L, L2Y = -0.44 / L2L, L2Z = 0.34 / L2L;
    const L3L = Math.hypot(-0.22, 0.74, -0.64);
    const L3X = -0.22 / L3L, L3Y = 0.74 / L3L, L3Z = -0.64 / L3L; // контровой свет

    // 4 концентрических слоя объёмных параметрических 3D-лепестков (26 лепестков)
    const PETAL_LAYERS = [
      {
        count: 7, azOffset: 0.14, nu: 34, nv: 22,
        width: 0.55, cupDepth: 0.25, ruffle: 0.042,
        bStart: 0.04, bEnd: 0.78, aoBias: 1.0,
        bud:  [[0.05, -0.40], [0.54, -0.26], [0.50,  0.25], [0.06,  0.53]],
        open: [[0.10, -0.34], [0.66, -0.36], [1.28, -0.02], [1.42,  0.22]]
      },
      {
        count: 7, azOffset: 0.14 + Math.PI / 7, nu: 30, nv: 20,
        width: 0.47, cupDepth: 0.22, ruffle: 0.032,
        bStart: 0.14, bEnd: 0.86, aoBias: 0.95,
        bud:  [[0.04, -0.35], [0.46, -0.20], [0.43,  0.26], [0.05,  0.48]],
        open: [[0.09, -0.30], [0.56, -0.24], [1.06,  0.14], [1.15,  0.42]]
      },
      {
        count: 6, azOffset: 0.42, nu: 26, nv: 18,
        width: 0.40, cupDepth: 0.20, ruffle: 0.025,
        bStart: 0.26, bEnd: 0.94, aoBias: 0.90,
        bud:  [[0.04, -0.30], [0.37, -0.14], [0.35,  0.26], [0.04,  0.43]],
        open: [[0.08, -0.25], [0.44, -0.12], [0.80,  0.26], [0.84,  0.56]]
      },
      {
        count: 6, azOffset: 0.42 + Math.PI / 6, nu: 22, nv: 16,
        width: 0.31, cupDepth: 0.17, ruffle: 0.018,
        bStart: 0.38, bEnd: 1.00, aoBias: 0.85,
        bud:  [[0.03, -0.24], [0.28, -0.08], [0.27,  0.24], [0.03,  0.37]],
        open: [[0.07, -0.20], [0.33, -0.04], [0.56,  0.32], [0.48,  0.62]]
      }
    ];

    // Предвычисленные независимые параметры физики каждого лепестка (без механической синхронности)
    const PETAL_PHYS = PETAL_LAYERS.map((layer, li) => {
      const arr = [];
      for (let pi = 0; pi < layer.count; pi++) {
        const h1 = hash01(li * 101 + pi * 17 + 3);
        const h2 = hash01(li * 101 + pi * 31 + 19);
        const h3 = hash01(li * 101 + pi * 53 + 41);
        arr.push({
          phase: h1 * Math.PI * 2,
          freq: 0.78 + h2 * 0.62,
          releaseShift: (h3 - 0.5) * 0.13, // индивидуальная задержка освобождения от напряжения
          tensionPower: 1.25 + h1 * 0.45,  // плавное накопление и отпускание напряжения
          flutterAmp: 0.018 + h2 * 0.020,
          deformAmp: 0.014 + h3 * 0.014
        });
      }
      return arr;
    });

    // Живая 3D-сердцевина Фибоначчи (предвычислены фазы и спиральные индексы парастихий)
    const CORE_COUNT = 820;
    const corePts = new Float32Array(CORE_COUNT * 8);
    (function buildCore() {
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < CORE_COUNT; i++) {
        const y = 1 - (i / (CORE_COUNT - 1)) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const th = golden * i;
        const ux = Math.cos(th) * rad, uy = y, uz = Math.sin(th) * rad;
        const bump = 1.0 + 0.12 * Math.sin(th * 6.0) * Math.cos(y * 8.0);
        const r = 0.25 * bump;
        const nx = ux + 0.16 * Math.cos(th * 6.0) * rad;
        const ny = uy - 0.16 * Math.sin(y * 8.0);
        const nz = uz + 0.16 * Math.sin(th * 6.0) * rad;
        const nl = Math.hypot(nx, ny, nz) || 1;
        // Геометрия золотого угла Фибоначчи (парастихии 13 и 21)
        const isSpiralRidge = (i % 13 === 0 || i % 21 === 0) ? 1.0 : 0.0;
        const o = i * 8;
        corePts[o] = ux * r; corePts[o + 1] = uy * r; corePts[o + 2] = uz * r + 0.04;
        corePts[o + 3] = nx / nl; corePts[o + 4] = ny / nl; corePts[o + 5] = nz / nl;
        corePts[o + 6] = th;
        corePts[o + 7] = isSpiralRidge;
      }
    })();

    // Пылинки, притягивающиеся к сердцевине и медленно вращающиеся вокруг неё в 3D
    const CORE_ORBIT_N = 14;
    const coreOrbiters = [];
    for (let i = 0; i < CORE_ORBIT_N; i++) {
      coreOrbiters.push({
        baseR: 0.34 + hash01(i * 19 + 7) * 0.26,
        incl: (hash01(i * 23 + 11) - 0.5) * 1.4,
        az0: hash01(i * 29 + 5) * Math.PI * 2,
        speed: (0.42 + hash01(i * 37 + 13) * 0.48) * (i % 2 === 0 ? 1 : -1),
        zOff: (hash01(i * 41 + 3) - 0.5) * 0.22,
        ch: i % 3 === 0 ? '*' : (i % 2 === 0 ? '·' : '.')
      });
    }

    const CALYX_COUNT = 240;
    const calyxPts = new Float32Array(CALYX_COUNT * 6);
    (function buildCalyx() {
      for (let i = 0; i < CALYX_COUNT; i++) {
        const u = (i % 12) / 11;
        const v = Math.floor(i / 12) / 20;
        const ang = v * Math.PI * 2;
        const r = lerp(0.06, 0.34, Math.pow(u, 0.85)) * (1 + 0.14 * Math.cos(ang * 5));
        const z = lerp(-0.62, -0.34, u);
        const o = i * 6;
        calyxPts[o] = Math.cos(ang) * r; calyxPts[o + 1] = Math.sin(ang) * r; calyxPts[o + 2] = z;
        calyxPts[o + 3] = Math.cos(ang) * 0.72; calyxPts[o + 4] = Math.sin(ang) * 0.72; calyxPts[o + 5] = -0.69;
      }
    })();

    const MAX_NU = 36, MAX_NV = 24;
    const sX = new Float32Array(MAX_NU * MAX_NV);
    const sY = new Float32Array(MAX_NU * MAX_NV);
    const sZ = new Float32Array(MAX_NU * MAX_NV);

    // Предвыделенные буферы для отделяющегося 3D-лепестка перед камерой (20 × 14)
    const HP_NU = 20, HP_NV = 14;
    const hpX = new Float32Array(HP_NU * HP_NV);
    const hpY = new Float32Array(HP_NU * HP_NV);
    const hpZ = new Float32Array(HP_NU * HP_NV);
    const HERO_LAYER_IDX = 0;
    const HERO_PETAL_IDX = 2;
    const T_HERO_DETACH = 4.35;
    const T_HERO_END    = 6.45;
    let heroDetachedFired = false;
    let heroPollenSpawned = 0;

    let W = 1280, H = 760, dpr = 1;
    let fCols = 96, fRows = 58, fCellW = 7, fCellH = 11, fFontSize = 11;
    let fOffsetX = 0, fOffsetY = 0, fHalfW = 320, fHalfH = 300, fFocal = 440;
    let zBuf = new Float32Array(1), lumBuf = new Float32Array(1), matBuf = new Uint8Array(1);

    // Динамическая кинематографическая камера (приближение + угол раскрытия + остановка перед распадом)
    let camDist = 3.65;
    let m00, m01, m02, m10, m11, m12, m20, m21, m22;
    // Запаздывающий призрачный силуэт
    let ghostLagAngle = 0.0;
    let ghostLagScale = 1.32;

    /* --- Акт 0: Полноэкранный ASCII-глаз (монохром + холодно-лиловый, ресницы, моргание, трекинг зрачка) --- */
    const T_EYE_DURATION = 4.65;
    let eyeTime = 0.0;
    let eyeDone = false;
    const EYE_RAMP = ' .,:;-=+*#%@';
    const EYE_RAMP_LEN = EYE_RAMP.length;

    // Падающие звёзды (метеоры) в Акте II
    const meteors = [];
    function spawnMeteor() {
      if (meteors.length > 4) return;
      const startX = W * (0.18 + Math.random() * 0.55);
      const startY = H * (0.05 + Math.random() * 0.20);
      meteors.push({
        x: startX, y: startY,
        vx: 380 + Math.random() * 220,
        vy: 140 + Math.random() * 95,
        age: 0, life: 0.72 + Math.random() * 0.35
      });
    }

    function renderEyePrologue(t) {
      ctx.fillStyle = '#040406';
      ctx.fillRect(0, 0, W, H);

      // 0.00–0.55с: открытие век
      // 0.55–2.05с: живой взгляд и фокусировка
      // 2.05–2.55с: чёткое реалистичное моргание (IRIS_LOCK // OCCLUDED)
      // 2.55–3.15с: повторное открытие и фиксация зрачка
      // 3.15–4.65с: мощный зум в зрачок -> переход в Акт I
      const openInit = easeOutCubic(clamp(t / 0.55, 0, 1));
      const blinkEnv = (t > 2.05 && t < 2.60)
        ? Math.sin(clamp((t - 2.05) / 0.55, 0, 1) * Math.PI)
        : 0;
      const lidOpen = clamp(openInit * (1 - blinkEnv * 0.96), 0.02, 1);

      const zoomT = smoothstep(3.15, T_EYE_DURATION, t);
      const zoom = 1.0 + Math.pow(zoomT, 2.3) * 6.5;

      const globalFade = (1.0 - smoothstep(4.28, T_EYE_DURATION, t)) * smoothstep(0.0, 0.22, t);
      if (globalFade <= 0.01) return;

      const mobile = W < 680 || isLowEndDevice;
      const cellW = mobile ? 8.0 : 7.2;
      const cellH = mobile ? 12.0 : 10.8;
      const fontSize = mobile ? 10.5 : 10.0;

      const cols = Math.ceil(W / cellW);
      const rows = Math.ceil(H / cellH);
      const cx = W * 0.5;
      const cy = H * 0.5;
      const eyeScale = Math.min(W * 0.44, H * 0.52) * zoom;

      // Живое движение взгляда до начала зума
      const gazeAmt = (1 - zoomT);
      const gazeX = (0.07 * Math.sin(t * 1.55) + 0.03 * Math.cos(t * 2.9)) * gazeAmt;
      const gazeY = (-0.025 * Math.cos(t * 1.25)) * gazeAmt;

      const pupilR = 0.21 + 0.022 * Math.sin(t * 4.2) + zoomT * 0.11;
      const irisR = 0.48;

      // Координаты центра зрачка на экране (для тонкой рамки трекинга)
      const pupilScreenX = cx + gazeX * eyeScale;
      const pupilScreenY = cy + gazeY * eyeScale;
      const pupilScreenR = pupilR * eyeScale;

      ctx.save();
      ctx.font = `500 ${fontSize}px "JetBrains Mono", "IBM Plex Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let r = 0; r < rows; r++) {
        const py = (r + 0.5) * cellH;
        const ny = (py - cy) / eyeScale;

        // Ограничиваем вертикальную область, чтобы не тратить CPU на пустую черноту сверху/снизу
        if (Math.abs(ny) > 1.25) continue;

        for (let c = 0; c < cols; c++) {
          const px = (c + 0.5) * cellW;
          const nx = (px - cx) / eyeScale;
          if (Math.abs(nx) > 1.65) continue;

          // Миндалевидная форма разреза век
          const xNorm = nx * 0.74;
          const lidCurve = Math.max(0, 1.0 - xNorm * xNorm);
          const upperLid = 0.54 * Math.pow(lidCurve, 0.82) * lidOpen;
          const lowerLid = -0.46 * Math.pow(lidCurve, 0.90) * lidOpen;
          const insideEye = (Math.abs(xNorm) < 1.0) && (ny < upperLid && ny > lowerLid);

          const ix = nx - gazeX;
          const iy = ny - gazeY;
          const dist = Math.hypot(ix, iy);
          const ang = Math.atan2(iy, ix);

          let lum = 0;
          let violetMix = 0.25; // фирменный холодный серебристо-лиловый оттенок как в видео

          if (!insideEye) {
            // Контрастная фактурная кожа век и ресницы
            const isUpperRegion = ny >= 0;
            const lidDist = Math.abs(xNorm) < 1.0
              ? (isUpperRegion ? ny - upperLid : lowerLid - ny)
              : Math.hypot(Math.abs(xNorm) - 1.0, ny);

            // Тёмная складка и чёткие тёмные ресницы вдоль верхнего века
            const upperFold = Math.exp(-Math.pow((lidDist - 0.16) / 0.08, 2));
            const lowerGlow = !isUpperRegion ? Math.exp(-Math.pow((lidDist - 0.14) / 0.22, 2)) : 0;

            let lashDarken = 1.0;
            if (isUpperRegion && Math.abs(xNorm) < 0.96 && lidDist > 0.0 && lidDist < 0.24) {
              // Изогнутые ресницы веером вверх
              const lashWave = Math.sin((nx - ny * 0.35 * Math.sign(nx || 1)) * 42.0);
              if (lashWave > 0.25) lashDarken = 0.14;
            }
            // Тёмная подводка по самому краю века
            const rimDark = smoothstep(0.0, 0.045, lidDist);

            const radialFade = Math.exp(-(nx * nx * 0.42 + ny * ny * 1.15));
            const baseSkin = (isUpperRegion ? (0.14 + upperFold * 0.62) : (0.12 + lowerGlow * 0.72)) * radialFade;
            lum = clamp(baseSkin * lashDarken * (0.25 + 0.75 * rimDark) * (1 - zoomT * 0.7), 0, 0.92);
            violetMix = 0.48;
          } else if (dist < pupilR) {
            // Глубокий чёрный зрачок с чёткими яркими круглыми бликами
            const g1 = Math.exp(-Math.pow((ix + 0.08) / 0.048, 2) - Math.pow((iy + 0.075) / 0.048, 2));
            const g2 = Math.exp(-Math.pow((ix - 0.075) / 0.032, 2) - Math.pow((iy - 0.085) / 0.032, 2)) * 0.75;
            const g3 = Math.exp(-Math.pow((ix + 0.02) / 0.022, 2) - Math.pow((iy - 0.11) / 0.022, 2)) * 0.45;
            const spark = g1 + g2 + g3;
            if (spark > 0.16) {
              lum = clamp(spark * 1.05, 0, 1);
              violetMix = 0.05;
            } else {
              continue;
            }
          } else if (dist < irisR) {
            // Высококонтрастная радужка с радиальными лучами и тёмным лимбальным кольцом
            const irFrac = (dist - pupilR) / (irisR - pupilR);
            const rays = 0.5 + 0.5 * Math.sin(ang * 38.0 + Math.sin(ang * 11.0 + dist * 18.0) * 1.2);
            const fine = 0.5 + 0.5 * Math.cos(ang * 72.0 - dist * 24.0);
            const limbal = 1.0 - smoothstep(0.78, 0.98, irFrac) * 0.88;
            const lidShadow = smoothstep(upperLid - 0.14, upperLid, ny);

            lum = clamp((0.36 + rays * 0.44 + fine * 0.18) * limbal * (1 - lidShadow * 0.55), 0.06, 1.0);
            violetMix = 0.28 + irFrac * 0.22;

            // Блик на радужке
            const catchlight = Math.exp(-Math.pow((ix + 0.16) / 0.065, 2) - Math.pow((iy + 0.14) / 0.055, 2));
            if (catchlight > 0.22) {
              lum = clamp(lum + catchlight * 0.55, 0, 1);
              violetMix = 0.04;
            }
          } else {
            // Белок глаза (склера) — яркая плотная сетка с мягкой тенью от верхнего века и лимба
            const scleraBase = clamp(1.0 - Math.abs(xNorm) * 0.36, 0.30, 1.0);
            const topSh = smoothstep(upperLid - 0.15, upperLid, ny);
            const botSh = smoothstep(lowerLid + 0.10, lowerLid, ny);
            const irisRim = smoothstep(irisR, irisR + 0.04, dist);
            lum = clamp(scleraBase * (1 - topSh * 0.62 - botSh * 0.35) * (0.35 + 0.65 * irisRim), 0.10, 0.96);
            violetMix = 0.16;
          }

          const finalAlpha = clamp(lum * globalFade, 0, 1);
          if (finalAlpha < 0.05) continue;

          // Серебристо-белый + мягкий холодный лиловый оттенок в полутонах
          const rr = Math.round(lerp(236, 194, violetMix * (1 - lum * 0.55)));
          const gg = Math.round(lerp(234, 168, violetMix * (1 - lum * 0.45)));
          const bb = Math.round(lerp(244, 232, violetMix * (1 - lum * 0.35)));

          const ci = Math.min(EYE_RAMP_LEN - 1, Math.max(1, (lum * (EYE_RAMP_LEN - 1) + 0.5) | 0));
          ctx.fillStyle = `rgba(${rr},${gg},${bb},${finalAlpha.toFixed(3)})`;
          ctx.fillText(EYE_RAMP[ci], px, py);
        }
      }

      // --- ТОНКИЙ КРАСНЫЙ ТРЕКИНГ ЗРАЧКА И МИКРО-ПОДПИСИ (КАК В ВИДЕО) ---
      const hudAlpha = smoothstep(0.65, 1.15, t) * (1 - smoothstep(3.45, 4.10, t)) * globalFade;
      if (hudAlpha > 0.02) {
        const boxR = clamp(pupilScreenR * 1.18, 22, Math.min(W, H) * 0.28);
        const corner = Math.max(8, boxR * 0.24);
        const isBlink = blinkEnv > 0.45;

        ctx.strokeStyle = `rgba(196, 54, 72, ${(0.55 * hudAlpha).toFixed(3)})`;
        ctx.lineWidth = 1;

        if (!isBlink) {
          // Тонкие уголки рамки вокруг зрачка
          const x0 = pupilScreenX - boxR, x1 = pupilScreenX + boxR;
          const y0 = pupilScreenY - boxR, y1 = pupilScreenY + boxR;
          ctx.beginPath();
          ctx.moveTo(x0, y0 + corner); ctx.lineTo(x0, y0); ctx.lineTo(x0 + corner, y0);
          ctx.moveTo(x1 - corner, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + corner);
          ctx.moveTo(x0, y1 - corner); ctx.lineTo(x0, y1); ctx.lineTo(x0 + corner, y1);
          ctx.moveTo(x1 - corner, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - corner);
          ctx.stroke();
        } else {
          // Горизонтальная линия окклюзии при моргании
          ctx.beginPath();
          ctx.moveTo(cx - boxR * 1.5, cy);
          ctx.lineTo(cx + boxR * 1.5, cy);
          ctx.stroke();
        }

        // Тонкая выноска и статус
        const labelX = clamp(pupilScreenX + boxR + 18, 20, W - 150);
        const labelY = clamp(pupilScreenY - boxR * 0.55, 24, H - 24);
        ctx.font = `400 10px "JetBrains Mono", Consolas, monospace`;
        ctx.textAlign = 'left';
        ctx.fillStyle = `rgba(232, 224, 236, ${(0.72 * hudAlpha).toFixed(3)})`;
        const statusText = isBlink
          ? 'IRIS_LOCK // OCCLUDED'
          : (zoomT > 0.08 ? 'OPTIC_SYNC // ENTER' : `PUPIL_TRACK // ${(0.82 + 0.14 * Math.sin(t * 2.1)).toFixed(2)}`);
        ctx.fillText(statusText, labelX, labelY);
      }

      ctx.restore();
    }

    /* --- Драматургия первых 7.5 секунд --- */
    const T_APPEAR_END  = 0.70;
    const T_SEED_END    = 2.00;
    const T_BLOOM_END   = 4.85;
    const T_HUSH_START  = 6.72;
    const T_HUSH_END    = 7.34;
    const T_DISSOLVE    = 7.46;
    const T_MORPH_START = 8.10;
    const T_MORPH_END   = 13.0;

    let entered = false;
    let timeline = 0.0;
    let morph = 0.0;
    let flowerReleased = false;
    let birthWaveFired = false;
    let transitionSwellFired = false;
    let bloomLayerSoundIdx = 0;
    let isResetting = false;
    let resetFade = 0.0;

    // Указатель (только для Акта II)
    let ptrX = -9999, ptrY = -9999, lastPtrX = -9999, lastPtrY = -9999;
    let ptrVelX = 0, ptrVelY = 0, ptrSpeedSmooth = 0;
    let normMouseX = 0, normMouseY = 0, smoothMouseX = 0, smoothMouseY = 0;

    let holdingField = false, holdPtrId = null;
    let holdAmount = 0.0;

    let shakeEnergy = 0, lastDirSign = 0, fieldGlitch = 0, fieldTearStrips = [];
    let nextStalkGlitchTime = 42.0, glitchStalkIdx = -1, glitchStalkEndTime = -1;

    // Время суток
    const SKY_MODES = ['auto', 'night', 'dusk', 'day'];
    let skyModeSetting = 'auto';

    const SKY_PALETTES = {
      night: {
        label: 'ночь',
        bg: [7, 8, 13], glow: [36, 46, 74, 0.22], dither: [120, 140, 182],
        starsVis: 1.0, milkyVis: 1.0, moonVis: 1.0, cloudVis: 0.35, hazeVis: 0.0, mistVis: 0.55, fireflyVis: 1.0,
        hillColor: [38, 42, 54], wheatTint: [0.80, 0.84, 0.96]
      },
      dusk: {
        label: 'закат',
        bg: [15, 12, 9], glow: [112, 76, 36, 0.32], dither: [198, 152, 88],
        starsVis: 0.65, milkyVis: 0.16, moonVis: 0.78, cloudVis: 0.72, hazeVis: 0.0, mistVis: 0.95, fireflyVis: 0.82,
        hillColor: [74, 57, 36], wheatTint: [1.0, 0.96, 0.88]
      },
      day: {
        label: 'день',
        bg: [27, 25, 21], glow: [118, 106, 82, 0.28], dither: [188, 174, 142],
        starsVis: 0.0, milkyVis: 0.0, moonVis: 0.0, cloudVis: 1.0, hazeVis: 1.0, mistVis: 0.25, fireflyVis: 0.0,
        hillColor: [92, 82, 62], wheatTint: [1.08, 1.04, 0.92]
      }
    };

    function resolveActualSkyKey() {
      if (skyModeSetting !== 'auto') return skyModeSetting;
      const h = new Date().getHours();
      if (h >= 22 || h <= 4) return 'night';
      if ((h >= 5 && h <= 8) || (h >= 17 && h <= 21)) return 'dusk';
      return 'day';
    }

    const curSky = JSON.parse(JSON.stringify(SKY_PALETTES[resolveActualSkyKey()]));

    function blendSkyPalette(dt) {
      const target = SKY_PALETTES[resolveActualSkyKey()];
      const k = 1 - Math.pow(1 - 0.055, dt * 60);
      for (let i = 0; i < 3; i++) {
        curSky.bg[i] = lerp(curSky.bg[i], target.bg[i], k);
        curSky.dither[i] = lerp(curSky.dither[i], target.dither[i], k);
        curSky.hillColor[i] = lerp(curSky.hillColor[i], target.hillColor[i], k);
        curSky.wheatTint[i] = lerp(curSky.wheatTint[i], target.wheatTint[i], k);
      }
      for (let i = 0; i < 4; i++) curSky.glow[i] = lerp(curSky.glow[i], target.glow[i], k);
      curSky.starsVis   = lerp(curSky.starsVis, target.starsVis, k);
      curSky.milkyVis   = lerp(curSky.milkyVis, target.milkyVis, k);
      curSky.moonVis    = lerp(curSky.moonVis, target.moonVis, k);
      curSky.cloudVis   = lerp(curSky.cloudVis, target.cloudVis, k);
      curSky.hazeVis    = lerp(curSky.hazeVis, target.hazeVis, k);
      curSky.mistVis    = lerp(curSky.mistVis, target.mistVis, k);
      curSky.fireflyVis = lerp(curSky.fireflyVis, target.fireflyVis, k);
    }

    /* ===================================================================
       ЭЛЕМЕНТЫ ПРОСТРАНСТВА АКТА I
       =================================================================== */

    // 1. Волны сердцебиения (неполные ASCII-дуги)
    const pulseWaves = [];
    let waveCounter = 0;
    function spawnPulseWave(isSecond) {
      if (pulseWaves.length > 10) return;
      waveCounter++;
      const arcCount = isSecond ? 3 : 4;
      const arcs = [];
      const baseOff = hash01(waveCounter * 37) * Math.PI * 2;
      for (let i = 0; i < arcCount; i++) {
        const start = baseOff + (i / arcCount) * Math.PI * 2 + (hash01(waveCounter * 53 + i * 11) - 0.5) * 0.45;
        const span = 0.42 + hash01(waveCounter * 71 + i * 13) * 0.52;
        arcs.push({ start, span });
      }
      pulseWaves.push({
        age: 0,
        life: isSecond ? 1.55 : 1.95,
        maxR: Math.min(W, H) * (isSecond ? 0.40 : 0.52),
        isSecond,
        arcs
      });
    }

    function updateAndRenderPulseWaves(dt, fearAlpha, hushAmt) {
      if (pulseWaves.length === 0 || fearAlpha <= 0.01) return;
      ctx.save();
      ctx.font = `400 ${W < 680 ? 10 : 11}px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const cx = W * 0.5, cy = H * 0.5;
      const moveDt = dt * (1 - hushAmt);
      let write = 0;

      for (let i = 0; i < pulseWaves.length; i++) {
        const pw = pulseWaves[i];
        pw.age += moveDt;
        const prog = pw.age / pw.life;
        if (prog >= 1.0) continue;

        const r = lerp(22, pw.maxR, easeOutCubic(prog));
        const fade = Math.sin(Math.min(1, prog * 3.2) * Math.PI * 0.5) * Math.pow(1 - prog, 1.45);
        const alpha = fade * (pw.isSecond ? 0.16 : 0.24) * fearAlpha * (1 - hushAmt * 0.55);

        if (alpha > 0.008) {
          const ch = prog < 0.35 ? ':' : (prog < 0.7 ? '.' : '·');
          ctx.fillStyle = pw.isSecond
            ? `rgba(182, 118, 126, ${alpha.toFixed(3)})`
            : `rgba(208, 178, 168, ${alpha.toFixed(3)})`;

          for (let a = 0; a < pw.arcs.length; a++) {
            const arc = pw.arcs[a];
            const steps = Math.max(5, Math.floor((r * arc.span) / 14));
            for (let s = 0; s <= steps; s++) {
              const ang = arc.start + (s / steps) * arc.span;
              ctx.fillText(ch, cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.86);
            }
          }
        }
        pulseWaves[write++] = pw;
      }
      pulseWaves.length = write;
      ctx.restore();
    }

    // 2. Пыльца в трёх планах (при переходе подчиняется направлению ветра Акта II!)
    const spaceDust = { far: [], mid: [], near: [] };
    function initSpaceDust() {
      const mobile = W < 680;
      spaceDust.far = []; spaceDust.mid = []; spaceDust.near = [];

      const farN = mobile ? 18 : 36;
      for (let i = 0; i < farN; i++) {
        spaceDust.far.push({
          x: hash01(i * 17 + 1) * W, y: hash01(i * 23 + 2) * H,
          vx: (hash01(i * 29 + 3) - 0.5) * 4, vy: -2 - hash01(i * 31 + 4) * 4,
          phase: hash01(i * 37 + 5) * 6.28, alpha: 0.08 + hash01(i * 41 + 6) * 0.12,
          ch: i % 2 === 0 ? '·' : '.'
        });
      }

      const midN = mobile ? 14 : 26;
      for (let i = 0; i < midN; i++) {
        spaceDust.mid.push({
          x: W * 0.5 + (hash01(i * 43 + 7) - 0.5) * (W * 0.34),
          y: H * 0.5 + (hash01(i * 47 + 8) - 0.5) * (H * 0.34),
          vy: -10 - hash01(i * 53 + 9) * 16, vx: (hash01(i * 59 + 10) - 0.5) * 8,
          phase: hash01(i * 61 + 11) * 6.28, alpha: 0.16 + hash01(i * 67 + 12) * 0.24,
          ch: i % 3 === 0 ? '*' : (i % 2 === 0 ? '.' : '·')
        });
      }

      const nearN = mobile ? 4 : 7;
      const nearChars = ['·', '+', '*', '.'];
      for (let i = 0; i < nearN; i++) {
        spaceDust.near.push({
          x: hash01(i * 71 + 13) * W, y: hash01(i * 73 + 14) * H,
          vx: 18 + hash01(i * 79 + 15) * 22, vy: -9 - hash01(i * 83 + 16) * 14,
          phase: hash01(i * 89 + 17) * 6.28, alpha: 0.11 + hash01(i * 97 + 18) * 0.10,
          ch: nearChars[i % nearChars.length]
        });
      }
    }

    function renderSpaceDust(dt, gTime, fearAlpha, curMorph, hushAmt, layerName) {
      const fadeIn = smoothstep(1.1, 2.8, timeline);
      const vis = fadeIn * (1.0 - smoothstep(0.35, 0.85, curMorph));
      if (vis <= 0.01) return;

      // При замирании частицы полностью останавливаются; при переходе подчиняются ветру вправо
      const moveDt = dt * (1 - hushAmt);
      const windAlign = smoothstep(0.05, 0.65, curMorph);
      const list = spaceDust[layerName];
      if (!list || list.length === 0) return;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (layerName === 'far') {
        ctx.font = `400 10px "JetBrains Mono", Consolas, monospace`;
        for (let i = 0; i < list.length; i++) {
          const d = list[i];
          d.x += (d.vx + windAlign * 18) * moveDt;
          d.y += d.vy * (1 - windAlign * 0.5) * moveDt;
          if (d.y < -10) { d.y = H + 10; d.x = hash01(i + frameCount) * W; }
          if (d.x < -10) d.x = W + 10; if (d.x > W + 10) d.x = -10;
          const tw = 0.55 + 0.45 * Math.sin(gTime * 1.3 + d.phase);
          const rr = Math.round(lerp(176, 232, windAlign));
          const gg = Math.round(lerp(168, 206, windAlign));
          const bb = Math.round(lerp(174, 148, windAlign));
          ctx.fillStyle = `rgba(${rr},${gg},${bb},${(d.alpha * tw * vis).toFixed(3)})`;
          ctx.fillText(d.ch, d.x, d.y);
        }
      } else if (layerName === 'mid') {
        ctx.font = `400 11px "JetBrains Mono", Consolas, monospace`;
        for (let i = 0; i < list.length; i++) {
          const d = list[i];
          d.x += (d.vx + Math.sin(gTime * 1.1 + d.phase) * 7 + windAlign * 42) * moveDt;
          d.y += d.vy * (1 - windAlign * 0.45) * moveDt;
          if (d.y < H * 0.10 && windAlign < 0.2) {
            d.x = W * 0.5 + (hash01(i * 13 + frameCount) - 0.5) * Math.min(W, H) * 0.16;
            d.y = H * 0.5 + (hash01(i * 19 + frameCount) - 0.5) * Math.min(W, H) * 0.10;
          }
          const distFade = smoothstep(H * 0.10, H * 0.34, d.y);
          const a = d.alpha * distFade * vis * (0.75 + 0.25 * beatPulse);
          ctx.fillStyle = `rgba(228, 200, 144, ${a.toFixed(3)})`;
          ctx.fillText(d.ch, d.x, d.y);
        }
      } else {
        ctx.font = `400 16px "JetBrains Mono", Consolas, monospace`;
        for (let i = 0; i < list.length; i++) {
          const d = list[i];
          d.x += (d.vx + windAlign * 75) * moveDt;
          d.y += d.vy * moveDt;
          if (d.x > W + 24) { d.x = -24; d.y = hash01(i * 29 + frameCount) * H; }
          if (d.y < -24) { d.y = H + 24; d.x = hash01(i * 31 + frameCount) * W; }
          ctx.fillStyle = `rgba(222, 210, 198, ${(d.alpha * vis).toFixed(3)})`;
          ctx.fillText(d.ch, d.x, d.y);
        }
      }
      ctx.restore();
    }

    // 3. Волокнистые корни под цветком (~ / \ . :), замирающие перед распадом и превращающиеся в стебли
    const rootStrands = [];
    function initRoots() {
      rootStrands.length = 0;
      const count = W < 680 ? 5 : 7;
      for (let i = 0; i < count; i++) {
        const frac = (i / (count - 1)) * 2 - 1;
        rootStrands.push({
          spread: frac * (0.14 + Math.abs(frac) * 0.14),
          curveAmp: (hash01(i * 19 + 5) - 0.5) * 24 + frac * 18,
          freq: 2.2 + hash01(i * 23 + 7) * 1.4,
          phase: hash01(i * 29 + 11) * Math.PI * 2,
          lenFrac: 0.36 + (1 - Math.abs(frac) * 0.4) * 0.20,
          targetWheatX: W * (0.5 + frac * 0.34)
        });
      }
    }

    let rootPhaseTime = 0;
    function renderRoots(dt, curMorph, hushAmt) {
      const growT = smoothstep(0.72, 2.85, timeline);
      if (growT <= 0.01) return;
      const morphT = smoothstep(0.02, 0.72, curMorph);
      const fadeOut = 1.0 - smoothstep(0.55, 0.92, curMorph);
      if (fadeOut <= 0.01) return;

      // При замирании корни полностью останавливаются
      rootPhaseTime += dt * (1 - hushAmt);

      ctx.save();
      ctx.font = `400 ${W < 680 ? 10 : 11}px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const stemTopX = W * 0.5;
      const stemTopY = H * 0.5 + fHalfH * 0.32;
      const steps = 18;

      for (let r = 0; r < rootStrands.length; r++) {
        const st = rootStrands[r];
        const maxS = Math.floor(steps * growT);
        for (let s = 0; s <= maxS; s++) {
          const u = s / steps;
          const rootX = stemTopX + st.spread * W * Math.pow(u, 1.35)
                      + Math.sin(u * Math.PI * st.freq + rootPhaseTime * 0.8 + st.phase) * st.curveAmp * u;
          const rootY = stemTopY + u * H * st.lenFrac;

          const stalkBaseY = H * 0.96, stalkH = H * 0.24;
          const wheatX = st.targetWheatX + Math.sin(rootPhaseTime * 1.1 + st.phase) * 14 * (1 - u);
          const wheatY = stalkBaseY - (1 - u) * stalkH;

          const px = lerp(rootX, wheatX, morphT);
          const py = lerp(rootY, wheatY, morphT);

          const pulseLit = beatPulse * (1 - u) * (1 - morphT);
          const rr = Math.round(lerp(lerp(112, 168, pulseLit), 186, morphT));
          const gg = Math.round(lerp(lerp(96, 108, pulseLit), 152, morphT));
          const bb = Math.round(lerp(lerp(102, 114, pulseLit), 84, morphT));
          const alpha = (0.14 + 0.26 * (1 - u * 0.55) + pulseLit * 0.14) * fadeOut;

          let ch;
          if (morphT > 0.45) ch = u < 0.22 ? ':' : '|';
          else ch = u > 0.82 ? '.' : (s % 4 === 0 ? '~' : (st.spread > 0.04 ? '\\' : (st.spread < -0.04 ? '/' : ':')));

          ctx.fillStyle = `rgba(${rr},${gg},${bb},${alpha.toFixed(3)})`;
          ctx.fillText(ch, px, py);
        }
      }
      ctx.restore();
    }

    // 4. Сдержанная ботаническая разметка
    function renderBotanicalMarkup(fearAlpha) {
      if (fearAlpha <= 0.02 || W < 540) return;
      const fadeIn = smoothstep(2.1, 3.3, timeline);
      const fadeOut = 1.0 - smoothstep(6.20, 6.72, timeline);
      const alpha = fadeIn * fadeOut * fearAlpha;
      if (alpha <= 0.01) return;

      ctx.save();
      const padX = clamp(W * 0.055, 24, 68);
      const padY = clamp(H * 0.065, 24, 56);

      ctx.font = `400 10px "JetBrains Mono", Consolas, monospace`;
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      ctx.fillStyle = `rgba(210, 202, 196, ${(0.34 * alpha).toFixed(3)})`;
      ctx.fillText('FIG. 01 — BLOOM', padX, padY);

      ctx.textAlign = 'right';
      ctx.fillStyle = `rgba(182, 174, 172, ${(0.28 * alpha).toFixed(3)})`;
      ctx.fillText('SPECIMEN / 001', W - padX, H - padY);

      const anchorX = W * 0.5 - Math.min(fHalfW, fHalfH) * 0.56;
      const anchorY = H * 0.5 - Math.min(fHalfW, fHalfH) * 0.34;
      const elbowX = padX + 122, elbowY = padY;

      ctx.strokeStyle = `rgba(210, 202, 196, ${(0.14 * alpha).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(elbowX, elbowY);
      ctx.lineTo(elbowX + 26, elbowY);
      ctx.lineTo(anchorX, anchorY);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(226, 214, 202, ${(0.42 * alpha).toFixed(3)})`;
      ctx.fillText('+', anchorX, anchorY);
      ctx.restore();
    }

    // 5. Одинокий крошечный светлячок у цветка, улетающий в поле
    const soloFirefly = { x: 0, y: 0, active: false, handedOff: false };
    function updateSoloFirefly(dt, gTime, curMorph, hushAmt) {
      const vis = smoothstep(2.2, 3.4, timeline);
      if (vis <= 0.01) return;

      const moveDt = dt * (1 - hushAmt);
      if (curMorph < 0.05) {
        const ang = gTime * 0.95;
        const rx = Math.min(W, H) * 0.24, ry = rx * 0.62;
        if (hushAmt < 0.9) {
          soloFirefly.x = W * 0.5 + Math.cos(ang) * rx + Math.sin(gTime * 2.3) * 14;
          soloFirefly.y = H * 0.5 + Math.sin(ang) * ry - 18 + Math.cos(gTime * 1.9) * 10;
        }
        soloFirefly.active = true;
      } else if (!soloFirefly.handedOff) {
        soloFirefly.x += 75 * moveDt;
        soloFirefly.y += 58 * moveDt;
        if (curMorph > 0.65 && fireflies.length > 0) {
          fireflies[0].x = clamp(soloFirefly.x, 30, W - 30);
          fireflies[0].y = clamp(soloFirefly.y, horizonY, H * 0.85);
          soloFirefly.handedOff = true;
          soloFirefly.active = false;
        }
      }

      if (soloFirefly.active) {
        const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(gTime * 3.1), 2);
        const a = vis * pulse * 0.65;
        ctx.save();
        ctx.font = `400 11px "JetBrains Mono", Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = `rgba(248, 232, 174, ${a.toFixed(3)})`;
        ctx.fillText(pulse > 0.72 ? '*' : '·', soloFirefly.x, soloFirefly.y);
        ctx.restore();
      }
    }

    /* ===================================================================
       СВОБОДНЫЕ ЧАСТИЦЫ РАСПАДА (С ЗАКРУЧИВАНИЕМ, РАЗНОЙ ГЛУБИНОЙ И
       ПЕРЕДНЕПЛАНОВЫМИ ЧАСТИЦАМИ, ПРОХОДЯЩИМИ МИМО КАМЕРЫ)
       =================================================================== */
    const particles = [];
    let firefliesSeededFromPollen = false;

    function getMaxParticles() {
      if (W < 680 || isLowEndDevice) return 760;
      return 1850;
    }

    function releaseFlowerParticles() {
      if (flowerReleased) return;
      const total = fCols * fRows;
      let count = 0;
      for (let i = 0; i < total; i++) if (zBuf[i] > -1e8) count++;
      if (count < 8) return;

      const cap = getMaxParticles();
      const stride = count > cap ? Math.ceil(count / cap) : 1;
      let seen = 0;

      for (let row = 0; row < fRows; row++) {
        const py = fOffsetY + (row + 0.5) * fCellH;
        const rOff = row * fCols;
        for (let col = 0; col < fCols; col++) {
          const idx = rOff + col;
          if (zBuf[idx] <= -1e8) continue;
          seen++;
          if (stride > 1 && (seen % stride !== 0) && matBuf[idx] !== 2) continue;
          if (particles.length >= cap) break;

          const lum = lumBuf[idx], mat = matBuf[idx];
          const isCore = mat === 2;
          const px = fOffsetX + (col + 0.5) * fCellW;

          const dx = (px - W * 0.5) / Math.max(1, fHalfW);
          const dy = (py - H * 0.5) / Math.max(1, fHalfH);
          const radial = clamp(Math.hypot(dx, dy), 0, 1.4);

          const lutIdx = Math.min(LUT_N - 1, Math.max(0, (lum * (LUT_N - 1)) | 0)) * 3;
          const lut = mat === 2 ? LUT_CORE : (mat === 4 ? LUT_PEARL : (mat === 1 ? LUT_RIM : (mat === 3 ? LUT_CALYX : LUT_PETAL)));

          const h1 = hash01(idx * 17 + 3);
          const h2 = hash01(idx * 31 + 11);
          const h3 = hash01(idx * 47 + 23);

          // Золотая сердцевина держится самостоятельным объектом на ~0.95–1.35с дольше лепестков
          const delay = isCore
            ? 0.96 + h1 * 0.42
            : clamp(((1.08 - radial * 0.55) + (0.62 - dx) * 0.30) * 0.40 + h1 * 0.24, 0, 0.80);

          // Разная глубина частиц; ~3.5% частиц проходят непосредственно перед камерой
          const isNearCam = !isCore && h3 > 0.965;
          const zDepth = isNearCam ? (1.55 + h2 * 0.45) : (0.65 + h2 * 0.72);

          const scaleSpd = Math.max(0.76, W / 1140) * zDepth;
          const vx = (isCore ? (125 + h2 * 130) : (165 + h2 * 225)) * scaleSpd;
          const vy = (-24 + (h3 - 0.5) * 112) * scaleSpd;
          const cIdx = Math.min(RAMP_LEN - 1, Math.max(1, (lum * (RAMP_LEN - 1) + 0.5) | 0));

          particles.push({
            x: px, y: py, vx, vy,
            r: lut[lutIdx], g: lut[lutIdx + 1], b: lut[lutIdx + 2],
            lum, isCore, isNearCam, zDepth,
            ch: RAMP[cIdx],
            age: 0, delay,
            life: 4.8 + h1 * 2.5,
            seed: h2 * Math.PI * 2,
            freq: 1.1 + h3 * 1.3,
            curlAmp: 30 + h1 * 54,
            swirlDir: (idx % 2 === 0 ? 1 : -1) * (0.45 + h3 * 0.75)
          });
        }
      }
      flowerReleased = true;
    }

    function spawnHeroPetalPollen(x, y, vxBase, vyBase, count) {
      const cap = getMaxParticles() + 120;
      const glyphs = ['*', ':', '.', '·', '+'];
      for (let i = 0; i < count; i++) {
        if (particles.length >= cap) break;
        const h1 = hash01(i * 37 + heroPollenSpawned * 19 + 5);
        const h2 = hash01(i * 53 + heroPollenSpawned * 29 + 11);
        heroPollenSpawned++;
        particles.push({
          x: x + (h1 - 0.5) * 34,
          y: y + (h2 - 0.5) * 28,
          vx: vxBase * (0.55 + h1 * 0.65) + (h2 - 0.5) * 45,
          vy: vyBase * (0.55 + h2 * 0.55) - 18 - h1 * 32,
          r: 234, g: 204, b: 148,
          lum: 0.78, isCore: false, isNearCam: h1 > 0.55, zDepth: 1.45,
          ch: glyphs[i % glyphs.length],
          age: 0, delay: 0,
          life: 2.2 + h2 * 1.4,
          seed: h1 * 6.28, freq: 1.4, curlAmp: 24, swirlDir: 0.3
        });
      }
    }

    function updateAndDrawParticles(dt, gTime, curMorph) {
      if (particles.length === 0) return;
      const warmT = smoothstep(0.08, 0.78, curMorph);
      const windEase = lerp(1.0, 0.34, warmT);

      if (!firefliesSeededFromPollen && curMorph > 0.62 && fireflies.length > 1) {
        firefliesSeededFromPollen = true;
        let fi = 1;
        const step = Math.max(1, (particles.length / 22) | 0);
        for (let i = 0; i < particles.length && fi < fireflies.length; i += step) {
          const pt = particles[i];
          if (pt.x > 40 && pt.x < W - 40 && pt.y > 40 && pt.y < H - 40) {
            fireflies[fi].x = pt.x;
            fireflies[fi].y = clamp(pt.y, horizonY - 20, H * 0.86);
            fi++;
          }
        }
      }

      const cx = W * 0.5, cy = H * 0.5;
      const normalFont = `500 ${fFontSize}px "JetBrains Mono", "IBM Plex Mono", Consolas, monospace`;
      const nearFont   = `500 ${Math.round(fFontSize * 1.48)}px "JetBrains Mono", "IBM Plex Mono", Consolas, monospace`;
      let curFontNear = false;

      ctx.save();
      ctx.font = normalFont;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let write = 0;
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        pt.age += dt;
        const active = pt.age - pt.delay;

        if (pt.isNearCam !== curFontNear) {
          curFontNear = pt.isNearCam;
          ctx.font = curFontNear ? nearFont : normalFont;
        }

        if (active > 0) {
          const prog = active / pt.life;
          if (prog >= 1.0) continue;

          // В первые ~1.1с частицы мягко закручиваются вокруг центральной оси, сохраняя узнаваемый силуэт
          const swirlEnv = Math.exp(-active * 1.45) * (1 - warmT);
          let swirlTx = 0, swirlTy = 0;
          if (swirlEnv > 0.02) {
            const rx = pt.x - cx, ry = pt.y - cy;
            const rLen = Math.hypot(rx, ry) + 18;
            swirlTx = (-ry / rLen) * 85 * pt.swirlDir * swirlEnv;
            swirlTy = (rx / rLen) * 68 * pt.swirlDir * swirlEnv;
          }

          const accel = lerp(0.52 + 0.94 * Math.min(1, active * 0.72), 0.44, warmT);
          const waveX = Math.sin(active * pt.freq + pt.seed) * pt.curlAmp * 0.40;
          const waveY = Math.cos(active * (pt.freq * 0.82) + pt.seed * 1.2) * pt.curlAmp
                      + Math.sin(pt.x * 0.0038 - gTime * 1.05) * 24;

          pt.x += (pt.vx * accel * windEase + swirlTx + waveX * 0.38) * dt;
          pt.y += (pt.vy * windEase + swirlTy + waveY) * dt;
          if (pt.x > W + 85 || pt.x < -85 || pt.y < -85 || pt.y > H + 85) continue;

          const fade = prog < 0.56 ? 1.0 : Math.pow(1 - (prog - 0.56) / 0.44, 1.5);
          let ch = pt.ch;
          if (prog > 0.78) ch = '.';
          else if (prog > 0.58) ch = ':';
          else if (prog > 0.36) ch = '*';
          else if (prog > 0.16 && (ch === '@' || ch === '%')) ch = '#';

          const goldMix = clamp(warmT * 1.18 + (pt.isCore ? 0.30 : 0) + prog * 0.32, 0, 1);
          const rr = Math.round(lerp(pt.r, 240, goldMix));
          const gg = Math.round(lerp(pt.g, 212, goldMix));
          const bb = Math.round(lerp(pt.b, 144, goldMix));
          const depthAlpha = pt.isNearCam ? 0.85 : clamp(0.45 + 0.55 * pt.lum, 0, 1);
          const alpha = clamp(fade * depthAlpha, 0, 1);

          if (alpha > 0.02) {
            ctx.fillStyle = `rgba(${rr},${gg},${bb},${alpha.toFixed(3)})`;
            ctx.fillText(ch, pt.x, pt.y);
          }
        } else {
          // Золотая сердцевина медленно приподнимается как самостоятельный объект перед распадом
          if (pt.isCore && pt.age > 0.15) {
            pt.y -= 9.5 * dt;
            pt.x += Math.sin(gTime * 2.2 + pt.seed) * 4.0 * dt;
          }
          const jitter = pt.isCore ? Math.sin(gTime * 14 + pt.seed) * 0.7 : 0;
          const goldMix = clamp(warmT * 1.05, 0, 1);
          const rr = Math.round(lerp(pt.r, 240, goldMix));
          const gg = Math.round(lerp(pt.g, 212, goldMix));
          const bb = Math.round(lerp(pt.b, 144, goldMix));
          ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
          ctx.fillText(pt.ch, pt.x + jitter, pt.y - jitter * 0.6);
        }
        particles[write++] = pt;
      }
      particles.length = write;
      ctx.restore();
    }

    // Акт I: пульс, редкие полосы разрыва, периферийная статика
    let beatClock = 0, beatLub = false, beatDub = false, beatPulse = 0;
    let nextTearTime = 2.6, tearEndTime = -1, tearStrips = [];
    const FRAG_CHARS = ['░', '▒', '·', ':', ';', '/', '\\', '-', '_'];
    const edgeFrags = [];

    function initEdgeFragments() {
      edgeFrags.length = 0;
      const cnt = W < 680 ? 16 : 28;
      for (let i = 0; i < cnt; i++) {
        const side = i % 4;
        const h1 = hash01(i * 19 + 3), h2 = hash01(i * 29 + 7);
        let bx, by;
        if (side === 0) { bx = W * (0.03 + h1 * 0.13); by = H * (0.16 + h2 * 0.68); }
        else if (side === 1) { bx = W * (0.84 + h1 * 0.13); by = H * (0.16 + h2 * 0.68); }
        else if (side === 2) { bx = W * (0.18 + h1 * 0.64); by = H * (0.10 + h2 * 0.10); }
        else { bx = W * (0.18 + h1 * 0.64); by = H * (0.82 + h2 * 0.10); }
        edgeFrags.push({
          bx, by, x: bx, y: by,
          str: FRAG_CHARS[(h1 * 4) | 0] + (h2 > 0.5 ? FRAG_CHARS[(h2 * FRAG_CHARS.length) | 0] : ''),
          phase: h1 * Math.PI * 2,
          alpha: 0.055 + h2 * 0.10,
          beatOnly: i % 3 === 0
        });
      }
    }

    function renderAct1EdgeStatic(gTime, fearAlpha, hushAmt) {
      if (fearAlpha <= 0.01 || hushAmt > 0.92) return;
      ctx.save();
      ctx.font = `400 ${W < 680 ? 10 : 11}px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const activeMul = (1 - hushAmt);

      for (let i = 0; i < edgeFrags.length; i++) {
        const f = edgeFrags[i];
        const flicker = f.beatOnly
          ? beatPulse * 1.35
          : (0.60 + 0.40 * Math.sin(gTime * 3.1 + f.phase) + beatPulse * 0.35);
        const a = clamp(f.alpha * flicker * fearAlpha * activeMul, 0, 0.32);
        if (a < 0.01) continue;
        const glyph = (beatPulse > 0.68 && hash01(i * 17 + frameCount) < 0.16)
          ? FRAG_CHARS[(hash01(i * 31 + frameCount) * FRAG_CHARS.length) | 0] : f.str;
        ctx.fillStyle = `rgba(128,118,122,${a.toFixed(3)})`;
        ctx.fillText(glyph, f.x, f.y);
      }
      ctx.restore();
    }

    function renderDarkVignette(fearAlpha, hushAmt) {
      if (fearAlpha <= 0.01) return;
      const pulseMul = beatPulse * fearAlpha * (1 - hushAmt);
      const innerR = Math.min(W, H) * lerp(0.33, 0.24, pulseMul);
      const outerR = Math.hypot(W, H) * 0.57;
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.5, innerR, W * 0.5, H * 0.5, outerR);
      grad.addColorStop(0, 'rgba(4, 4, 6, 0)');
      grad.addColorStop(0.60, `rgba(22, 5, 9, ${(0.18 * fearAlpha + 0.14 * pulseMul).toFixed(3)})`);
      grad.addColorStop(1, `rgba(0, 0, 0, ${(0.90 * fearAlpha).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    // Едва заметное рассеивание тёплого света в пространстве за цветком
    function renderSubtleSpaceScatter(fearAlpha, hushAmt) {
      if (fearAlpha <= 0.01) return;
      const vis = smoothstep(0.6, 2.6, timeline) * fearAlpha;
      if (vis <= 0.01) return;
      const r = Math.min(W, H) * (0.42 + beatPulse * 0.03 * (1 - hushAmt));
      const g = ctx.createRadialGradient(W * 0.5, H * 0.48, 8, W * 0.5, H * 0.48, r);
      g.addColorStop(0, `rgba(148, 84, 78, ${(0.075 * vis + 0.03 * beatPulse * (1 - hushAmt) * vis).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(74, 34, 44, ${(0.045 * vis).toFixed(3)})`);
      g.addColorStop(1, 'rgba(4, 4, 6, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(W * 0.5 - r, H * 0.48 - r, r * 2, r * 2);
    }

    /* ===================================================================
       АКТ II: ЖИВОЕ ПШЕНИЧНОЕ ПОЛЕ (СОХРАНЕНО БЕЗ СЛОМА)
       =================================================================== */
    let wFontSize = 12, wCellW = 7.5, wCellH = 12.5, horizonY = 440;
    let stars = [], milkyWay = [], moonCells = [], clouds = [], birds = [], heatMirage = [];
    let hillCols = [], mistWisps = [], farCarpet = [], wheatStalks = [], wheatByLayer = [[], [], [], [], [], []];
    let meadowEdge = [], ambientPollen = [], fireflies = [], brushedPollen = [];
    let nextFlockTime = 16.0, nextGustTime = 18.0, activeGust = null;

    const SILHOUETTE_ART = {
      tree:       ['    .    ', '   :*:   ', '  :o*o:  ', '   :o;   ', '    |    ', '    |    '],
      pylon:      ['    ^    ', '  --+--  ', '   /|\\   ', ' --/ \\-- ', '  /   \\  ', ' /     \\ '],
      lighthouse: ['   .*.   ', '   [#]   ', '   | |   ', '   |.|   ', '  /| |\\  ', ' /_| |_\\ '],
      tower:      ['    *    ', '    |    ', '   /|\\   ', '   |=|   ', '  /| |\\  ', ' /_|_|_\\ '],
      dish:       ['   \\ .   ', '    \\*   ', '     )\\  ', '    /|   ', '   / |   ', '  /__|_  ']
    };

    let curSilKey = 'tree', prevSilKey = 'tree', silMorphT = 1.0;

    function buildCrescentMoon() {
      moonCells = [];
      const grid = ['    ..::', '  .:*#%:', ' .:%@*:.', ' :%@*:. ', ' :%@*:. ', ' .:%@*:.', '  .:*#%:', '    ..::'];
      const stepX = wCellW * 0.92, stepY = wCellH * 0.86;
      for (let r = 0; r < grid.length; r++) {
        for (let c = 0; c < grid[r].length; c++) {
          const ch = grid[r][c];
          if (ch === ' ') continue;
          const bright = ch === '@' ? 0.96 : (ch === '%' ? 0.84 : (ch === '#' ? 0.72 : (ch === '*' ? 0.60 : (ch === ':' ? 0.36 : 0.22))));
          moonCells.push({ dx: (c - 4) * stepX, dy: (r - 4) * stepY, ch, bright });
        }
      }
    }

    function buildAct2World() {
      const mobile = W < 680;
      horizonY = H * (mobile ? 0.56 : 0.58);
      buildCrescentMoon();

      stars = [];
      const starN = mobile ? 34 : 68;
      const starGlyphs = ['·', '·', '.', '.', '+', '*'];
      for (let i = 0; i < starN; i++) {
        stars.push({
          x: Math.random() * W, y: H * (0.03 + Math.random() * 0.42),
          ch: starGlyphs[(Math.random() * starGlyphs.length) | 0],
          phase: Math.random() * Math.PI * 2, speed: 0.45 + Math.random() * 1.15,
          baseAlpha: 0.16 + Math.random() * 0.40
        });
      }

      milkyWay = [];
      const mwN = mobile ? 65 : 150;
      const mwChars = ['·', '.', ':', '.'];
      for (let i = 0; i < mwN; i++) {
        const t = Math.random();
        const spread = (Math.random() + Math.random() - 1) * (mobile ? 48 : 88);
        milkyWay.push({
          x: lerp(W * 0.12, W * 0.92, t) + spread * 0.7,
          y: lerp(H * 0.04, H * 0.44, t) - spread * 0.55,
          ch: mwChars[(Math.random() * mwChars.length) | 0],
          alpha: 0.08 + Math.random() * 0.20, phase: Math.random() * 6.28
        });
      }

      clouds = [];
      const cloudPatterns = [['  ..~~--==~~..  ', ' .--~~~~~~~---. '], ['   .~~~===~~..   ', ' ..--~~---..     '], [' ..--==~~--..  ']];
      const cloudN = mobile ? 3 : 6;
      for (let i = 0; i < cloudN; i++) {
        clouds.push({
          x: (i / cloudN) * W + Math.random() * 120, y: H * (0.10 + Math.random() * 0.25),
          speed: 3.4 + Math.random() * 5.2, lines: cloudPatterns[i % cloudPatterns.length], alpha: 0.09 + Math.random() * 0.09
        });
      }

      heatMirage = [];
      for (let i = 0; i < (mobile ? 14 : 28); i++) {
        heatMirage.push({
          x: Math.random() * W, y: horizonY + H * (0.01 + Math.random() * 0.14),
          phase: Math.random() * 6.28, speed: 1.4 + Math.random() * 1.4, str: Math.random() > 0.5 ? '~ ~' : '~~'
        });
      }

      hillCols = [];
      const hStep = mobile ? 10 : 8.5;
      for (let i = 0; i < Math.ceil(W / hStep) + 6; i++) {
        const x = (i - 3) * hStep, nx = x / Math.max(1, W);
        const h1 = Math.sin(nx * Math.PI * 2.1 - 0.6) * H * 0.028;
        const h2 = Math.sin(nx * Math.PI * 4.6 + 1.3) * H * 0.011;
        const rightKnoll = Math.exp(-Math.pow((nx - 0.78) / 0.14, 2)) * H * 0.044;
        const leftKnoll = Math.exp(-Math.pow((nx - 0.18) / 0.18, 2)) * H * 0.025;
        hillCols.push({ x, crestY: horizonY - h1 - h2 - rightKnoll - leftKnoll, depthRows: 4 + ((i * 7) % 3) });
      }

      mistWisps = [];
      const mistPatterns = ['..~~~--~~..', '.--~~~..', '~~~--..~~~', '..--~~--..'];
      for (let i = 0; i < (mobile ? 7 : 13); i++) {
        mistWisps.push({
          x: Math.random() * (W + 180) - 90, y: horizonY + H * (0.015 + Math.random() * 0.055),
          speed: 4.8 + Math.random() * 6.8, text: mistPatterns[i % mistPatterns.length], alpha: 0.08 + Math.random() * 0.08
        });
      }

      farCarpet = [];
      const fcStepX = mobile ? 13 : 10;
      for (let r = 0; r < 4; r++) {
        const ry = horizonY + H * lerp(0.045, 0.105, r / 3);
        for (let c = 0; c < Math.ceil(W / fcStepX) + 4; c++) {
          farCarpet.push({
            x: (c - 2) * fcStepX + (Math.random() - 0.5) * 6, y: ry + (Math.random() - 0.5) * 4,
            phase: Math.random() * Math.PI * 2, rowFrac: r / 3
          });
        }
      }

      wheatStalks = [];
      wheatByLayer = [[], [], [], [], [], []];
      const layerDefs = [
        { layer: 2, spacing: mobile ? 15 : 11, y0: 0.67, y1: 0.75, h0: 0.09, h1: 0.14, ears: 2, sway: 0.55, parallax: 0.25 },
        { layer: 3, spacing: mobile ? 17 : 13, y0: 0.75, y1: 0.84, h0: 0.14, h1: 0.21, ears: 3, sway: 0.80, parallax: 0.48 },
        { layer: 4, spacing: mobile ? 24 : 19, y0: 0.84, y1: 0.94, h0: 0.20, h1: 0.29, ears: 4, sway: 1.02, parallax: 0.76 },
        { layer: 5, spacing: mobile ? 34 : 26, y0: 0.94, y1: 1.07, h0: 0.26, h1: 0.37, ears: 5, sway: 1.24, parallax: 1.00 }
      ];

      for (const def of layerDefs) {
        const cnt = Math.ceil((W + 120) / def.spacing) + 2;
        const list = [];
        for (let i = 0; i < cnt; i++) {
          const x = -60 + i * def.spacing + (Math.random() - 0.5) * def.spacing * 0.72;
          const stalk = {
            layer: def.layer, x,
            baseY: H * lerp(def.y0, def.y1, Math.random()),
            heightPx: H * lerp(def.h0, def.h1, Math.random()),
            earRows: def.ears + (Math.random() > 0.6 ? 1 : 0),
            swayAmp: def.sway * (0.84 + Math.random() * 0.32),
            lean: (Math.random() - 0.44) * 0.16,
            phase: Math.random() * Math.PI * 2,
            parallax: def.parallax,
            leafSide: Math.random() > 0.5 ? 1 : -1,
            leafHeight: 0.32 + Math.random() * 0.26,
            hasSecondLeaf: def.layer === 5 && Math.random() > 0.32,
            variant: (Math.random() * 3) | 0,
            angle: 0, vel: 0, prevAngle: 0, pollenCooldown: 0
          };
          list.push(stalk);
          wheatStalks.push(stalk);
        }
        list.sort((a, b) => a.x - b.x);
        wheatByLayer[def.layer] = list;
      }
      wheatStalks.sort((a, b) => a.baseY - b.baseY);

      meadowEdge = [];
      const mStep = mobile ? 14 : 11;
      for (let i = 0; i < Math.ceil(W / mStep) + 2; i++) {
        const isFlower = Math.random() < 0.22;
        meadowEdge.push({
          x: i * mStep + (Math.random() - 0.5) * 8,
          y: H - 4 - Math.random() * (mobile ? 18 : 26),
          isFlower,
          ch: isFlower ? (Math.random() > 0.45 ? '*' : (Math.random() > 0.5 ? 'o' : '·'))
                       : (Math.random() > 0.5 ? ',' : (Math.random() > 0.5 ? "'" : '/')),
          phase: Math.random() * Math.PI * 2
        });
      }

      ambientPollen = [];
      const pChars = ['.', '·', '*', ','];
      for (let i = 0; i < (mobile ? 28 : 50); i++) {
        ambientPollen.push({
          x: Math.random() * W, y: H * (0.14 + Math.random() * 0.78),
          vx: 7 + Math.random() * 14, vy: -1.6 - Math.random() * 4.0,
          seed: Math.random() * Math.PI * 2, ch: pChars[(Math.random() * pChars.length) | 0],
          bright: 0.34 + Math.random() * 0.56
        });
      }

      fireflies = [];
      for (let i = 0; i < (mobile ? 10 : 18); i++) {
        fireflies.push({
          x: W * (0.08 + Math.random() * 0.84), y: H * (0.55 + Math.random() * 0.30),
          vx: (Math.random() - 0.5) * 16, vy: (Math.random() - 0.5) * 10,
          orbitR: 18 + Math.random() * 48, orbitDir: Math.random() > 0.5 ? 1 : -1,
          phase: Math.random() * Math.PI * 2, freq: 0.7 + Math.random() * 0.9
        });
      }
    }

    function spawnBirdFlock() {
      const fromLeft = Math.random() > 0.35;
      const count = 4 + ((Math.random() * 3) | 0);
      const baseY = horizonY - H * (0.06 + Math.random() * 0.14);
      const dir = fromLeft ? 1 : -1;
      const startX = fromLeft ? -40 : W + 40;
      const spd = (24 + Math.random() * 14) * dir;
      for (let i = 0; i < count; i++) {
        birds.push({
          x: startX - dir * (i * (16 + Math.random() * 10)),
          y: baseY + (i - count * 0.5) * 7 + (Math.random() - 0.5) * 8,
          vx: spd * (0.94 + Math.random() * 0.12),
          phase: Math.random() * Math.PI * 2, flapSpd: 3.4 + Math.random() * 1.1
        });
      }
    }

    function spawnBrushedPollen(x, y, dirX, count) {
      if (brushedPollen.length > 110) return;
      const glyphs = ['·', '.', "'", ',', '*'];
      for (let k = 0; k < (count || 2); k++) {
        brushedPollen.push({
          x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 12,
          vx: dirX * (20 + Math.random() * 34) + (Math.random() - 0.5) * 18,
          vy: -16 - Math.random() * 28,
          age: 0, life: 2.0 + Math.random() * 1.8,
          seed: Math.random() * 6.28, ch: glyphs[(Math.random() * glyphs.length) | 0]
        });
      }
    }

    function sampleGustAtX(x, gTime) {
      if (!activeGust) return 0;
      const elapsed = gTime - activeGust.startTime - activeGust.visualDelay;
      if (elapsed < 0 || elapsed > activeGust.duration) return 0;
      const prog = elapsed / activeGust.duration;
      const frontX = lerp(-W * 0.22, W * 1.26, prog);
      const dist = (x - frontX) / (W * 0.20);
      return Math.exp(-dist * dist) * activeGust.strength * (0.45 + 0.55 * Math.sin(prog * Math.PI)) * (1 - holdAmount * 0.85);
    }

    function renderHorizonSilhouette(dt, gTime, pxShift, calmAlpha) {
      const desired = getActiveHorizonSilhouette();
      if (desired !== curSilKey) { prevSilKey = curSilKey; curSilKey = desired; silMorphT = 0.0; }
      if (silMorphT < 1.0) silMorphT = Math.min(1.0, silMorphT + dt * 2.4);

      const nx = 0.78;
      const sx = W * nx + pxShift * 0.14;
      const h1 = Math.sin(nx * Math.PI * 2.1 - 0.6) * H * 0.028;
      const h2 = Math.sin(nx * Math.PI * 4.6 + 1.3) * H * 0.011;
      const groundY = horizonY - h1 - h2 - H * 0.044;

      const artA = SILHOUETTE_ART[prevSilKey] || SILHOUETTE_ART.tree;
      const artB = SILHOUETTE_ART[curSilKey] || SILHOUETTE_ART.tree;
      const stepX = wCellW * 0.92, stepY = wCellH * 0.74;
      const hr = Math.round(curSky.hillColor[0] * 1.08);
      const hg = Math.round(curSky.hillColor[1] * 1.08);
      const hb = Math.round(curSky.hillColor[2] * 1.08);

      for (let r = 0; r < artB.length; r++) {
        const rowA = artA[r] || '         ', rowB = artB[r] || '         ';
        const y = groundY - (artB.length - 1 - r) * stepY;
        for (let c = 0; c < rowB.length; c++) {
          const chA = rowA[c] || ' ', chB = rowB[c] || ' ';
          const x = sx + (c - 4) * stepX;

          if (silMorphT >= 0.99) {
            if (chB === ' ') continue;
            const isBeacon = (curSilKey === 'lighthouse' && r === 0 && chB === '*') || (curSilKey === 'tower' && r === 0 && chB === '*');
            if (isBeacon) {
              const pulse = 0.45 + 0.55 * Math.sin(gTime * (curSilKey === 'lighthouse' ? 2.1 : 3.6));
              ctx.fillStyle = curSilKey === 'tower'
                ? `rgba(218, 120, 108, ${(pulse * 0.85 * calmAlpha).toFixed(3)})`
                : `rgba(248, 232, 178, ${(pulse * 0.92 * calmAlpha).toFixed(3)})`;
              if (curSilKey === 'lighthouse' && pulse > 0.55) {
                ctx.fillText(Math.sin(gTime * 1.4) > 0 ? '~~' : '--', x + stepX * 2.2, y);
              }
            } else {
              ctx.fillStyle = `rgba(${hr},${hg},${hb},${(0.82 * calmAlpha).toFixed(3)})`;
            }
            ctx.fillText(chB, x, y);
          } else {
            const hash = ((r * 13 + c * 7) % 10) / 10;
            let ch = ' ';
            if (silMorphT < 0.45) ch = chA !== ' ' ? (silMorphT > hash * 0.45 ? '·' : chA) : ' ';
            else {
              const u = (silMorphT - 0.45) / 0.55;
              ch = chB !== ' ' ? (u > hash * 0.75 ? chB : ':') : (chA !== ' ' && u < 0.3 ? '·' : ' ');
            }
            if (ch !== ' ') {
              ctx.fillStyle = `rgba(${hr + 28},${hg + 24},${hb + 18},${(0.68 * calmAlpha).toFixed(3)})`;
              ctx.fillText(ch, x, y);
            }
          }
        }
      }

      if (curSilKey === 'tree' && silMorphT > 0.6) {
        const postX1 = sx - (W < 680 ? 34 : 56);
        const postX2 = postX1 - (W < 680 ? 16 : 22);
        ctx.fillStyle = `rgba(${hr},${hg},${hb},${(0.58 * calmAlpha).toFixed(3)})`;
        ctx.fillText('|', postX1, groundY + 4);
        ctx.fillText('/', postX2, groundY + 7);
        ctx.fillText('—', (postX1 + postX2) * 0.5, groundY + 4);
      }
    }

    function renderAct2Scene(realDt, fieldDt, gTime, fieldTime, calmAlpha, liveWindVal) {
      if (calmAlpha <= 0.005) return;

      ctx.save();
      const parallaxX = -smoothMouseX * (W < 680 ? 8 : 22);
      const riseShift = (1 - easeOutCubic(calmAlpha)) * 74;

      const glowY = horizonY + H * 0.04;
      const hGlow = ctx.createRadialGradient(W * 0.56, glowY, 14, W * 0.56, glowY, Math.max(W * 0.74, H * 0.54));
      const holdDim = 1 - holdAmount * 0.32;
      hGlow.addColorStop(0, `rgba(${curSky.glow[0] | 0},${curSky.glow[1] | 0},${curSky.glow[2] | 0},${(curSky.glow[3] * calmAlpha * holdDim).toFixed(3)})`);
      hGlow.addColorStop(0.45, `rgba(${(curSky.glow[0] * 0.5) | 0},${(curSky.glow[1] * 0.5) | 0},${(curSky.glow[2] * 0.5) | 0},${(curSky.glow[3] * 0.5 * calmAlpha * holdDim).toFixed(3)})`);
      hGlow.addColorStop(1, 'rgba(14, 12, 9, 0)');
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, 0, W, H);

      ctx.font = `400 ${wFontSize}px "JetBrains Mono", "IBM Plex Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const dithStepX = W < 680 ? 18 : 15, dithStepY = 14, dithTop = horizonY - H * 0.14;
      const dr = curSky.dither[0] | 0, dg = curSky.dither[1] | 0, db = curSky.dither[2] | 0;
      for (let y = dithTop; y < horizonY + 8; y += dithStepY) {
        const band = clamp((y - dithTop) / (horizonY + 8 - dithTop), 0, 1);
        const a = band * 0.15 * calmAlpha * holdDim;
        if (a < 0.015) continue;
        ctx.fillStyle = `rgba(${dr},${dg},${db},${a.toFixed(3)})`;
        const ch = band > 0.72 ? ':' : (band > 0.38 ? '.' : '·');
        const rowOffset = (((y / dithStepY) | 0) & 1) ? dithStepX * 0.5 : 0;
        for (let x = rowOffset; x < W; x += dithStepX) {
          if ((((x * 13 + y * 7) | 0) % 3) === 0) ctx.fillText(ch, x, y);
        }
      }

      if (curSky.milkyVis > 0.02) {
        for (let i = 0; i < milkyWay.length; i++) {
          const m = milkyWay[i];
          const a = m.alpha * (0.75 + 0.25 * Math.sin(fieldTime * 0.7 + m.phase)) * curSky.milkyVis * calmAlpha;
          if (a < 0.01) continue;
          ctx.fillStyle = `rgba(216, 224, 242, ${a.toFixed(3)})`;
          ctx.fillText(m.ch, m.x + parallaxX * 0.03, m.y);
        }
      }

      if (curSky.starsVis > 0.02) {
        for (let i = 0; i < stars.length; i++) {
          const st = stars[i];
          const a = st.baseAlpha * (0.68 + 0.32 * Math.sin(fieldTime * st.speed + st.phase)) * curSky.starsVis * calmAlpha;
          if (a < 0.01) continue;
          ctx.fillStyle = `rgba(236, 229, 215, ${a.toFixed(3)})`;
          ctx.fillText(st.ch, st.x + parallaxX * 0.04, st.y);
        }
      }

      if (curSky.moonVis > 0.02) {
        const moonX = W * 0.83 + parallaxX * 0.08, moonY = H * (W < 680 ? 0.16 : 0.19);
        const moonHalo = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, W < 680 ? 52 : 76);
        moonHalo.addColorStop(0, `rgba(239, 224, 185, ${(0.12 * curSky.moonVis * calmAlpha).toFixed(3)})`);
        moonHalo.addColorStop(1, 'rgba(239, 224, 185, 0)');
        ctx.fillStyle = moonHalo;
        ctx.fillRect(moonX - 80, moonY - 80, 160, 160);
        for (let i = 0; i < moonCells.length; i++) {
          const mc = moonCells[i];
          ctx.fillStyle = `rgba(239, 224, 185, ${(mc.bright * 0.84 * curSky.moonVis * calmAlpha).toFixed(3)})`;
          ctx.fillText(mc.ch, moonX + mc.dx, moonY + mc.dy);
        }
      }

      if (curSky.cloudVis > 0.02) {
        for (let i = 0; i < clouds.length; i++) {
          const cl = clouds[i];
          cl.x += cl.speed * fieldDt;
          if (cl.x > W + 115) cl.x = -125;
          ctx.fillStyle = `rgba(222, 208, 182, ${(cl.alpha * curSky.cloudVis * calmAlpha).toFixed(3)})`;
          for (let li = 0; li < cl.lines.length; li++) ctx.fillText(cl.lines[li], cl.x + parallaxX * 0.07, cl.y + li * wCellH * 0.85);
        }
      }

      if (calmAlpha > 0.72 && gTime >= nextFlockTime) {
        spawnBirdFlock();
        nextFlockTime = gTime + 10 + Math.random() * 11;
      }
      let bWrite = 0;
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        b.x += b.vx * fieldDt;
        b.y += Math.sin(fieldTime * 1.4 + b.phase) * 3.5 * fieldDt;
        if (b.x < -80 || b.x > W + 80) continue;
        const flap = Math.sin(fieldTime * b.flapSpd + b.phase);
        ctx.fillStyle = `rgba(198, 178, 140, ${(0.46 * calmAlpha).toFixed(3)})`;
        ctx.fillText(flap > 0.35 ? 'v' : (flap < -0.35 ? '^' : '~'), b.x, b.y);
        birds[bWrite++] = b;
      }
      birds.length = bWrite;

      // Золотые падающие звёзды (метеоры)
      if (meteors.length > 0) {
        let mWrite = 0;
        for (let i = 0; i < meteors.length; i++) {
          const m = meteors[i];
          m.age += realDt;
          if (m.age >= m.life) continue;
          m.x += m.vx * realDt;
          m.y += m.vy * realDt;
          const fade = Math.sin((m.age / m.life) * Math.PI);
          ctx.fillStyle = `rgba(252, 236, 184, ${(fade * 0.95 * calmAlpha).toFixed(3)})`;
          ctx.fillText('*', m.x, m.y);
          for (let t = 1; t <= 5; t++) {
            const tx = m.x - m.vx * 0.014 * t;
            const ty = m.y - m.vy * 0.014 * t;
            ctx.fillStyle = `rgba(238, 206, 134, ${(fade * (1 - t * 0.18) * 0.75 * calmAlpha).toFixed(3)})`;
            ctx.fillText(t < 3 ? '-' : '.', tx, ty);
          }
          meteors[mWrite++] = m;
        }
        meteors.length = mWrite;
      }

      const hillShiftX = parallaxX * 0.14;
      const hR = curSky.hillColor[0] | 0, hG = curSky.hillColor[1] | 0, hB = curSky.hillColor[2] | 0;
      for (let i = 0; i < hillCols.length; i++) {
        const hc = hillCols[i];
        const hx = hc.x + hillShiftX;
        if (hx < -14 || hx > W + 14) continue;
        const cy = hc.crestY + riseShift * 0.25;
        for (let r = 0; r < hc.depthRows; r++) {
          const ch = r === 0 ? ((i & 1) ? '~' : '.') : (r === 1 ? ',' : (r === 2 ? ':' : ';'));
          ctx.fillStyle = `rgba(${hR},${hG},${hB},${((r === 0 ? 0.44 : 0.30) * calmAlpha).toFixed(3)})`;
          ctx.fillText(ch, hx, cy + r * (wCellH * 0.78));
        }
      }
      renderHorizonSilhouette(realDt, gTime, parallaxX, calmAlpha);

      if (curSky.mistVis > 0.02) {
        const mistMove = fieldDt * (1 - holdAmount * 0.95);
        for (let i = 0; i < mistWisps.length; i++) {
          const mw = mistWisps[i];
          mw.x += mw.speed * mistMove;
          if (mw.x > W + 115) mw.x = -115;
          ctx.fillStyle = `rgba(212, 190, 148, ${(mw.alpha * curSky.mistVis * calmAlpha * (1 - holdAmount * 0.3)).toFixed(3)})`;
          ctx.fillText(mw.text, mw.x + parallaxX * 0.18, mw.y + riseShift * 0.35);
        }
      }

      if (curSky.hazeVis > 0.02) {
        for (let i = 0; i < heatMirage.length; i++) {
          const hm = heatMirage[i];
          const shimmer = Math.sin(fieldTime * hm.speed + hm.phase);
          ctx.fillStyle = `rgba(232, 214, 174, ${((0.06 + 0.08 * Math.max(0, shimmer)) * curSky.hazeVis * calmAlpha).toFixed(3)})`;
          ctx.fillText(hm.str, hm.x + shimmer * 6, hm.y - shimmer * 4 + riseShift * 0.3);
        }
      }

      const fcShiftX = parallaxX * 0.20;
      const wtR = curSky.wheatTint[0], wtG = curSky.wheatTint[1], wtB = curSky.wheatTint[2];
      for (let i = 0; i < farCarpet.length; i++) {
        const fc = farCarpet[i];
        const gust = sampleGustAtX(fc.x, gTime);
        const wave = Math.sin(fc.x * 0.0042 - fieldTime * 1.15 + fc.phase * 0.2) * (1 - holdAmount * 0.78) + gust * 1.1;
        const crest = smoothstep(0.25, 1.15, wave);
        const rr = clamp(Math.round(lerp(72, 148, crest) * wtR), 0, 255);
        const gg = clamp(Math.round(lerp(56, 118, crest) * wtG), 0, 255);
        const bb = clamp(Math.round(lerp(30, 66, crest) * wtB), 0, 255);
        ctx.fillStyle = `rgba(${rr},${gg},${bb},${((0.48 + 0.24 * fc.rowFrac) * calmAlpha).toFixed(3)})`;
        ctx.fillText(wave > 0.35 ? "'" : (wave < -0.35 ? '`' : (fc.rowFrac > 0.5 ? ',' : '.')), fc.x + fcShiftX + wave * 2.5, fc.y + riseShift * 0.45);
      }

      // Отражение цветка в пшеничном поле в первые ~3с после перехода
      const echoEnv = smoothstep(8.5, 9.7, timeline) * (1.0 - smoothstep(11.3, 13.5, timeline));

      const handActive = calmAlpha > 0.35 && ptrY > horizonY - 25 && !holdingField;
      const handRad = W < 680 ? 90 : 145;
      const physDt = Math.min(fieldDt, 0.035);

      for (let i = 0; i < wheatStalks.length; i++) wheatStalks[i].prevAngle = wheatStalks[i].angle;

      for (let l = 2; l <= 5; l++) {
        const arr = wheatByLayer[l], len = arr.length;
        const springK = l >= 4 ? 13.5 : 11.0, damping = l >= 4 ? 3.2 : 3.6, coupling = l >= 4 ? 9.5 : 6.0;
        for (let i = 0; i < len; i++) {
          const st = arr[i];
          const sxBase = st.x + parallaxX * st.parallax;
          const baseY = st.baseY + riseShift * (0.45 + 0.55 * st.parallax);
          if (st.pollenCooldown > 0) st.pollenCooldown -= realDt;

          let neighborForce = 0;
          if (i > 0) neighborForce += (arr[i - 1].prevAngle - st.prevAngle);
          if (i < len - 1) neighborForce += (arr[i + 1].prevAngle - st.prevAngle);

          if (handActive) {
            const tipY = baseY - st.heightPx * 0.72;
            const dx = sxBase - ptrX, dy = tipY - ptrY, dist = Math.hypot(dx, dy);
            if (dist < handRad) {
              const inf = 1 - dist / handRad;
              const moveSpd = Math.hypot(ptrVelX, ptrVelY);
              const dir = Math.abs(ptrVelX) > 1.2 ? Math.sign(ptrVelX) : (dx >= 0 ? 1 : -1);
              st.vel += dir * inf * (1.8 + Math.min(moveSpd * 0.085, 3.2)) * physDt * 18;
              if (st.layer >= 3 && moveSpd > 3.0 && st.pollenCooldown <= 0 && hash01(i + frameCount) < 0.28) {
                spawnBrushedPollen(sxBase, tipY, dir, st.layer === 5 ? 3 : 2);
                st.pollenCooldown = 0.65;
              }
            }
          }
          const acc = -springK * st.angle - damping * st.vel + coupling * neighborForce;
          st.vel += acc * physDt;
          st.angle = clamp(st.angle + st.vel * physDt, -1.85, 1.85);
        }
      }

      const brokenGlyphs = ['#', '%', '░', '/', '!', '?'];
      const stalkGlitchActive = gTime < glitchStalkEndTime;
      const shakeGlitchActive = fieldGlitch > 0.06;

      for (let i = 0; i < wheatStalks.length; i++) {
        const st = wheatStalks[i];
        const sxBase = st.x + parallaxX * st.parallax;
        if (sxBase < -64 || sxBase > W + 64) continue;
        const baseY = st.baseY + riseShift * (0.45 + 0.55 * st.parallax);

        const xn = st.x * 0.0036;
        const calmFactor = 1 - holdAmount * 0.84;
        const w1 = Math.sin(xn - fieldTime * 1.16);
        const w2 = 0.46 * Math.sin(xn * 2.1 - fieldTime * 1.84 + 1.1);
        const w3 = 0.22 * Math.sin(st.x * 0.0095 - fieldTime * 0.72 + st.phase);
        const gust = sampleGustAtX(sxBase, gTime);
        const wind = (w1 + w2 + w3 + liveWindVal * 0.25) * calmFactor + gust * 1.85;
        const crest = clamp(smoothstep(0.30, 1.45, wind) + gust * 0.55, 0, 1);

        let petalEchoBend = 0;
        if (echoEnv > 0.01) {
          const dxNorm = (sxBase - W * 0.5) / (W * 0.24);
          if (Math.abs(dxNorm) < 1.35) {
            const bell = Math.exp(-dxNorm * dxNorm * 1.4);
            petalEchoBend = Math.sign(dxNorm) * bell * 0.68 * echoEnv * (0.65 + 0.35 * Math.cos(dxNorm * Math.PI * 2.4));
          }
        }

        if (gust > 0.72 && st.layer >= 4 && st.pollenCooldown <= 0 && hash01(i * 13 + frameCount) < 0.03) {
          spawnBrushedPollen(sxBase, baseY - st.heightPx * 0.88, 1, 1);
          st.pollenCooldown = 1.6;
        }

        const totalBend = (0.26 * calmFactor + wind * 0.39) * st.swayAmp + st.lean + st.angle * 0.88 + petalEchoBend;
        const tipShiftX = totalBend * st.heightPx * 0.42;
        const segs = Math.max(4, Math.round(st.heightPx / wCellH));
        const earStart = Math.max(2, segs - st.earRows);

        const isGlitchedStalk = (stalkGlitchActive && i === glitchStalkIdx)
          || (shakeGlitchActive && (((i * 29 + ((gTime * 35) | 0)) % 19) === 0));

        let stemStyle, leafStyle, earStyle, grainHiStyle, awnStyle;
        if (isGlitchedStalk) {
          stemStyle = leafStyle = `rgba(156, 44, 58, ${(0.88 * calmAlpha).toFixed(3)})`;
          earStyle = grainHiStyle = awnStyle = `rgba(196, 62, 78, ${(0.95 * calmAlpha).toFixed(3)})`;
        } else if (st.layer === 2) {
          stemStyle = `rgba(${clamp((88 * wtR) | 0, 0, 255)},${clamp((70 * wtG) | 0, 0, 255)},${clamp((38 * wtB) | 0, 0, 255)},${(0.68 * calmAlpha).toFixed(3)})`;
          earStyle  = `rgba(${clamp((128 * wtR) | 0, 0, 255)},${clamp((102 * wtG) | 0, 0, 255)},${clamp((54 * wtB) | 0, 0, 255)},${(0.80 * calmAlpha).toFixed(3)})`;
          awnStyle  = `rgba(${clamp((lerp(144, 206, crest) * wtR) | 0, 0, 255)},${clamp((lerp(116, 174, crest) * wtG) | 0, 0, 255)},${clamp((lerp(62, 108, crest) * wtB) | 0, 0, 255)},${(0.84 * calmAlpha).toFixed(3)})`;
        } else if (st.layer === 3) {
          stemStyle = `rgba(${clamp((116 * wtR) | 0, 0, 255)},${clamp((92 * wtG) | 0, 0, 255)},${clamp((48 * wtB) | 0, 0, 255)},${(0.78 * calmAlpha).toFixed(3)})`;
          earStyle  = `rgba(${clamp((166 * wtR) | 0, 0, 255)},${clamp((134 * wtG) | 0, 0, 255)},${clamp((74 * wtB) | 0, 0, 255)},${(0.88 * calmAlpha).toFixed(3)})`;
          awnStyle  = `rgba(${clamp((lerp(178, 232, crest) * wtR) | 0, 0, 255)},${clamp((lerp(146, 206, crest) * wtG) | 0, 0, 255)},${clamp((lerp(82, 144, crest) * wtB) | 0, 0, 255)},${(0.92 * calmAlpha).toFixed(3)})`;
        } else if (st.layer === 4) {
          stemStyle    = `rgba(${clamp((138 * wtR) | 0, 0, 255)},${clamp((110 * wtG) | 0, 0, 255)},${clamp((58 * wtB) | 0, 0, 255)},${(0.86 * calmAlpha).toFixed(3)})`;
          leafStyle    = `rgba(${clamp((124 * wtR) | 0, 0, 255)},${clamp((98 * wtG) | 0, 0, 255)},${clamp((52 * wtB) | 0, 0, 255)},${(0.76 * calmAlpha).toFixed(3)})`;
          earStyle     = `rgba(${clamp((194 * wtR) | 0, 0, 255)},${clamp((160 * wtG) | 0, 0, 255)},${clamp((92 * wtB) | 0, 0, 255)},${(0.95 * calmAlpha).toFixed(3)})`;
          const r = clamp((lerp(206, 242, crest) * wtR) | 0, 0, 255);
          const g = clamp((lerp(174, 224, crest) * wtG) | 0, 0, 255);
          const b = clamp((lerp(106, 178, crest) * wtB) | 0, 0, 255);
          grainHiStyle = `rgba(${r},${g},${b},${(0.96 * calmAlpha).toFixed(3)})`;
          awnStyle     = `rgba(${r},${g},${b},${(0.92 * calmAlpha).toFixed(3)})`;
        } else {
          stemStyle    = `rgba(${clamp((154 * wtR) | 0, 0, 255)},${clamp((124 * wtG) | 0, 0, 255)},${clamp((68 * wtB) | 0, 0, 255)},${(0.92 * calmAlpha).toFixed(3)})`;
          leafStyle    = `rgba(${clamp((138 * wtR) | 0, 0, 255)},${clamp((110 * wtG) | 0, 0, 255)},${clamp((60 * wtB) | 0, 0, 255)},${(0.82 * calmAlpha).toFixed(3)})`;
          earStyle     = `rgba(${clamp((209 * wtR) | 0, 0, 255)},${clamp((176 * wtG) | 0, 0, 255)},${clamp((108 * wtB) | 0, 0, 255)},${(0.98 * calmAlpha).toFixed(3)})`;
          const r = clamp((lerp(218, 246, crest) * wtR) | 0, 0, 255);
          const g = clamp((lerp(188, 234, crest) * wtG) | 0, 0, 255);
          const b = clamp((lerp(122, 194, crest) * wtB) | 0, 0, 255);
          grainHiStyle = `rgba(${r},${g},${b},${(0.99 * calmAlpha).toFixed(3)})`;
          awnStyle     = `rgba(${r},${g},${b},${(0.95 * calmAlpha).toFixed(3)})`;
        }

        const leafSeg1 = Math.max(1, Math.floor(earStart * st.leafHeight));
        const leafSeg2 = Math.max(2, Math.floor(earStart * (st.leafHeight + 0.28)));
        const jitterX = isGlitchedStalk ? (hash01(i + frameCount) - 0.5) * 6 : 0;

        for (let s = 0; s <= segs; s++) {
          const frac = s / segs, curve = frac * frac;
          const sx = sxBase + tipShiftX * curve + jitterX;
          const sy = baseY - frac * st.heightPx + Math.abs(totalBend) * curve * st.heightPx * 0.085;
          if (sy < -22 || sy > H + 22) continue;

          const slope = (2 * frac * tipShiftX) / (st.heightPx + 1);
          if (isGlitchedStalk) {
            ctx.fillStyle = s >= earStart ? earStyle : stemStyle;
            ctx.fillText(brokenGlyphs[(s * 7 + i + ((gTime * 60) | 0)) % brokenGlyphs.length], sx, sy);
            continue;
          }

          if (s < earStart) {
            ctx.fillStyle = stemStyle;
            ctx.fillText(slope > 0.34 ? ')' : (slope > 0.18 ? '/' : (slope < -0.34 ? '(' : (slope < -0.18 ? '\\' : '|'))), sx, sy);
            if (st.layer >= 4 && s === leafSeg1) {
              ctx.fillStyle = leafStyle;
              const dir = st.leafSide;
              ctx.fillText(dir > 0 ? '/' : '\\', sx + dir * wCellW * 0.85, sy - 2);
              ctx.fillText('~', sx + dir * wCellW * 1.65, sy - 1);
              if (st.layer === 5) ctx.fillText(dir > 0 ? ',' : '`', sx + dir * wCellW * 2.35, sy + 2);
            }
            if (st.hasSecondLeaf && s === leafSeg2 && leafSeg2 < earStart) {
              ctx.fillStyle = leafStyle;
              const dir = -st.leafSide;
              ctx.fillText(dir > 0 ? '/' : '\\', sx + dir * wCellW * 0.8, sy - 2);
              ctx.fillText(dir > 0 ? '~' : ',', sx + dir * wCellW * 1.5, sy);
            }
          } else {
            const ep = s - earStart, isTip = s === segs, isUpper = s === segs - 1;
            if (isTip) {
              ctx.fillStyle = awnStyle;
              ctx.fillText(slope > 0.18 ? "'" : (slope < -0.18 ? '`' : '|'), sx + slope * 3, sy - 2);
              if (st.layer >= 4) {
                ctx.fillText("'", sx - wCellW * 0.52 + slope * 2, sy);
                ctx.fillText(',', sx + wCellW * 0.56 + slope * 2, sy - 1);
                if (st.layer === 5) ctx.fillText('`', sx + slope * 4, sy - wCellH * 0.72);
              }
            } else if (st.layer === 5) {
              ctx.fillStyle = crest > 0.45 ? grainHiStyle : earStyle;
              ctx.fillText(isUpper ? '"' : (ep % 2 === 0 ? '8' : (st.variant === 0 ? '%' : ';')), sx, sy);
              ctx.fillStyle = earStyle;
              ctx.fillText(ep % 2 ? '(' : ':', sx - wCellW * 0.72, sy);
              ctx.fillText(ep % 2 ? ')' : ';', sx + wCellW * 0.72, sy);
              if (ep > 0) { ctx.fillStyle = awnStyle; ctx.fillText(slope >= 0 ? "'" : '`', sx + wCellW * 1.25, sy - 3); }
            } else if (st.layer === 4) {
              ctx.fillStyle = crest > 0.42 ? grainHiStyle : earStyle;
              ctx.fillText(isUpper ? '*' : (ep % 2 ? ';' : ':'), sx, sy);
              ctx.fillStyle = earStyle;
              ctx.fillText(ep % 2 ? '(' : ',', sx - wCellW * 0.64, sy);
              ctx.fillText(ep % 2 ? ')' : "'", sx + wCellW * 0.64, sy);
            } else if (st.layer === 3) {
              ctx.fillStyle = isUpper ? awnStyle : earStyle;
              ctx.fillText(isUpper ? '*' : (ep % 2 ? ';' : ':'), sx, sy);
              if (!isUpper) ctx.fillText(slope >= 0 ? ',' : "'", sx + wCellW * 0.54, sy);
            } else {
              ctx.fillStyle = isUpper ? awnStyle : earStyle;
              ctx.fillText(isUpper ? (crest > 0.5 ? '*' : "'") : ':', sx, sy);
            }
          }
        }
      }

      const edgeShiftX = parallaxX * 1.08;
      for (let i = 0; i < meadowEdge.length; i++) {
        const m = meadowEdge[i];
        const sway = Math.sin(fieldTime * 1.7 + m.phase) * 2.2 * (1 - holdAmount * 0.75);
        const a = (m.isFlower ? 0.64 : 0.44) * calmAlpha;
        ctx.fillStyle = m.isFlower
          ? `rgba(235, 222, 188, ${a.toFixed(3)})`
          : `rgba(${clamp((110 * wtR) | 0, 0, 255)},${clamp((88 * wtG) | 0, 0, 255)},${clamp((48 * wtB) | 0, 0, 255)},${a.toFixed(3)})`;
        ctx.fillText(m.ch, m.x + edgeShiftX + sway, m.y + riseShift * 0.9);
      }

      for (let i = 0; i < ambientPollen.length; i++) {
        const gp = ambientPollen[i];
        if (holdAmount > 0.12 && ptrX > -5000) {
          const dx = ptrX - gp.x, dy = ptrY - gp.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 220 && dist > 14) {
            const pull = (1 - dist / 220) * holdAmount * 48;
            gp.x += ((dx / dist) * pull - (dy / dist) * pull * 0.65) * realDt;
            gp.y += ((dy / dist) * pull + (dx / dist) * pull * 0.65) * realDt;
          }
        }
        gp.x += (gp.vx + liveWindVal * 6 + sampleGustAtX(gp.x, gTime) * 34 + Math.sin(fieldTime * 0.65 + gp.seed) * 4) * fieldDt;
        gp.y += (gp.vy + Math.cos(fieldTime * 0.72 + gp.seed) * 3.2) * fieldDt;
        if (gp.x > W + 18) gp.x = -18;
        if (gp.y < -18) { gp.y = H * 0.92; gp.x = hash01(i + frameCount) * W; }
        const a = gp.bright * (0.45 + 0.55 * Math.sin(gTime * 1.15 + gp.seed)) * calmAlpha * 0.66;
        ctx.fillStyle = `rgba(239, 224, 185, ${a.toFixed(3)})`;
        ctx.fillText(gp.ch, gp.x, gp.y);
      }

      let bpWrite = 0;
      for (let i = 0; i < brushedPollen.length; i++) {
        const bp = brushedPollen[i];
        bp.age += fieldDt;
        if (bp.age >= bp.life) continue;
        bp.x += (bp.vx + Math.sin(bp.age * 2.8 + bp.seed) * 14) * fieldDt;
        bp.y += (bp.vy + Math.cos(bp.age * 2.2 + bp.seed) * 8) * fieldDt;
        bp.vx *= Math.pow(0.97, fieldDt * 60);
        ctx.fillStyle = `rgba(244, 228, 182, ${(Math.sin((bp.age / bp.life) * Math.PI) * 0.80 * calmAlpha).toFixed(3)})`;
        ctx.fillText(bp.ch, bp.x, bp.y);
        brushedPollen[bpWrite++] = bp;
      }
      brushedPollen.length = bpWrite;

      const effFireflyVis = clamp(curSky.fireflyVis + holdAmount * 0.55, 0, 1);
      if (effFireflyVis > 0.02) {
        for (let i = 0; i < fireflies.length; i++) {
          const ff = fireflies[i];
          if (holdAmount > 0.04 && ptrX > -5000) {
            const ang = gTime * 0.65 * ff.orbitDir + ff.phase;
            const tx = ptrX + Math.cos(ang) * ff.orbitR;
            const ty = ptrY + Math.sin(ang) * (ff.orbitR * 0.72);
            ff.vx += (tx - ff.x) * 2.8 * holdAmount * realDt;
            ff.vy += (ty - ff.y) * 2.8 * holdAmount * realDt;
            const damp = Math.pow(0.91, realDt * 60);
            ff.vx *= damp; ff.vy *= damp;
            ff.x += ff.vx * realDt; ff.y += ff.vy * realDt;
          } else {
            ff.x += (ff.vx + Math.sin(fieldTime * 0.6 + ff.phase) * 10) * fieldDt;
            ff.y += (ff.vy + Math.cos(fieldTime * 0.75 + ff.phase) * 7) * fieldDt;
            if (ff.x < 20) ff.vx = Math.abs(ff.vx);
            if (ff.x > W - 20) ff.vx = -Math.abs(ff.vx);
            if (ff.y < horizonY - 10) ff.vy = Math.abs(ff.vy);
            if (ff.y > H * 0.88) ff.vy = -Math.abs(ff.vy);
          }
          const pulse = Math.pow(0.5 + 0.5 * Math.sin(gTime * ff.freq + ff.phase), 2.1);
          const a = (0.16 + 0.78 * Math.max(pulse, holdAmount * 0.55)) * effFireflyVis * calmAlpha;
          if (a > 0.14) {
            const fg = ctx.createRadialGradient(ff.x, ff.y, 0.5, ff.x, ff.y, 12 + holdAmount * 5);
            fg.addColorStop(0, `rgba(246, 224, 152, ${(a * 0.45).toFixed(3)})`);
            fg.addColorStop(1, 'rgba(246, 224, 152, 0)');
            ctx.fillStyle = fg;
            ctx.fillRect(ff.x - 18, ff.y - 18, 36, 36);
          }
          ctx.fillStyle = `rgba(248, 236, 184, ${a.toFixed(3)})`;
          ctx.fillText(pulse > 0.58 || holdAmount > 0.5 ? '*' : '·', ff.x, ff.y);
        }
      }

      if (holdAmount > 0.02) {
        const calmVign = ctx.createRadialGradient(
          ptrX > -5000 ? ptrX : W * 0.5,
          ptrY > -5000 ? ptrY : H * 0.6,
          60, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.62
        );
        calmVign.addColorStop(0, 'rgba(4, 4, 6, 0)');
        calmVign.addColorStop(1, `rgba(4, 4, 6, ${(0.34 * holdAmount * calmAlpha).toFixed(3)})`);
        ctx.fillStyle = calmVign;
        ctx.fillRect(0, 0, W, H);

        if (ptrX > -5000) {
          const calmR = 44 + holdAmount * 24;
          const cGlow = ctx.createRadialGradient(ptrX, ptrY, 2, ptrX, ptrY, calmR);
          cGlow.addColorStop(0, `rgba(244, 224, 168, ${(0.18 * holdAmount * calmAlpha).toFixed(3)})`);
          cGlow.addColorStop(1, 'rgba(244, 224, 168, 0)');
          ctx.fillStyle = cGlow;
          ctx.fillRect(ptrX - calmR, ptrY - calmR, calmR * 2, calmR * 2);
          ctx.fillStyle = `rgba(248, 236, 196, ${(0.65 * holdAmount * calmAlpha).toFixed(3)})`;
          ctx.fillText('·', ptrX, ptrY);
        }
      }

      if (fieldGlitch > 0.05) {
        ctx.fillStyle = `rgba(164, 44, 60, ${(0.16 * fieldGlitch).toFixed(3)})`;
        for (let b = 0; b < fieldTearStrips.length; b++) ctx.fillRect(0, fieldTearStrips[b].y0, W, fieldTearStrips[b].h);
      }

      ctx.restore();
    }

    /* ===================================================================
       3D Z-БУФЕРНЫЙ ЦВЕТОК + НЕЗАВИСИМАЯ ФИЗИКА ЛЕПЕСТКОВ + КАМЕРА +
       ОТДЕЛЯЮЩИЙСЯ 3D-ЛЕПЕСТОК ПЕРЕД КАМЕРОЙ
       =================================================================== */
    function updateCamera(rx, ry, rz) {
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);
      const cz = Math.cos(rz), sz = Math.sin(rz);
      m00 = cz * cy - sz * sx * sy; m01 = -sz * cx; m02 = cz * sy + sz * sx * cy;
      m10 = sz * cy + cz * sx * sy; m11 = cz * cx;  m12 = sz * sy - cz * sx * cy;
      m20 = -cx * sy;               m21 = sx;       m22 = cx * cy;
    }

    function plot3D(wx, wy, wz, nx, ny, nz, ao, matType, glowBoost) {
      const cx = m00 * wx + m01 * wy + m02 * wz;
      const cy = m10 * wx + m11 * wy + m12 * wz;
      const cz = m20 * wx + m21 * wy + m22 * wz;
      const denom = camDist - cz;
      if (denom <= 0.35) return;

      const invD = fFocal / denom;
      const col = ((fHalfW + cx * invD) / fCellW) | 0;
      const row = ((fHalfH - cy * invD) / fCellH) | 0;
      if (col < 0 || col >= fCols || row < 0 || row >= fRows) return;

      const idx = row * fCols + col;
      if (cz <= zBuf[idx]) return;

      let cnx = m00 * nx + m01 * ny + m02 * nz;
      let cny = m10 * nx + m11 * ny + m12 * nz;
      let cnz = m20 * nx + m21 * ny + m22 * nz;

      const vLen = Math.hypot(-cx, -cy, denom) || 1;
      const vx = -cx / vLen, vy = -cy / vLen, vz = denom / vLen;
      let ndotv = cnx * vx + cny * vy + cnz * vz;
      let backMul = 1.0;
      if (ndotv < 0) { cnx = -cnx; cny = -cny; cnz = -cnz; ndotv = -ndotv; backMul = 0.80; }

      const diff1 = Math.max(0, (cnx * L1X + cny * L1Y + cnz * L1Z + 0.14) / 1.14);
      const diff2 = Math.max(0, cnx * L2X + cny * L2Y + cnz * L2Z) * 0.22;
      // Тонкий контровой свет
      const backRim = Math.max(0, cnx * L3X + cny * L3Y + cnz * L3Z) * Math.pow(Math.max(0, 1 - ndotv), 1.6) * 0.30;

      const hx = L1X + vx, hy = L1Y + vy, hz = L1Z + vz;
      const hl = Math.hypot(hx, hy, hz) || 1;
      const ndoth = Math.max(0, (cnx * hx + cny * hy + cnz * hz) / hl);
      const spec = Math.pow(ndoth, 13) * 0.36;
      const rim = Math.pow(Math.max(0, 1 - ndotv), 2.1) * 0.56;
      const depthFog = 0.36 + 0.64 * clamp((cz + 1.4) / 2.7, 0, 1);

      let lum = (0.08 + diff1 * 0.70 + diff2 + spec + rim + backRim + glowBoost) * ao * depthFog * backMul;
      lum = clamp(Math.pow(clamp(lum, 0, 1), 0.92), 0.05, 1.0);

      zBuf[idx] = cz;
      lumBuf[idx] = lum;
      // mat 4 = тонкое жемчужно-серебристое отражение на лепестке
      if (matType === 0) {
        matBuf[idx] = (spec > 0.17 || backRim > 0.16) ? 4 : (rim > 0.21 ? 1 : 0);
      } else {
        matBuf[idx] = matType;
      }
    }

    function renderPetal(layer, li, pIdx, lBloomBase, scale, petalClock, glowBoost, mobile, angleReveal) {
      const nu = mobile ? Math.max(16, (layer.nu * 0.78) | 0) : layer.nu;
      const nv = mobile ? Math.max(12, (layer.nv * 0.78) | 0) : layer.nv;

      const phys = PETAL_PHYS[li][pIdx];
      // Независимое освобождение от напряжения (органическая кривая без синхронности)
      const shifted = clamp((lBloomBase + phys.releaseShift) / (1 + Math.abs(phys.releaseShift)), 0, 1);
      const released = Math.pow(shifted, phys.tensionPower);
      const lBloom = clamp(lerp(released, smoothstep(0, 1, shifted), 0.45), 0, 1);

      // Независимые микро-колебания каждого лепестка
      const microOsc = Math.sin(petalClock * phys.freq + phys.phase);
      const microOsc2 = Math.cos(petalClock * (phys.freq * 0.68) + phys.phase * 1.4);

      const b0r = lerp(layer.bud[0][0], layer.open[0][0], lBloom);
      const b0z = lerp(layer.bud[0][1], layer.open[0][1], lBloom);
      const b1r = lerp(layer.bud[1][0], layer.open[1][0], lBloom);
      const b1z = lerp(layer.bud[1][1], layer.open[1][1], lBloom);
      const b2r = lerp(layer.bud[2][0], layer.open[2][0], lBloom);
      const b2z = lerp(layer.bud[2][1], layer.open[2][1], lBloom) + microOsc * phys.flutterAmp * lBloom;
      const b3r = lerp(layer.bud[3][0], layer.open[3][0], lBloom) + microOsc2 * phys.flutterAmp * 0.7 * lBloom;
      const b3z = lerp(layer.bud[3][1], layer.open[3][1], lBloom) + microOsc * phys.flutterAmp * 1.4 * lBloom;

      const spin = (1 - lBloom) * 0.58;
      const az = layer.azOffset + (pIdx / layer.count) * Math.PI * 2 + spin + microOsc2 * 0.022;
      const cosA = Math.cos(az), sinA = Math.sin(az);
      const pSeed = pIdx * 2.17 + layer.azOffset * 3.9;
      const cupBase = layer.cupDepth * (0.60 + 0.40 * lBloom);
      const maxW = layer.width * (0.54 + 0.46 * lBloom);

      for (let iu = 0; iu < nu; iu++) {
        const u = iu / (nu - 1), om = 1 - u, om2 = om * om, u2 = u * u;
        const rSpine = om2 * om * b0r + 3 * om2 * u * b1r + 3 * om * u2 * b2r + u2 * u * b3r;
        const zSpine = om2 * om * b0z + 3 * om2 * u * b1z + 3 * om * u2 * b2z + u2 * u * b3z;
        const drdu = 3 * om2 * (b1r - b0r) + 6 * om * u * (b2r - b1r) + 3 * u2 * (b3r - b2r);
        const dzdu = 3 * om2 * (b1z - b0z) + 6 * om * u * (b2z - b1z) + 3 * u2 * (b3z - b2z);
        const tl = Math.hypot(drdu, dzdu) || 1;
        const inR = -dzdu / tl, inZ = drdu / tl;

        const sinUPi = Math.sin(u * Math.PI);
        const halfW = Math.pow(Math.max(0, sinUPi), 0.68) * (0.48 + 0.52 * Math.sin(u * Math.PI * 0.86)) * maxW;
        const ruffleAmp = smoothstep(0.54, 1.0, u) * layer.ruffle * lBloom;
        const cupU = cupBase * sinUPi;
        const rowOff = iu * nv;

        for (let iv = 0; iv < nv; iv++) {
          const v = (iv / (nv - 1)) * 2 - 1, v2 = v * v;
          // Дополнительный тонкий рельеф прожилок, проявляющийся при изменении угла камеры
          const microVein = angleReveal * 0.011 * sinUPi * Math.cos(v * 11.0 + u * 2.5);
          const organicDef = phys.deformAmp * sinUPi * Math.sin(u * 3.8 + petalClock * 0.9 + phys.phase) * v;
          const disp = cupU * v2
                     - (1 - Math.min(1, Math.abs(v) * 4.2)) * 0.016 * sinUPi
                     + ruffleAmp * v2 * Math.sin(v * 5.0 + u * 4.2 + pSeed)
                     + microVein + organicDef;

          const rPos = (rSpine + inR * disp) * scale;
          const zPos = (zSpine + inZ * disp) * scale;
          const lat = (v * halfW) * scale;
          const idx = rowOff + iv;
          sX[idx] = rPos * cosA - lat * sinA;
          sY[idx] = rPos * sinA + lat * cosA;
          sZ[idx] = zPos;
        }
      }

      for (let iu = 0; iu < nu; iu++) {
        const u = iu / (nu - 1);
        // Мягкие тени от перекрывающихся слоёв у основания
        const ao = (0.20 + 0.80 * smoothstep(0.0, 0.58, u)) * layer.aoBias;
        const pOff = (iu > 0 ? iu - 1 : 0) * nv;
        const nOff = (iu < nu - 1 ? iu + 1 : nu - 1) * nv;
        const rowOff = iu * nv;

        for (let iv = 0; iv < nv; iv++) {
          const ivP = iv > 0 ? iv - 1 : 0, ivN = iv < nv - 1 ? iv + 1 : nv - 1, idx = rowOff + iv;
          const dux = sX[nOff + iv] - sX[pOff + iv], duy = sY[nOff + iv] - sY[pOff + iv], duz = sZ[nOff + iv] - sZ[pOff + iv];
          const dvx = sX[rowOff + ivN] - sX[rowOff + ivP], dvy = sY[rowOff + ivN] - sY[rowOff + ivP], dvz = sZ[rowOff + ivN] - sZ[rowOff + ivP];
          const nx = duy * dvz - duz * dvy, ny = duz * dvx - dux * dvz, nz = dux * dvy - duy * dvx;
          const nl = Math.hypot(nx, ny, nz);
          if (nl < 1e-6) continue;
          plot3D(sX[idx], sY[idx], sZ[idx], nx / nl, ny / nl, nz / nl, ao, 0, glowBoost);
        }
      }
    }

    // --- УНИКАЛЬНАЯ СЦЕНА: 3D-ЛЕПЕСТОК ОТДЕЛЯЕТСЯ, ПРИБЛИЖАЕТСЯ К КАМЕРЕ И ПРОХОДИТ МИМО ---
    function renderDetachedHeroPetal(fearAlpha, hushAmt) {
      if (prefersReducedMotion || fearAlpha <= 0.02 || timeline < T_HERO_DETACH || timeline > T_HERO_END) {
        return { airProx: 0, airPan: 0 };
      }

      if (!heroDetachedFired) {
        heroDetachedFired = true;
        audioEngine.triggerPetalDetach();
      }

      const prog = clamp((timeline - T_HERO_DETACH) / (T_HERO_END - T_HERO_DETACH), 0, 1);
      const ease = easeInOutCubic(prog);

      const layer = PETAL_LAYERS[HERO_LAYER_IDX];
      const baseAz = layer.azOffset + (HERO_PETAL_IDX / layer.count) * Math.PI * 2;
      const cosB = Math.cos(baseAz), sinB = Math.sin(baseAz);

      // 3D-траектория в пространстве камеры:
      // стартует у внешнего края цветка -> мягко разворачивается -> подходит близко к камере -> уходит вправо
      const worldX = lerp(0.55 * cosB, 1.38, ease) + Math.sin(prog * Math.PI) * 0.22;
      const worldY = lerp(0.55 * sinB - 0.08, -0.32, ease) + Math.sin(prog * Math.PI * 1.35) * 0.16;
      const worldZ = lerp(0.28, camDist - 0.62, Math.pow(prog, 0.85));

      // Трёхмерное вращение лепестка (разворачивается плоскостью к зрителю, ловя жемчужный свет по кромке)
      const tumbleX = 0.25 + prog * 1.45;
      const tumbleY = -0.35 + prog * 2.15;
      const tumbleZ = baseAz + prog * 0.85;
      const cxT = Math.cos(tumbleX), sxT = Math.sin(tumbleX);
      const cyT = Math.cos(tumbleY), syT = Math.sin(tumbleY);
      const czT = Math.cos(tumbleZ), szT = Math.sin(tumbleZ);

      const r00 = czT * cyT - szT * sxT * syT, r01 = -szT * cxT, r02 = czT * syT + szT * sxT * cyT;
      const r10 = szT * cyT + czT * sxT * syT, r11 = czT * cxT,  r12 = szT * syT - czT * sxT * cyT;
      const r20 = -cxT * syT,                  r21 = sxT,        r22 = cxT * cyT;

      // Строим изогнутую 3D-поверхность того же лепестка (центрированную в локальной точке)
      const b0r = 0.0,  b0z = -0.18;
      const b1r = 0.44, b1z = -0.20;
      const b2r = 0.94, b2z = 0.08;
      const b3r = 1.12, b3z = 0.26;
      const maxW = 0.50, cupBase = 0.22;

      for (let iu = 0; iu < HP_NU; iu++) {
        const u = iu / (HP_NU - 1), om = 1 - u, om2 = om * om, u2 = u * u;
        const rSp = om2 * om * b0r + 3 * om2 * u * b1r + 3 * om * u2 * b2r + u2 * u * b3r - 0.52;
        const zSp = om2 * om * b0z + 3 * om2 * u * b1z + 3 * om * u2 * b2z + u2 * u * b3z;
        const drdu = 3 * om2 * (b1r - b0r) + 6 * om * u * (b2r - b1r) + 3 * u2 * (b3r - b2r);
        const dzdu = 3 * om2 * (b1z - b0z) + 6 * om * u * (b2z - b1z) + 3 * u2 * (b3z - b2z);
        const tl = Math.hypot(drdu, dzdu) || 1;
        const inR = -dzdu / tl, inZ = drdu / tl;

        const sinUPi = Math.sin(u * Math.PI);
        const halfW = Math.pow(Math.max(0, sinUPi), 0.68) * (0.48 + 0.52 * Math.sin(u * Math.PI * 0.86)) * maxW;
        const cupU = cupBase * sinUPi;
        const rowOff = iu * HP_NV;

        for (let iv = 0; iv < HP_NV; iv++) {
          const v = (iv / (HP_NV - 1)) * 2 - 1, v2 = v * v;
          const disp = cupU * v2 + Math.sin(v * 4.5 + u * 3.5) * 0.025 * u;
          const lx = rSp + inR * disp;
          const ly = v * halfW;
          const lz = zSp + inZ * disp;

          // Вращение в пространстве и перенос в точку траектории
          const idx = rowOff + iv;
          hpX[idx] = r00 * lx + r01 * ly + r02 * lz + worldX;
          hpY[idx] = r10 * lx + r11 * ly + r12 * lz + worldY;
          hpZ[idx] = r20 * lx + r21 * ly + r22 * lz + worldZ;
        }
      }

      // Растворение лепестка в облачко пыльцы на выходе (prog > 0.72)
      const dissolveCut = prog > 0.70 ? smoothstep(0.70, 0.98, prog) : 0;
      const petalFade = (1 - smoothstep(0.76, 1.0, prog)) * fearAlpha;

      // Проекция в экранные координаты (динамический размер ASCII-глифа растёт при приближении к камере!)
      const denomCenter = Math.max(0.45, camDist - worldZ);
      const centerSX = W * 0.5 + (worldX * fFocal) / denomCenter;
      const centerSY = H * 0.5 - (worldY * fFocal) / denomCenter;

      if (dissolveCut > 0.05 && dissolveCut < 0.95 && heroPollenSpawned < 55) {
        spawnHeroPetalPollen(centerSX, centerSY, 130, -25, 3);
      }

      if (petalFade > 0.02) {
        const proximity = clamp((worldZ - 0.3) / (camDist - 0.9), 0, 1);
        const glyphSize = Math.round(lerp(fFontSize, fFontSize * 1.45, proximity));
        ctx.save();
        ctx.font = `500 ${glyphSize}px "JetBrains Mono", "IBM Plex Mono", Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const strideU = W < 680 ? 2 : 1;
        for (let iu = 0; iu < HP_NU; iu += strideU) {
          const u = iu / (HP_NU - 1);
          if (dissolveCut > 0 && u > (1 - dissolveCut * 1.08)) continue;

          const pOff = (iu > 0 ? iu - 1 : 0) * HP_NV;
          const nOff = (iu < HP_NU - 1 ? iu + 1 : HP_NU - 1) * HP_NV;
          const rowOff = iu * HP_NV;

          for (let iv = 0; iv < HP_NV; iv++) {
            const ivP = iv > 0 ? iv - 1 : 0, ivN = iv < HP_NV - 1 ? iv + 1 : HP_NV - 1;
            const idx = rowOff + iv;
            const px3 = hpX[idx], py3 = hpY[idx], pz3 = hpZ[idx];
            const denom = camDist - pz3;
            if (denom <= 0.32) continue;

            const sx = W * 0.5 + (px3 * fFocal) / denom;
            const sy = H * 0.5 - (py3 * fFocal) / denom;
            if (sx < -24 || sx > W + 24 || sy < -24 || sy > H + 24) continue;

            const dux = hpX[nOff + iv] - hpX[pOff + iv], duy = hpY[nOff + iv] - hpY[pOff + iv], duz = hpZ[nOff + iv] - hpZ[pOff + iv];
            const dvx = hpX[rowOff + ivN] - hpX[rowOff + ivP], dvy = hpY[rowOff + ivN] - hpY[rowOff + ivP], dvz = hpZ[rowOff + ivN] - hpZ[rowOff + ivP];
            let nx = duy * dvz - duz * dvy, ny = duz * dvx - dux * dvz, nz = dux * dvy - duy * dvx;
            const nl = Math.hypot(nx, ny, nz);
            if (nl < 1e-6) continue;
            nx /= nl; ny /= nl; nz /= nl;

            const vLen = Math.hypot(-px3, -py3, denom) || 1;
            const vx = -px3 / vLen, vy = -py3 / vLen, vz = denom / vLen;
            let ndotv = nx * vx + ny * vy + nz * vz;
            if (ndotv < 0) { nx = -nx; ny = -ny; nz = -nz; ndotv = -ndotv; }

            const diff = Math.max(0, (nx * L1X + ny * L1Y + nz * L1Z + 0.16) / 1.16);
            const rim = Math.pow(Math.max(0, 1 - ndotv), 1.8) * 0.72;
            const isEdge = (iv === 0 || iv === HP_NV - 1 || iu === HP_NU - 1);
            const lum = clamp(0.14 + diff * 0.62 + rim + (isEdge ? 0.22 : 0), 0.12, 1.0);

            const cIdx = Math.min(RAMP_LEN - 1, Math.max(1, (lum * (RAMP_LEN - 1) + 0.5) | 0));
            const lutIdx = Math.min(LUT_N - 1, Math.max(0, (lum * (LUT_N - 1)) | 0)) * 3;
            const lut = (rim > 0.26 || isEdge) ? LUT_PEARL : LUT_PETAL;

            ctx.fillStyle = `rgba(${lut[lutIdx]},${lut[lutIdx + 1]},${lut[lutIdx + 2]},${(petalFade * (0.72 + 0.28 * lum)).toFixed(3)})`;
            ctx.fillText(RAMP[cIdx], sx, sy);
          }
        }
        ctx.restore();
      }

      const airProx = Math.sin(prog * Math.PI) * (1 - hushAmt);
      const airPan = clamp((centerSX / Math.max(1, W)) * 2 - 1, -0.85, 0.85);
      return { airProx, airPan };
    }

    // 3D-орбитальные пылинки вокруг сердцевины
    function renderCoreOrbiters(gTime, fearAlpha, hushAmt) {
      if (fearAlpha <= 0.02 || timeline < 1.6 || flowerReleased) return;
      const vis = smoothstep(1.6, 3.1, timeline) * fearAlpha;
      const orbTime = gTime * (1 - hushAmt * 0.92);

      ctx.save();
      ctx.font = `400 ${W < 680 ? 10 : 11}px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < coreOrbiters.length; i++) {
        const o = coreOrbiters[i];
        const ang = o.az0 + orbTime * o.speed;
        const r = o.baseR * (1.0 - 0.08 * beatPulse * (1 - hushAmt));
        const wx = Math.cos(ang) * r;
        const wy = Math.sin(ang) * r * Math.cos(o.incl);
        const wz = Math.sin(ang) * r * Math.sin(o.incl) + o.zOff;

        const cx = m00 * wx + m01 * wy + m02 * wz;
        const cy = m10 * wx + m11 * wy + m12 * wz;
        const cz = m20 * wx + m21 * wy + m22 * wz;
        const denom = camDist - cz;
        if (denom <= 0.4) continue;

        const sx = W * 0.5 + (cx * fFocal) / denom;
        const sy = H * 0.5 - (cy * fFocal) / denom;
        const depthAlpha = clamp(0.28 + (cz + 0.6) * 0.55, 0.15, 0.85) * vis;
        ctx.fillStyle = `rgba(244, 214, 134, ${depthAlpha.toFixed(3)})`;
        ctx.fillText(o.ch, sx, sy);
      }
      ctx.restore();
    }

    let petalClock = 0;
    function renderIntactFlower(dt, gTime, fearAlpha, hushAmt) {
      if (flowerReleased || fearAlpha <= 0.01) return;

      const mobile = W < 680 || isLowEndDevice;
      // При замирании (hushAmt -> 1) лепестки полностью останавливаются
      petalClock += dt * (1 - hushAmt);

      // КИНЕМАТОГРАФИЧЕСКАЯ КАМЕРА (приближение + медленный поворот + смена угла к сердцевине + полная остановка перед распадом)
      const camTime = Math.min(timeline, T_HUSH_START);
      const pushIn = easeOutCubic(camTime / 4.4);
      camDist = lerp(3.76, 3.12, pushIn);

      const spinProg = easeInOutSine(camTime / T_HUSH_START);
      const angleReveal = smoothstep(2.9, 5.6, camTime); // смена угла, открывающая глубину сердцевины и прожилки
      const tremor = prefersReducedMotion ? 0 : beatPulse * 0.012 * fearAlpha * (1 - hushAmt);

      const curRX = lerp(0.38, 0.62, angleReveal) + Math.sin(camTime * 0.44) * 0.045 + (hash01(frameCount * 7) - 0.5) * tremor;
      const curRY = -0.36 + spinProg * 0.94 + (hash01(frameCount * 11) - 0.5) * tremor;
      const curRZ = Math.sin(camTime * 0.32) * 0.035;

      // Призрачный цветок получает мягкое запаздывание движения относительно основного
      const lagK = 1 - Math.pow(1 - 0.045, dt * 60);
      ghostLagAngle += ((-camTime * 0.055 - curRY * 0.14) - ghostLagAngle) * lagK * (1 - hushAmt);
      ghostLagScale += ((1.34 + angleReveal * 0.06) - ghostLagScale) * lagK;

      updateCamera(curRX, curRY, curRZ);
      zBuf.fill(-1e9);

      let grow = 1.0, bloom = 0.0, glowBoost = 0.0;
      if (timeline < T_APPEAR_END) {
        const u = timeline / T_APPEAR_END;
        grow = 0.04 + 0.14 * easeOutCubic(u);
        bloom = 0.0;
        glowBoost = 0.28 * (1 - u * 0.3);
      } else if (timeline < T_SEED_END) {
        const u = (timeline - T_APPEAR_END) / (T_SEED_END - T_APPEAR_END);
        grow = 0.18 + 0.82 * easeOutCubic(u);
        bloom = 0.04 * u;
        glowBoost = 0.20 * (1 - u * 0.5) + beatPulse * 0.09;
      } else if (timeline < T_BLOOM_END) {
        const u = (timeline - T_SEED_END) / (T_BLOOM_END - T_SEED_END);
        grow = 1.0;
        bloom = easeInOutSine(u);
        glowBoost = 0.09 * (1 - bloom);
      } else {
        grow = 1.0;
        bloom = 1.0;
        glowBoost = beatPulse * 0.05 * (1 - hushAmt);
      }

      // Пространственные звуки при раскрытии слоёв
      const layerSoundTimes = [2.15, 2.85, 3.55, 4.15];
      if (bloomLayerSoundIdx < layerSoundTimes.length && timeline >= layerSoundTimes[bloomLayerSoundIdx]) {
        audioEngine.triggerPetalUnfurl(bloomLayerSoundIdx);
        bloomLayerSoundIdx++;
      }

      const breathe = 1.0 + (0.014 * Math.sin(petalClock * 2.0) + beatPulse * 0.022 * fearAlpha) * (1 - hushAmt);
      const scale = grow * breathe;

      // 1. Чашечка
      if (timeline > 0.55) {
        for (let i = 0; i < CALYX_COUNT; i++) {
          const o = i * 6;
          plot3D(calyxPts[o] * scale, calyxPts[o + 1] * scale, calyxPts[o + 2] * scale,
                 calyxPts[o + 3], calyxPts[o + 4], calyxPts[o + 5], 0.55, 3, 0.02);
        }
      }

      // 2. Живая сердцевина Фибоначчи (глубина сердцевины едва заметно меняется на каждом сердцебиении)
      const coreScale = scale * (0.48 + 0.52 * bloom);
      const coreStep = mobile ? 2 : 1;
      const seedDrift = (1 - hushAmt);
      const coreDepthShift = beatPulse * 0.042 * seedDrift;
      const spiralReveal = smoothstep(0.30, 0.95, bloom);

      for (let i = 0; i < CORE_COUNT; i += coreStep) {
        const o = i * 8;
        const th = corePts[o + 6];
        const isSpiral = corePts[o + 7];
        const alive = 1.0 + (0.042 * Math.sin(petalClock * 2.3 + th * 3.0) + beatPulse * 0.052) * seedDrift;
        const wx = corePts[o] * coreScale * alive;
        const wy = corePts[o + 1] * coreScale * alive;
        const wz = corePts[o + 2] * coreScale * alive + coreDepthShift;
        const ao = 0.50 + 0.50 * clamp((wz / (0.26 * coreScale + 0.001) + 1) * 0.5, 0, 1);
        const spiralGlow = isSpiral * spiralReveal * 0.14;
        plot3D(wx, wy, wz, corePts[o + 3], corePts[o + 4], corePts[o + 5], ao, 2, 0.13 + spiralGlow + beatPulse * 0.06 * seedDrift);
      }

      // 3. 4 слоя объёмных лепестков (пропускаем отделившийся hero-лепесток после T_HERO_DETACH)
      if (timeline > 0.65) {
        const vis = smoothstep(0.65, 1.85, timeline);
        const pScale = scale * (0.30 + 0.70 * vis);
        const heroGone = !prefersReducedMotion && timeline >= T_HERO_DETACH;
        for (let l = 0; l < PETAL_LAYERS.length; l++) {
          const layer = PETAL_LAYERS[l];
          const lBloom = smoothstep(layer.bStart, layer.bEnd, bloom);
          for (let pi = 0; pi < layer.count; pi++) {
            if (heroGone && l === HERO_LAYER_IDX && pi === HERO_PETAL_IDX) continue;
            renderPetal(layer, l, pi, lBloom, pScale, petalClock, glowBoost, mobile, angleReveal);
          }
        }
      }

      if (timeline >= T_DISSOLVE) {
        releaseFlowerParticles();
        if (!transitionSwellFired) {
          transitionSwellFired = true;
          audioEngine.triggerTransitionSwell();
        }
        return;
      }

      // --- ПРИЗРАЧНЫЙ СИЛУЭТ ПОЗАДИ (с запаздыванием движения, исчезает первым) ---
      const ghostFadeIn = smoothstep(0.75, 2.2, timeline);
      const ghostFadeOut = 1.0 - smoothstep(6.05, 6.72, timeline);
      const ghostAlpha = ghostFadeIn * ghostFadeOut * fearAlpha * 0.058;
      if (ghostAlpha > 0.004) {
        ctx.save();
        ctx.translate(W * 0.5 + 10, H * 0.5 - 6);
        ctx.rotate(ghostLagAngle);
        ctx.scale(ghostLagScale, ghostLagScale);
        ctx.translate(-W * 0.5, -H * 0.5);
        ctx.globalAlpha = ghostAlpha;
        ctx.font = `400 ${fFontSize}px "JetBrains Mono", Consolas, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#c8b2b8';
        for (let row = 0; row < fRows; row += 2) {
          const py = fOffsetY + (row + 0.5) * fCellH;
          const rOff = row * fCols;
          for (let col = 0; col < fCols; col += 2) {
            const idx = rOff + col;
            if (zBuf[idx] <= -1e8) continue;
            const cIdx = Math.min(RAMP_LEN - 1, Math.max(1, (lumBuf[idx] * (RAMP_LEN - 1)) | 0));
            ctx.fillText(RAMP[cIdx], fOffsetX + (col + 0.5) * fCellW, py);
          }
        }
        ctx.restore();
      }

      // --- ОСНОВНОЙ ЦВЕТОК (в самый конец паузы 7.12–7.44с лепестки чуть притухают, выделяя золотую сердцевину) ---
      const preDissolveCoreSolo = smoothstep(7.08, T_DISSOLVE - 0.04, timeline);
      const petalOpacity = fearAlpha * (1.0 - preDissolveCoreSolo * 0.72);

      ctx.save();
      ctx.font = `500 ${fFontSize}px "JetBrains Mono", "IBM Plex Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const crimsonBeat = beatPulse * 28 * fearAlpha * (1 - hushAmt);
      const tearActive = !prefersReducedMotion && gTime < tearEndTime && hushAmt < 0.25;

      for (let row = 0; row < fRows; row++) {
        const py = fOffsetY + (row + 0.5) * fCellH;
        if (py < -20 || py > H + 20) continue;

        let rowShiftX = 0;
        if (tearActive) {
          for (let b = 0; b < tearStrips.length; b++) {
            if (py >= tearStrips[b].y0 && py <= tearStrips[b].y1) { rowShiftX = tearStrips[b].dx; break; }
          }
        }

        const rOff = row * fCols;
        for (let col = 0; col < fCols; col++) {
          const idx = rOff + col;
          if (zBuf[idx] <= -1e8) continue;

          const lum = lumBuf[idx], mat = matBuf[idx];
          const cIdx = Math.min(RAMP_LEN - 1, Math.max(1, (lum * (RAMP_LEN - 1) + 0.5) | 0));
          const lutIdx = Math.min(LUT_N - 1, Math.max(0, (lum * (LUT_N - 1)) | 0)) * 3;
          const lut = mat === 2 ? LUT_CORE : (mat === 4 ? LUT_PEARL : (mat === 1 ? LUT_RIM : (mat === 3 ? LUT_CALYX : LUT_PETAL)));

          const pulseR = mat === 0 ? crimsonBeat * (1 - lum * 0.65) : 0;
          const rr = Math.min(255, (lut[lutIdx] + pulseR) | 0);
          const a = mat === 2 ? fearAlpha : petalOpacity;
          ctx.fillStyle = a >= 0.99 ? `rgb(${rr},${lut[lutIdx + 1]},${lut[lutIdx + 2]})` : `rgba(${rr},${lut[lutIdx + 1]},${lut[lutIdx + 2]},${a.toFixed(3)})`;
          ctx.fillText(RAMP[cIdx], fOffsetX + (col + 0.5) * fCellW + rowShiftX, py);
        }
      }
      ctx.restore();
    }

    function renderEntryDot(gTime) {
      ctx.fillStyle = '#040406';
      ctx.fillRect(0, 0, W, H);
      const pulse = 0.5 + 0.5 * Math.sin(gTime * 2.2);
      const cx = W * 0.5, cy = H * 0.5, r = 18 + pulse * 26;
      const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, r);
      g.addColorStop(0, `rgba(218, 198, 192, ${(0.28 + 0.22 * pulse).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(130, 56, 68, ${(0.08 + 0.08 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(4, 4, 6, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      ctx.save();
      ctx.font = `500 14px "JetBrains Mono", Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = `rgba(232, 224, 218, ${(0.55 + 0.45 * pulse).toFixed(3)})`;
      ctx.fillText(pulse > 0.68 ? '•' : '·', cx, cy);
      ctx.restore();
    }

    let gTime = 0, fieldTime = 0, lastTs = 0, frameCount = 0;

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, isLowEndDevice ? 1.5 : 2);
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (W >= 1100 && !isLowEndDevice) { fFontSize = 11.5; fCols = 96; fRows = 58; }
      else if (W >= 720) { fFontSize = 10.5; fCols = 84; fRows = 52; }
      else {
        fFontSize = 9.5;
        fCols = Math.max(46, Math.min(68, Math.floor((W - 18) / (fFontSize * 0.62))));
        fRows = Math.max(36, Math.min(48, Math.floor((H * 0.64) / (fFontSize * 1.02))));
      }

      fCellW = fFontSize * 0.62; fCellH = fFontSize * 1.02;
      const gw = fCols * fCellW, gh = fRows * fCellH;
      fOffsetX = (W - gw) * 0.5; fOffsetY = (H - gh) * 0.5;
      fHalfW = gw * 0.5; fHalfH = gh * 0.5;
      fFocal = Math.min(gw, gh) * 0.94;

      const total = fCols * fRows;
      if (zBuf.length !== total) {
        zBuf = new Float32Array(total);
        lumBuf = new Float32Array(total);
        matBuf = new Uint8Array(total);
      }

      wFontSize = W < 680 ? 10.5 : 12;
      wCellW = wFontSize * 0.62; wCellH = wFontSize * 1.04;

      initEdgeFragments();
      initSpaceDust();
      initRoots();
      buildAct2World();
    }

    function enterExperience() {
      if (entered) return;
      entered = true;
      timeline = 0.0;
      eyeTime = 0.0;
      eyeDone = prefersReducedMotion;
      birthWaveFired = false;
      heroDetachedFired = false;
      heroPollenSpawned = 0;
      transitionSwellFired = false;
      bloomLayerSoundIdx = 0;
      firefliesSeededFromPollen = false;
      soloFirefly.active = false;
      soloFirefly.handedOff = false;
      petalClock = 0;
      rootPhaseTime = 0;
      ghostLagAngle = 0;
      entryVeil.classList.add('is-gone');

      const audioOn = audioEngine.enableOnRitual();
      if (!eyeDone) audioEngine.triggerEyeOpen();
      const btnA = document.getElementById('btn-audio');
      if (btnA) {
        btnA.classList.toggle('is-muted', !audioOn);
        btnA.setAttribute('aria-pressed', String(audioOn));
      }
      nextTearTime = gTime + 2.6;
      nextGustTime = gTime + 19.0;
      nextStalkGlitchTime = gTime + 46.0;
    }

    function replay() {
      if (!entered) { enterExperience(); return; }
      if (isResetting) return;
      isResetting = true;
      resetFade = 0.0;
    }

    function hardResetToAct1() {
      timeline = 0.0; eyeTime = 0.0; eyeDone = prefersReducedMotion; morph = 0.0; flowerReleased = false;
      if (!eyeDone) audioEngine.triggerEyeOpen();
      birthWaveFired = false; heroDetachedFired = false; heroPollenSpawned = 0;
      transitionSwellFired = false; bloomLayerSoundIdx = 0;
      firefliesSeededFromPollen = false;
      soloFirefly.active = false; soloFirefly.handedOff = false;
      petalClock = 0; rootPhaseTime = 0; ghostLagAngle = 0; ghostLagScale = 1.32;
      particles.length = 0; pulseWaves.length = 0; brushedPollen.length = 0; birds.length = 0;
      activeGust = null; holdingField = false; holdAmount = 0;
      fieldGlitch = 0; shakeEnergy = 0; pollenScrambleDone = false;
      nextTearTime = gTime + 2.6; nextFlockTime = gTime + 15.0;
      nextGustTime = gTime + 19.0; nextStalkGlitchTime = gTime + 46.0;
      folioLayer.classList.remove('is-ready', 'is-still');
      folioLayer.style.opacity = '0';
      cornerControls.classList.remove('is-visible');
      updatePollenTextAssembly(0, 0);
    }

    function cycleSkyMode() {
      const idx = (SKY_MODES.indexOf(skyModeSetting) + 1) % SKY_MODES.length;
      skyModeSetting = SKY_MODES[idx];
      showToast(skyModeSetting === 'auto' ? `время: авто (${SKY_PALETTES[resolveActualSkyKey()].label})` : `режим: ${SKY_PALETTES[skyModeSetting].label}`);
    }

    // При потере видимости вкладки корректно приостанавливаем временную шкалу и звук
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        audioEngine.pauseForHidden(true);
      } else {
        lastTs = 0;
        audioEngine.pauseForHidden(false);
      }
    });

    function tick(ts) {
      requestAnimationFrame(tick);
      if (document.hidden) { lastTs = 0; return; }
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      gTime += dt;
      frameCount++;

      if (!entered) { renderEntryDot(gTime); return; }

      // АКТ 0: Полноэкранный ASCII-глаз (наезд в зрачок -> плавный старт 3D-цветка)
      if (!eyeDone) {
        if (isResetting) {
          resetFade += dt * 2.2;
          if (resetFade >= 1.0) { hardResetToAct1(); isResetting = false; }
        } else {
          eyeTime += dt;
          if (resetFade > 0) resetFade = Math.max(0, resetFade - dt * 1.8);
        }
        renderEyePrologue(eyeTime);
        if (resetFade > 0.005) {
          ctx.fillStyle = `rgba(4, 4, 6, ${clamp(resetFade, 0, 1).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }
        if (eyeTime >= T_EYE_DURATION) {
          eyeDone = true;
          timeline = 0.0;
        }
        return;
      }

      blendSkyPalette(dt);

      if (isResetting) {
        resetFade += dt * 2.2;
        if (resetFade >= 1.0) { hardResetToAct1(); isResetting = false; }
      } else {
        timeline += dt;
        if (resetFade > 0) resetFade = Math.max(0, resetFade - dt * 1.8);
      }

      if (!birthWaveFired && timeline >= 0.15) {
        birthWaveFired = true;
        spawnPulseWave(false);
      }

      // Короткое кинематографичное замирание перед распадом (6.72 – 7.34с)
      const hushIn = smoothstep(T_HUSH_START, T_HUSH_START + 0.16, timeline);
      const hushOut = 1.0 - smoothstep(T_HUSH_END, T_DISSOLVE, timeline);
      const hushAmt = clamp(hushIn * hushOut, 0, 1);
      const preHushRollOff = smoothstep(5.85, T_HUSH_START, timeline) * (1 - smoothstep(T_DISSOLVE, T_MORPH_START + 1.0, timeline));

      const mLerp = Math.min(1, dt * 6.0);
      smoothMouseX += (normMouseX - smoothMouseX) * mLerp;
      smoothMouseY += (normMouseY - smoothMouseY) * mLerp;

      const rawMorph = smoothstep(T_MORPH_START, T_MORPH_END, timeline);
      morph += (easeInOutSine(rawMorph) - morph) * (1 - Math.pow(1 - 0.05, dt * 60));

      const fearAlpha = 1.0 - smoothstep(0.06, 0.62, morph);
      const calmAlpha = smoothstep(0.16, 0.90, morph);

      const holdTarget = (holdingField && morph > 0.60) ? 1.0 : 0.0;
      holdAmount += (holdTarget - holdAmount) * (1 - Math.pow(1 - 0.08, dt * 60));
      const fieldDt = dt * lerp(1.0, 0.16, holdAmount);
      fieldTime += fieldDt;

      // Двойное сердцебиение Акта I (останавливается во время замирания)
      const tensionRise = smoothstep(4.8, 6.6, timeline) * fearAlpha;
      const bpm = lerp(116 + tensionRise * 20, 54, morph);
      const beatPeriod = 60 / Math.max(40, bpm);
      if (hushAmt < 0.35) {
        beatClock += dt;
        if (beatClock >= beatPeriod) { beatClock -= beatPeriod; beatLub = false; beatDub = false; }
        if (!beatLub) {
          beatLub = true;
          if (fearAlpha > 0.05 && timeline > 0.55) {
            beatPulse = 1.0;
            audioEngine.triggerHeartbeat(false, fearAlpha);
            if (!flowerReleased) spawnPulseWave(false);
          }
        }
        if (!beatDub && beatClock >= beatPeriod * 0.23) {
          beatDub = true;
          if (fearAlpha > 0.05 && timeline > 0.55) {
            beatPulse = Math.max(beatPulse, 0.65);
            audioEngine.triggerHeartbeat(true, fearAlpha);
            if (!flowerReleased) spawnPulseWave(true);
          }
        }
      }
      beatPulse *= Math.pow(hushAmt > 0.35 ? 0.70 : 0.84, dt * 60);

      // Редкие полосы разрыва (отключены при reduced-motion и замирании)
      if (!prefersReducedMotion && fearAlpha > 0.30 && hushAmt < 0.25 && gTime >= nextTearTime) {
        tearStrips = [];
        const cnt = 2 + ((hash01(frameCount) * 2) | 0);
        for (let b = 0; b < cnt; b++) {
          const y0 = H * (0.16 + hash01(frameCount + b * 17) * 0.68);
          tearStrips.push({ y0, y1: y0 + 6 + hash01(frameCount + b * 29) * 16, dx: (b % 2 === 0 ? 1 : -1) * (7 + hash01(frameCount + b * 41) * 15) });
        }
        tearEndTime = gTime + 0.068;
        nextTearTime = gTime + 2.8 + hash01(frameCount + 7) * 2.6;
      }

      if (calmAlpha > 0.85 && gTime >= nextGustTime && holdAmount < 0.35) {
        activeGust = { startTime: gTime, visualDelay: 0.55, duration: 3.8 + Math.random() * 0.9, strength: 0.9 + Math.random() * 0.45 };
        audioEngine.triggerWindGust(holdAmount);
        nextGustTime = gTime + 8.5 + Math.random() * 4.0;
      }
      if (activeGust && (gTime - activeGust.startTime) > (activeGust.visualDelay + activeGust.duration + 0.4)) activeGust = null;

      if (!prefersReducedMotion && calmAlpha > 0.90 && gTime >= nextStalkGlitchTime && wheatStalks.length > 0) {
        const fgPool = wheatStalks.filter(s => s.layer >= 4);
        glitchStalkIdx = wheatStalks.indexOf(fgPool[(Math.random() * fgPool.length) | 0]);
        glitchStalkEndTime = gTime + 0.082;
        audioEngine.triggerGlitchBurst(0.28);
        nextStalkGlitchTime = gTime + 35 + Math.random() * 13;
      }

      shakeEnergy = Math.max(0, shakeEnergy - dt * 3.8);
      fieldGlitch = Math.max(0, fieldGlitch - dt * 2.6);

      const gustNow = activeGust ? sampleGustAtX(W * 0.5, gTime) : 0;
      const liveWindVal = (0.55 * Math.sin(fieldTime * 0.42) + 0.35 * Math.sin(fieldTime * 0.91 + 1.4)) * (1 - holdAmount * 0.85) + gustNow * 1.4;

      const inWheatField = calmAlpha > 0.45 && ptrY > horizonY - 25 && ptrX >= 0 && ptrX <= W && !holdingField;
      ptrSpeedSmooth += ((inWheatField ? Math.hypot(ptrVelX, ptrVelY) : 0) - ptrSpeedSmooth) * Math.min(1, dt * 11);
      const rustleLevel = clamp((ptrSpeedSmooth - 1.5) / 28, 0, 1);
      const rustlePan = clamp((ptrX / Math.max(1, W)) * 2 - 1, -0.92, 0.92);

      // Фон
      const bgMix = smoothstep(0.08, 0.85, morph);
      const calmDark = 1 - holdAmount * 0.28 * calmAlpha;
      ctx.fillStyle = `rgb(${Math.round(lerp(4, curSky.bg[0] * calmDark, bgMix))},${Math.round(lerp(4, curSky.bg[1] * calmDark, bgMix))},${Math.round(lerp(6, curSky.bg[2] * calmDark, bgMix))})`;
      ctx.fillRect(0, 0, W, H);

      // --- ПОРЯДОК СЛОЁВ ЕДИНОГО ХОЛСТА (ЗАДНИЙ -> СРЕДНИЙ -> ПЕРЕДНИЙ ПЛАН) ---
      renderAct2Scene(dt, fieldDt, gTime, fieldTime, calmAlpha, liveWindVal);
      renderSubtleSpaceScatter(fearAlpha, hushAmt);
      renderSpaceDust(dt, gTime, fearAlpha, morph, hushAmt, 'far');
      updateAndRenderPulseWaves(dt, fearAlpha, hushAmt);
      renderRoots(dt, morph, hushAmt);
      renderAct1EdgeStatic(gTime, fearAlpha, hushAmt);
      renderIntactFlower(dt, gTime, fearAlpha, hushAmt);
      renderCoreOrbiters(gTime, fearAlpha, hushAmt);
      renderSpaceDust(dt, gTime, fearAlpha, morph, hushAmt, 'mid');
      updateSoloFirefly(dt, gTime, morph, hushAmt);
      updateAndDrawParticles(dt, gTime, morph);
      const heroAir = renderDetachedHeroPetal(fearAlpha, hushAmt);
      renderSpaceDust(dt, gTime, fearAlpha, morph, hushAmt, 'near');
      renderBotanicalMarkup(fearAlpha);
      renderDarkVignette(fearAlpha, hushAmt);

      if (!prefersReducedMotion && fearAlpha > 0.30 && hushAmt < 0.25 && gTime < tearEndTime) {
        ctx.fillStyle = `rgba(148, 42, 56, ${(0.11 * fearAlpha).toFixed(3)})`;
        for (let b = 0; b < tearStrips.length; b++) ctx.fillRect(0, tearStrips[b].y0, W, 1);
      }
      if (resetFade > 0.005) {
        ctx.fillStyle = `rgba(4, 4, 6, ${clamp(resetFade, 0, 1).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }

      canvas.classList.toggle('is-holding', holdAmount > 0.25);

      const cardOp = smoothstep(11.1, 13.0, timeline) * (1 - resetFade);
      const textAssembly = smoothstep(11.1, 14.1, timeline) * (1 - resetFade);
      folioLayer.style.opacity = cardOp.toFixed(3);
      folioLayer.style.transform = `translateY(${((1 - cardOp) * 10).toFixed(1)}px)`;
      folioLayer.classList.toggle('is-ready', cardOp > 0.45);
      folioLayer.classList.toggle('is-still', holdAmount > 0.35);
      cornerControls.classList.toggle('is-visible', cardOp > 0.5);
      if (cardOp > 0.01) updatePollenTextAssembly(textAssembly, frameCount);

      audioEngine.update(morph, liveWindVal, gTime, holdAmount, rustleLevel, rustlePan, hushAmt, preHushRollOff, heroAir.airProx, heroAir.airPan);
      ptrVelX *= 0.84; ptrVelY *= 0.84;
    }

    canvas.addEventListener('pointerdown', e => {
      if (!entered || morph <= 0.55) return;
      ptrX = e.clientX; ptrY = e.clientY;
      lastPtrX = e.clientX; lastPtrY = e.clientY;
      holdingField = true;
      holdPtrId = e.pointerId;
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    });

    window.addEventListener('pointermove', e => {
      if (lastPtrX > -5000) {
        const dx = e.clientX - lastPtrX, dy = e.clientY - lastPtrY;
        ptrVelX = clamp(dx, -54, 54); ptrVelY = clamp(dy, -54, 54);
        if (!prefersReducedMotion && entered && morph > 0.80 && !holdingField) {
          const dir = dx > 14 ? 1 : (dx < -14 ? -1 : 0);
          if (dir !== 0 && lastDirSign !== 0 && dir !== lastDirSign && Math.abs(dx) > 22) {
            shakeEnergy += 1.05;
            if (shakeEnergy > 3.1 && fieldGlitch < 0.25) {
              fieldGlitch = 0.85; shakeEnergy = 1.4;
              fieldTearStrips = [];
              for (let b = 0; b < 3; b++) fieldTearStrips.push({ y0: H * (0.45 + Math.random() * 0.45), h: 1 + Math.random() * 2 });
              audioEngine.triggerGlitchBurst(0.75);
            }
          }
          if (dir !== 0) lastDirSign = dir;
        }
      }
      lastPtrX = e.clientX; lastPtrY = e.clientY;
      ptrX = e.clientX; ptrY = e.clientY;
      normMouseX = clamp((e.clientX / Math.max(1, W)) * 2 - 1, -1, 1);
      normMouseY = clamp((e.clientY / Math.max(1, H)) * 2 - 1, -1, 1);
    }, { passive: true });

    function endPointer(e) {
      if (holdingField && (e.pointerId === holdPtrId || holdPtrId === null)) {
        holdingField = false; holdPtrId = null;
      }
    }
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
    window.addEventListener('blur', () => { holdingField = false; });
    window.addEventListener('pointerleave', () => { ptrX = ptrY = lastPtrX = lastPtrY = -9999; normMouseX = normMouseY = 0; });
    window.addEventListener('resize', resize);

    return {
      start() { resize(); requestAnimationFrame(tick); },
      enter: enterExperience,
      isEntered: () => entered,
      replay,
      cycleSkyMode,
      spawnMeteor,
      triggerManualGust() {
        if (!entered || morph < 0.70) return;
        activeGust = { startTime: gTime, visualDelay: 0.25, duration: 3.6, strength: 1.25 };
        audioEngine.triggerWindGust(holdAmount);
        nextGustTime = gTime + 9.0;
      }
    };
  })();

  /* =====================================================================
     5. ЗАПУСК И ПРИВЯЗКА КНОПОК
     ===================================================================== */
  function bindEvents() {
    document.getElementById('btn-enter').addEventListener('click', () => engine.enter());
    document.getElementById('btn-replay').addEventListener('click', () => engine.replay());
    document.getElementById('btn-sky-mode').addEventListener('click', () => engine.cycleSkyMode());
    const windBtn = document.getElementById('btn-wind');
    if (windBtn) windBtn.addEventListener('click', () => engine.triggerManualGust());

    const audioBtn = document.getElementById('btn-audio');
    audioBtn.addEventListener('click', () => {
      const on = audioEngine.toggle();
      audioBtn.classList.toggle('is-muted', !on);
      audioBtn.setAttribute('aria-pressed', String(on));
    });

    document.addEventListener('keydown', e => {
      if (!engine.isEntered() && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        engine.enter();
        return;
      }
      const k = e.key.toLowerCase();
      if (k === 'r' || k === 'к') engine.replay();
      if (k === 'm' || k === 'ь') {
        const on = audioEngine.toggle();
        audioBtn.classList.toggle('is-muted', !on);
        audioBtn.setAttribute('aria-pressed', String(on));
      }
      if (k === 't' || k === 'е') engine.cycleSkyMode();
      if (k === 'g' || k === 'п') engine.spawnMeteor();
      if (e.key === ' ' && engine.isEntered()) {
        e.preventDefault();
        engine.triggerManualGust();
      }
    });
  }

  window.addEventListener('load', () => {
    setupFolioInteractions();
    bindEvents();
    engine.start();
  });
})();
