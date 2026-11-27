(function () {
  window.App = window.App || {};
  const { clamp, lerp, easeOutCubic, easeInOutSine, rand, rgb } = window.App.Utils;
  const { SILHOUETTES } = window.App.Config;

  const ORGANIC_CHARS = " .,:;-=+*#%@";
  const WIRE_CHARS = "01+-/|;:";

  // =========================================================================
  // АКТ I: Пиксельный разлом, плотный 3D Z-буферный цветок, лилии и лианы
  // =========================================================================
  class Act1Scene {
    constructor() {
      this.reset();
    }

    reset() {
      this.time = 0;
      this.fractureBlocks = [];
      this.fractureActive = false;
      this.fractureTime = 0;

      // Кэш последнего отрендеренного кадра цветка для ЧЕСТНОГО распада
      this.lastFlowerCells = [];

      this.seed = {
        petalsOuter: Math.random() < 0.5 ? 6 : 7,
        petalsMid: Math.random() < 0.5 ? 6 : 7,
        petalsInner: 6,
        twist: rand(0.32, 0.55),
        ruffle: rand(0.03, 0.06),
        tilt: rand(-0.12, 0.12)
      };

      this.rotX = 0.42; // мягкий перспективный наклон, как в видео
      this.rotY = 0.0;
      this.targetRotX = 0.42;
      this.targetRotY = 0.0;

      this.pulsePhase = 0;
      this.pulseVal = 0;
      this.lastBeatIdx = -1;
      this.overload = 0;
      this.dissolving = false;
      this.dissolveT = 0;

      this.burns = [];
      this.lastBurnSound = 0;
      this.lilies = this._buildLilies();
      this.vines = this._buildVines();
      this.drops = [];
      this.glitchTimer = rand(1.6, 3.6);
      this.glitchActive = 0;
    }

    startFracture(w, h) {
      this.fractureActive = true;
      this.fractureTime = 0;
      this.fractureBlocks = [];
      const size = Math.max(24, Math.min(36, Math.floor(Math.min(w, h) / 26)));
      const cols = Math.ceil(w / size);
      const rows = Math.ceil(h / size);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5) * size;
          const cy = (r + 0.5) * size;
          const dist = Math.hypot(cx - w / 2, cy - h / 2) / Math.hypot(w / 2, h / 2);
          const accent = Math.random() < 0.14;
          this.fractureBlocks.push({
            x: c * size,
            y: r * size,
            size,
            vx: (cx - w / 2) * rand(0.18, 0.48) + rand(-30, 30),
            vy: rand(60, 290),
            delay: dist * 0.24 + rand(0, 0.16),
            color: accent ? "#7d1c28" : Math.random() < 0.35 ? "#16161d" : "#07070b",
            ch: WIRE_CHARS[(Math.random() * WIRE_CHARS.length) | 0]
          });
        }
      }
    }

    _buildLilies() {
      const list = [];
      for (let i = 0; i < 10; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = Math.floor(i / 2);
        list.push({
          nx: side < 0 ? rand(0.06, 0.30) : rand(0.70, 0.94),
          height: rand(0.30, 0.64),
          lean: side * rand(-0.07, 0.07) + rand(-0.025, 0.025),
          depth: lane % 2 === 0 ? 0.5 : 0.95,
          phase: rand(0, Math.PI * 2),
          petals: 5 + (i % 2)
        });
      }
      return list;
    }

    _buildVines() {
      const vines = [];
      [-1, 1].forEach((side) => {
        for (let layer = 0; layer < 2; layer++) {
          for (let s = 0; s < 2; s++) {
            const fromTop = s % 2 === 0;
            vines.push({
              side,
              layer,
              fromTop,
              anchorY: fromTop ? rand(0.0, 0.18) : rand(0.82, 1.0),
              reachX: layer === 0 ? rand(0.10, 0.19) : rand(0.06, 0.13),
              spanY: rand(0.58, 0.94),
              freq: rand(2.2, 4.0),
              phase: rand(0, Math.PI * 2)
            });
          }
        }
      });
      return vines;
    }

    addBurn(nx, ny, audio) {
      this.burns.push({ nx, ny, life: 1.0 });
      if (this.burns.length > 10) this.burns.shift();
      if (this.time - this.lastBurnSound > 0.14) {
        this.lastBurnSound = this.time;
        audio.playBurnCrack();
      }
    }

    update(dt, state, audio) {
      this.time += dt;
      if (this.fractureActive) {
        this.fractureTime += dt;
        if (this.fractureTime > 1.35) this.fractureActive = false;
      }

      if (state.holding && !this.dissolving && this.time > 0.8) {
        this.overload = clamp(this.overload + dt * 0.42, 0, 1);
      } else {
        this.overload = clamp(this.overload - dt * 0.85, 0, 1);
      }

      const bpm = 66 + this.overload * 78;
      this.pulsePhase += (dt * bpm) / 60;
      const beatIdx = Math.floor(this.pulsePhase);
      if (beatIdx !== this.lastBeatIdx && !this.dissolving && this.time > 0.4) {
        this.lastBeatIdx = beatIdx;
        audio.playHeartbeat(0.75 + this.overload * 0.55);
      }
      const frac = this.pulsePhase % 1;
      const b1 = Math.exp(-Math.pow((frac - 0.06) / 0.055, 2));
      const b2 = 0.65 * Math.exp(-Math.pow((frac - 0.22) / 0.065, 2));
      this.pulseVal = clamp(b1 + b2, 0, 1);

      if (!state.dragging) {
        const mx = (state.mouse.x / Math.max(1, state.w) - 0.5) * 2;
        const my = (state.mouse.y / Math.max(1, state.h) - 0.5) * 2;
        this.targetRotY = mx * 0.36;
        this.targetRotX = 0.42 + my * 0.24;
      }
      this.rotX = lerp(this.rotX, this.targetRotX, clamp(dt * 3.0, 0, 1));
      this.rotY = lerp(this.rotY, this.targetRotY, clamp(dt * 3.0, 0, 1));

      for (let i = this.burns.length - 1; i >= 0; i--) {
        this.burns[i].life -= dt * 1.35;
        if (this.burns[i].life <= 0) this.burns.splice(i, 1);
      }

      if (!this.dissolving && this.time > 1.8 && Math.random() < dt * (2.8 + this.pulseVal * 3)) {
        const fromVine = Math.random() < 0.45;
        const x = fromVine
          ? (Math.random() < 0.5 ? rand(0.02, 0.14) : rand(0.86, 0.98)) * state.w
          : state.w * 0.5 + rand(-90, 90);
        const y = fromVine ? rand(0.18, 0.65) * state.h : state.h * 0.62 + rand(-20, 40);
        this.drops.push({ x, y, vy: rand(65, 130), life: 1 });
      }
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const d = this.drops[i];
        d.y += d.vy * dt;
        d.life -= dt * 0.55;
        if (d.life <= 0 || d.y > state.h) this.drops.splice(i, 1);
      }

      this.glitchTimer -= dt;
      if (this.glitchTimer <= 0) {
        this.glitchActive = rand(0.05, 0.085);
        this.glitchTimer = rand(2.0, 4.4) * (1 - this.overload * 0.55);
      }
      if (this.glitchActive > 0) this.glitchActive -= dt;
      if (this.dissolving) this.dissolveT += dt;
    }

    // Честный распад из реальных 3D-клеток последнего кадра цветка
    spawnDissolveParticles(state, palette, particles) {
      const { w, h } = state;
      const cx = w * 0.5;
      const cy = h * 0.46;
      const maxR = Math.min(w, h) * 0.36;

      // Берём реальные символы цветка (до ~1400 частиц для плавного 60fps)
      const step = this.lastFlowerCells.length > 1400 ? Math.ceil(this.lastFlowerCells.length / 1400) : 1;
      for (let i = 0; i < this.lastFlowerCells.length; i += step) {
        const cell = this.lastFlowerCells[i];
        const dx = cell.sx - cx;
        const dy = cell.sy - cy;
        const rad = Math.hypot(dx, dy) / maxR;
        const angle = Math.atan2(dy, dx);

        // Внешние лепестки улетают первыми, золотая сердцевина задерживается на ~0.85с
        const delay = cell.isCore
          ? 0.85 + rand(0, 0.28)
          : clamp((1.15 - rad) * 0.52 + rand(0, 0.24), 0, 0.78);

        const isSeeder = cell.isCore || Math.random() < 0.30;
        particles.push({
          x: cell.sx,
          y: cell.sy,
          vx: isSeeder ? rand(-75, 110) : rand(65, 250) + Math.cos(angle) * 55,
          vy: isSeeder ? rand(35, 130) : rand(-80, 55),
          r: cell.rr,
          g: cell.gg,
          b: cell.bb,
          ch: cell.ch,
          delay,
          age: 0,
          life: rand(4.4, 6.8),
          seed: rand(0, 6.28),
          isCore: cell.isCore,
          isSeeder,
          seeded: false
        });
      }

      // Пепел от красных лиан по бокам
      for (let i = 0; i < 90; i++) {
        const left = i % 2 === 0;
        particles.push({
          x: left ? rand(0, w * 0.15) : rand(w * 0.85, w),
          y: rand(0, h),
          vx: left ? rand(35, 130) : rand(-40, 90),
          vy: rand(-35, 35),
          r: 174,
          g: 36,
          b: 52,
          ch: Math.random() < 0.5 ? "~" : "*",
          delay: rand(0, 0.45),
          age: 0,
          life: rand(3.0, 5.0),
          seed: rand(0, 6.28),
          isCore: false,
          isSeeder: false,
          seeded: false
        });
      }
    }

    render(ctx, state, palette, act1Alpha) {
      if (act1Alpha <= 0.005) return;
      const { w, h } = state;

      ctx.save();
      ctx.globalAlpha = act1Alpha;

      this._renderLilies(ctx, w, h, state);
      this._renderVines(ctx, w, h, state);

      ctx.font = "12px monospace";
      for (const d of this.drops) {
        ctx.fillStyle = rgb(198, 42, 58, d.life * 0.72 * act1Alpha);
        ctx.fillText(d.vy > 100 ? "|" : ".", d.x, d.y);
      }

      if (!this.dissolving || this.dissolveT < 0.92) {
        const flowerFade = this.dissolving ? clamp(1 - this.dissolveT / 0.92, 0, 1) : 1;
        this._renderFlower3D(ctx, w, h, palette, flowerFade);
      }

      if (this.glitchActive > 0 && !this.dissolving) {
        ctx.fillStyle = rgb(165, 32, 48, 0.15);
        ctx.fillRect(0, rand(0.15, 0.85) * h, w, rand(3, 12));
      }

      if (this.fractureActive) this._renderFracture(ctx);
      ctx.restore();
    }

    _renderLilies(ctx, w, h, state) {
      const grow = easeOutCubic(this.time / 2.2);
      const fade = this.dissolving ? clamp(1 - this.dissolveT * 1.4, 0, 1) : 1;
      if (fade <= 0.01) return;

      const mx = (state.mouse.x / Math.max(1, w) - 0.5) * 26;
      ctx.font = "11px monospace";
      ctx.textAlign = "center";

      for (const l of this.lilies) {
        const sway = Math.sin(this.time * 0.9 + l.phase) * 9 * l.depth;
        const baseX = l.nx * w - mx * (0.3 + l.depth * 0.4);
        const baseY = h + 10;
        const topY = h - h * l.height * grow;
        const steps = 16;
        const alpha = (0.14 + l.depth * 0.16) * fade;

        let tipX = baseX, tipY = topY;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = baseX + (l.lean * w * u + sway * u * u);
          const y = lerp(baseY, topY, u);
          if (s === steps) { tipX = x; tipY = y; }
          ctx.fillStyle = rgb(135, 128, 138, alpha * (0.4 + 0.6 * u));
          ctx.fillText(u > 0.7 ? "/" : "|", x, y);
        }

        const bloom = clamp((grow - 0.35) / 0.65, 0, 1);
        if (bloom > 0.05) {
          for (let p = 0; p < l.petals; p++) {
            const ang = -Math.PI * 0.95 + (p / (l.petals - 1)) * Math.PI * 0.9;
            for (let k = 1; k <= 4; k++) {
              const r = k * 8.5 * bloom * (0.7 + l.depth * 0.3);
              const px = tipX + Math.cos(ang) * r;
              const py = tipY + Math.sin(ang) * r + k * k * 1.2;
              const isTip = k === 4;
              ctx.fillStyle = rgb(
                isTip ? lerp(150, 215, this.pulseVal) : 138,
                isTip ? lerp(60, 48, this.pulseVal) : 122,
                isTip ? lerp(76, 62, this.pulseVal) : 132,
                alpha * (isTip ? 1.45 : 1.0)
              );
              ctx.fillText(isTip ? "*" : "~", px, py);
            }
          }
        }
      }
    }

    _renderVines(ctx, w, h, state) {
      const grow = easeOutCubic(this.time / 2.4);
      const fade = this.dissolving ? clamp(1 - this.dissolveT * 1.5, 0, 1) : 1;
      if (fade <= 0.01) return;

      const shake = this.overload * 5;
      ctx.font = "12px monospace";
      ctx.textAlign = "center";

      for (const v of this.vines) {
        const segments = 36;
        const maxSeg = Math.floor(segments * grow);
        const dirY = v.fromTop ? 1 : -1;
        const startX = v.side < 0 ? -4 : w + 4;
        const startY = v.anchorY * h;
        const squeeze = 1 + this.overload * 0.38;

        for (let i = 0; i <= maxSeg; i++) {
          const u = i / segments;
          const wave = Math.sin(u * Math.PI * v.freq + this.time * 1.1 + v.phase);
          const inset = Math.sin(u * Math.PI) * v.reachX * w * squeeze;
          let x = startX - v.side * (inset + wave * 18);
          let y = startY + dirY * u * v.spanY * h;

          const dx = x - state.mouse.x;
          const dy = y - state.mouse.y;
          const dist = Math.hypot(dx, dy);
          let repelled = false;
          if (dist < 110 && dist > 1) {
            const push = (1 - dist / 110) * 26;
            x += (dx / dist) * push;
            y += (dy / dist) * push;
            repelled = true;
          }
          if (shake > 0.2) x += (Math.random() - 0.5) * shake;

          const pulseWave = Math.exp(-Math.pow((u - ((this.pulsePhase * 1.4) % 1.3)) / 0.16, 2));
          const lit = clamp(this.pulseVal * 0.55 + pulseWave * 0.75, 0, 1);

          const cr = lerp(v.layer === 0 ? 78 : 148, 224, lit);
          const cg = lerp(v.layer === 0 ? 14 : 26, 58, lit);
          const cb = lerp(v.layer === 0 ? 24 : 42, 72, lit);
          const alpha = (v.layer === 0 ? 0.52 : 0.84) * fade;

          const ch = repelled
            ? WIRE_CHARS[(i + (this.time * 20) | 0) % WIRE_CHARS.length]
            : (i % 5 === 0 ? "&" : i % 3 === 0 ? "#" : wave > 0 ? "/" : "\\");
          ctx.fillStyle = rgb(cr, cg, cb, alpha);
          ctx.fillText(ch, x, y);

          if (i > 3 && i % 4 === 0) {
            const thornSide = (i % 8 === 0 ? 1 : -1) * -v.side;
            ctx.fillStyle = rgb(cr + 25, cg + 15, cb + 15, alpha * 0.9);
            ctx.fillText(thornSide > 0 ? ">" : "<", x + thornSide * 10, y - 2);
          }
          if (i > 5 && i % 7 === 0) {
            const tendrilDir = -v.side;
            for (let t = 1; t <= 3; t++) {
              const tx = x + tendrilDir * (t * 9 + Math.sin(this.time * 2 + i + t) * 3);
              const ty = y + Math.cos(t * 1.4 + this.time) * 6;
              ctx.fillStyle = rgb(cr, cg, cb, alpha * (0.85 - t * 0.2));
              ctx.fillText(t === 3 ? "." : "~", tx, ty);
            }
          }
        }
      }
    }

    // Плотный высокодетализированный 3D Z-буферный цветок с мягкими чашевидными лепестками
    _renderFlower3D(ctx, w, h, palette, flowerFade) {
      const cx = w * 0.5;
      const cy = h * 0.46;
      const scale = Math.min(w, h) * 0.34;
      const cell = Math.max(8, Math.min(10, Math.floor(Math.min(w, h) / 96)));

      const grow = easeOutCubic(this.time / 1.4);
      const bloom = easeInOutSine((this.time - 0.65) / 5.0);
      const wireMix = clamp(1 - (this.time - 0.3) / 1.9, 0, 1);
      const pulseScale = 1 + this.pulseVal * (0.024 + this.overload * 0.04);

      const rx = this.rotX + (this.overload > 0.05 ? (Math.random() - 0.5) * this.overload * 0.05 : 0);
      const ry = this.rotY + this.time * 0.14 + this.seed.tilt;
      const cosX = Math.cos(rx), sinX = Math.sin(rx);
      const cosY = Math.cos(ry), sinY = Math.sin(ry);

      // Локальный Z-буфер вокруг области цветка (быстро и очень плотно)
      const boxHalf = Math.ceil((scale * 1.45) / cell);
      const gridW = boxHalf * 2 + 1;
      const gridH = boxHalf * 2 + 1;
      const totalCells = gridW * gridH;

      const zBuf = new Float32Array(totalCells).fill(-99);
      const chBuf = new Array(totalCells);
      const rBuf = new Uint8Array(totalCells);
      const gBuf = new Uint8Array(totalCells);
      const bBuf = new Uint8Array(totalCells);
      const coreBuf = new Uint8Array(totalCells);

      const project = (x, y, z) => {
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const persp = 3.0 / (3.0 - z2 * 0.72);
        return {
          sx: cx + x1 * scale * persp * pulseScale,
          sy: cy + y2 * scale * persp * pulseScale,
          z: z2
        };
      };

      const plot = (x, y, z, shade, rr, gg, bb, isCore = false, forceChar = null) => {
        const p = project(x, y, z);
        const gx = Math.round((p.sx - cx) / cell) + boxHalf;
        const gy = Math.round((p.sy - cy) / cell) + boxHalf;
        if (gx < 0 || gx >= gridW || gy < 0 || gy >= gridH) return;
        const idx = gy * gridW + gx;
        if (p.z <= zBuf[idx]) return;
        zBuf[idx] = p.z;

        let ch = forceChar;
        let fr = rr, fg = gg, fb = bb;

        const nx = (p.sx - cx) / scale;
        const ny = (p.sy - cy) / scale;
        for (const burn of this.burns) {
          if (Math.hypot(nx - burn.nx, ny - burn.ny) < 0.22 * burn.life) {
            fr = 228; fg = 46; fb = 64;
            ch = WIRE_CHARS[((gx + gy + (this.time * 28) | 0) % WIRE_CHARS.length)];
            break;
          }
        }

        if (!ch) {
          const isWire = wireMix > 0.05 && Math.hypot(x, y) > (1 - wireMix) * 1.15;
          if (isWire) {
            ch = WIRE_CHARS[(gx * 3 + gy * 5 + (this.time * 12) | 0) % WIRE_CHARS.length];
            fr = lerp(fr, 182, wireMix * 0.7);
            fg = lerp(fg, 192, wireMix * 0.7);
            fb = lerp(fb, 206, wireMix * 0.7);
          } else {
            const ci = clamp(Math.floor(shade * (ORGANIC_CHARS.length - 1)), 1, ORGANIC_CHARS.length - 1);
            ch = ORGANIC_CHARS[ci];
          }
        }

        chBuf[idx] = ch;
        rBuf[idx] = clamp(fr, 0, 255);
        gBuf[idx] = clamp(fg, 0, 255);
        bBuf[idx] = clamp(fb, 0, 255);
        coreBuf[idx] = isCore ? 1 : 0;
      };

      // 1. 12 живых 3D нервных нитей снизу чашечки
      const pulseUp = 1 - ((this.pulsePhase * 1.2) % 1);
      for (let t = 0; t < 12; t++) {
        const ang = (t / 12) * Math.PI * 2 + 0.25;
        const spread = 0.16 + (t % 3) * 0.11;
        for (let s = 0; s <= 24; s++) {
          const u = s / 24;
          const sway = Math.sin(u * 4.2 + this.time * 1.5 + t) * 0.07 * u;
          const x = Math.cos(ang) * spread * u + sway;
          const z = Math.sin(ang) * spread * u - 0.18;
          const y = 0.22 + u * 0.98 * grow;
          const imp = Math.exp(-Math.pow((u - pulseUp) / 0.14, 2));
          plot(x, y, z, 0.55 + imp * 0.45,
            lerp(108, 232, imp), lerp(20, 52, imp), lerp(32, 66, imp),
            false, imp > 0.6 ? "*" : (u > 0.5 ? "|" : ":"));
        }
      }

      // 2. Четыре концентрических слоя широких, плавных, чашеобразных 3D-лепестков
      const layers = [
        { count: this.seed.petalsInner, len: 0.34 + 0.24 * bloom, tilt: 0.30 + 0.48 * bloom, width: 0.24 + 0.08 * bloom, phase: 0.15, zOff: 0.14 },
        { count: this.seed.petalsMid,   len: 0.42 + 0.38 * bloom, tilt: 0.45 + 0.68 * bloom, width: 0.30 + 0.10 * bloom, phase: 0.65, zOff: 0.04 },
        { count: this.seed.petalsOuter, len: 0.48 + 0.50 * bloom, tilt: 0.60 + 0.86 * bloom, width: 0.36 + 0.12 * bloom, phase: 0.20, zOff: -0.06 },
        { count: this.seed.petalsOuter, len: 0.52 + 0.58 * bloom, tilt: 0.72 + 1.02 * bloom, width: 0.40 + 0.14 * bloom, phase: 0.72, zOff: -0.16 }
      ];

      const burnEdge = this.dissolving ? clamp(1.18 - this.dissolveT * 1.45, 0, 1.2) : 2.0;

      // Направление света (чуть сверху-справа-спереди)
      const lx = 0.36, ly = -0.52, lz = 0.77;

      for (let li = 0; li < layers.length; li++) {
        const L = layers[li];
        const aoBase = 0.45 + (li / (layers.length - 1)) * 0.25;
        const uSteps = 28;
        const vSteps = 14;

        for (let p = 0; p < L.count; p++) {
          const baseAng = (p / L.count) * Math.PI * 2 + L.phase + this.seed.twist * (1 - bloom) * (0.4 + li * 0.25);
          const ca = Math.cos(baseAng), sa = Math.sin(baseAng);

          for (let ui = 1; ui <= uSteps; ui++) {
            const u = ui / uSteps;
            const curLen = u * L.len * grow;
            if (curLen > burnEdge) continue;
            const isSpark = this.dissolving && Math.abs(curLen - burnEdge) < 0.055;

            // Широкий округлый контур лепестка (без острых шипов!)
            const widthProfile = Math.pow(Math.sin(u * Math.PI), 0.68) * L.width * grow * (0.85 + 0.3 * Math.sin(u * Math.PI * 0.7));
            // Плавный изгиб наружу с мягким загибом самого кончика
            const theta = u * L.tilt + Math.pow(u, 3) * 0.28 * bloom;
            const radialMain = curLen * Math.sin(theta) + 0.06 * grow;
            const depthMain = -curLen * Math.cos(theta) * 0.52 + L.zOff;

            for (let vi = -vSteps; vi <= vSteps; vi++) {
              const v = vi / vSteps;
              // Чашевидное углубление поперёк лепестка
              const cup = (1 - v * v) * 0.14 * grow * Math.sin(u * Math.PI);
              const ruffle = Math.sin(v * 3.14 + p + li) * this.seed.ruffle * u * u * bloom;

              const rLocal = radialMain + cup * 0.4;
              const zLocal = depthMain + cup * 0.75 + ruffle;
              const tLocal = v * widthProfile;

              const x = ca * rLocal - sa * tLocal;
              const y = sa * rLocal + ca * tLocal;
              const z = zLocal;

              // Приближённая 3D-нормаль поверхности лепестка
              const nxLocal = Math.cos(theta) * ca - v * 0.55 * sa;
              const nyLocal = Math.cos(theta) * sa + v * 0.55 * ca;
              const nzLocal = Math.sin(theta) * 0.65 + (1 - v * v) * 0.55;
              const nLen = Math.hypot(nxLocal, nyLocal, nzLocal) || 1;
              const ndotl = Math.abs((nxLocal * lx + nyLocal * ly + nzLocal * lz) / nLen);

              // Мягкая подсветка кромок (френель) + глубина у основания
              const edgeU = Math.exp(-Math.pow((u - 0.90) / 0.16, 2));
              const edgeV = Math.pow(Math.abs(v), 2.4);
              const rim = clamp(edgeU * 0.85 + edgeV * 0.55, 0, 1);
              const ao = clamp(0.28 + u * 0.72, 0.28, 1) * (1 - (1 - aoBase) * (1 - u));

              const shade = clamp((0.20 + 0.56 * ndotl + 0.38 * rim) * ao, 0.12, 1.0);

              // Плавный градиент от глубокого винного основания к жемчужно-розовой кромке
              const colorT = clamp(u * 0.55 + rim * 0.55, 0, 1);
              let rr = lerp(palette.flowerDeep[0], palette.flowerBase[0], clamp(u * 1.4, 0, 1));
              let gg = lerp(palette.flowerDeep[1], palette.flowerBase[1], clamp(u * 1.4, 0, 1));
              let bb = lerp(palette.flowerDeep[2], palette.flowerBase[2], clamp(u * 1.4, 0, 1));

              rr = lerp(rr, palette.flowerRim[0], colorT * 0.85);
              gg = lerp(gg, palette.flowerRim[1], colorT * 0.85);
              bb = lerp(bb, palette.flowerRim[2], colorT * 0.85);

              // В фазе плотного бутона цветок светлее
              const budBoost = (1 - bloom) * 0.22;
              rr = lerp(rr, 232, budBoost);
              gg = lerp(gg, 212, budBoost);
              bb = lerp(bb, 220, budBoost);

              // Глубинный багровый пульс
              const pulseTint = this.pulseVal * (1 - u) * 0.52;
              rr = lerp(rr, 222, pulseTint);
              gg = lerp(gg, 34, pulseTint);
              bb = lerp(bb, 52, pulseTint);

              if (isSpark) plot(x, y, z, 1.0, 255, 248, 226, false, "*");
              else plot(x, y, z, shade, rr, gg, bb, false);
            }
          }
        }
      }

      // 3. Плотная золотая 3D-сердцевина Фибоначчи (120 точек)
      if ((!this.dissolving || this.dissolveT < 0.85) && grow > 0.15) {
        const dots = 120;
        const goldenAngle = 2.3999632;
        for (let i = 0; i < dots; i++) {
          const frac = i / dots;
          const r = Math.sqrt(frac) * (0.14 + 0.09 * bloom) * grow;
          const theta = i * goldenAngle + this.time * 0.35;
          const x = Math.cos(theta) * r;
          const y = Math.sin(theta) * r;
          const z = 0.20 + (1 - frac) * 0.16;
          const sh = 0.48 + 0.52 * (1 - frac * 0.7);
          plot(x, y, z, sh, palette.flowerCore[0], palette.flowerCore[1], palette.flowerCore[2], true);
        }
      }

      // Отрисовка плотного Z-буфера и сохранение клеток для честного распада
      ctx.font = `bold ${cell + 1}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const snapshot = !this.dissolving ? [] : null;
      for (let gy = 0; gy < gridH; gy++) {
        const sy = cy + (gy - boxHalf) * cell;
        const rowOff = gy * gridW;
        for (let gx = 0; gx < gridW; gx++) {
          const idx = rowOff + gx;
          const ch = chBuf[idx];
          if (!ch) continue;
          const sx = cx + (gx - boxHalf) * cell;
          const rr = rBuf[idx], gg = gBuf[idx], bb = bBuf[idx];
          ctx.fillStyle = rgb(rr, gg, bb, flowerFade);
          ctx.fillText(ch, sx, sy);
          if (snapshot) {
            snapshot.push({ sx, sy, ch, rr, gg, bb, isCore: coreBuf[idx] === 1 });
          }
        }
      }
      if (snapshot && snapshot.length > 0) {
        this.lastFlowerCells = snapshot;
      }
    }

    _renderFracture(ctx) {
      ctx.font = "12px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const b of this.fractureBlocks) {
        const age = this.fractureTime - b.delay;
        if (age <= 0) {
          ctx.fillStyle = "#040406";
          ctx.fillRect(b.x, b.y, b.size + 1, b.size + 1);
          continue;
        }
        const prog = clamp(age / 0.78, 0, 1);
        if (prog >= 1) continue;
        const x = b.x + b.vx * age;
        const y = b.y + b.vy * age * age * 1.35;
        ctx.globalAlpha = 1 - prog;
        ctx.fillStyle = b.color;
        ctx.fillRect(x, y, b.size, b.size);
        ctx.fillStyle = "rgba(225, 210, 212, 0.5)";
        ctx.fillText(b.ch, x + b.size * 0.5, y + b.size * 0.5);
      }
      ctx.globalAlpha = 1;
    }
  }

  // =========================================================================
  // АКТ II: Густое живое пшеничное поле, быстрые светлячки к ЛКМ и горизонт
  // =========================================================================
  class Act2Scene {
    constructor() {
      this.time = 0;
      this.stars = [];
      this.clouds = [];
      this.birds = [];
      this.fireflies = [];
      this.pollen = [];
      this.layers = [];
      this.grass = [];
      this.gustActive = false;
      this.gustX = -0.3;
      this.gustTimer = rand(5, 9);
      this.stillness = 0;
      this.stillHoldTime = 0;
      this.glitchStalk = null;
      this.glitchTimer = rand(28, 44);
      this.shakeGlitch = 0;
      this.currentSilhouette = "tree";
      this.targetSilhouette = "tree";
      this.silMorph = 1;
    }

    init(w, h) {
      const widthScale = Math.max(1, w / 1100);

      this.stars = Array.from({ length: Math.round(130 * widthScale) }, () => ({
        x: Math.random(),
        y: Math.random() * 0.58,
        phase: rand(0, 6.28),
        ch: Math.random() < 0.70 ? "." : Math.random() < 0.7 ? ":" : "*"
      }));
      this.clouds = Array.from({ length: 6 }, (_, i) => ({
        x: rand(0, 1),
        y: rand(0.08, 0.34),
        speed: rand(0.004, 0.010),
        str: i % 2 === 0 ? " .--==~~==--. " : "  .-~=~-.  "
      }));
      this.birds = Array.from({ length: 7 }, () => ({
        x: rand(-0.2, 1.1),
        y: rand(0.16, 0.38),
        speed: rand(0.018, 0.030),
        phase: rand(0, 6.28)
      }));

      // 55 ярких светлячков (реально слетаются к курсору при удержании ЛКМ)
      const ffCount = Math.round(48 * widthScale);
      this.fireflies = Array.from({ length: ffCount }, () => ({
        x: rand(0, w),
        y: rand(h * 0.40, h * 0.96),
        vx: rand(-22, 22),
        vy: rand(-16, 16),
        phase: rand(0, 6.28),
        orbitDir: Math.random() < 0.5 ? 1 : -1,
        orbitR: rand(18, 56)
      }));

      // 5 ГУСТЫХ слоёв пшеницы (адаптивно к ширине экрана — ~550-650 колосьев на FullHD!)
      const specs = [
        { depth: 0.18, baseCount: 120, yBase: 0.68, hMin: 38,  hMax: 62  },
        { depth: 0.36, baseCount: 112, yBase: 0.74, hMin: 56,  hMax: 92  },
        { depth: 0.56, baseCount: 102, yBase: 0.81, hMin: 82,  hMax: 130 },
        { depth: 0.78, baseCount: 88,  yBase: 0.90, hMin: 116, hMax: 176 },
        { depth: 1.00, baseCount: 72,  yBase: 1.02, hMin: 152, hMax: 235 }
      ];

      this.layers = specs.map((spec) => {
        const count = Math.round(spec.baseCount * widthScale);
        return {
          ...spec,
          stalks: Array.from({ length: count }, (_, i) => ({
            nx: (i + rand(-0.42, 0.42)) / count,
            height: rand(spec.hMin, spec.hMax),
            angle: 0,
            vel: 0,
            phase: rand(0, 6.28),
            growth: 0.25,
            seededBoost: 0,
            hasLeaf: Math.random() < 0.55,
            leafSide: Math.random() < 0.5 ? -1 : 1
          }))
        };
      });

      // Нижний густой травяной подлесок
      this.grass = Array.from({ length: Math.round(140 * widthScale) }, () => ({
        nx: Math.random(),
        h: rand(16, 46),
        ch: Math.random() < 0.5 ? "," : Math.random() < 0.6 ? ";" : "'",
        phase: rand(0, 6.28)
      }));
    }

    setSilhouette(name) {
      if (!SILHOUETTES[name] || name === this.targetSilhouette) return;
      this.targetSilhouette = name;
      this.silMorph = 0;
    }

    seedAt(x, w) {
      const nx = x / Math.max(1, w);
      for (const layer of this.layers) {
        for (const s of layer.stalks) {
          const d = Math.abs(s.nx - nx);
          if (d < 0.045) {
            s.seededBoost = Math.min(1, s.seededBoost + (1 - d / 0.045) * 0.65);
            s.vel += rand(-0.6, 0.6);
          }
        }
      }
    }

    triggerShakeGlitch() {
      this.shakeGlitch = 0.22;
    }

    update(dt, state, audio, act2Mix) {
      if (act2Mix <= 0.01) return null;

      const canHold = state.holding && act2Mix > 0.70 && !state.uiBlocked;
      this.stillness = lerp(this.stillness, canHold ? 1 : 0, clamp(dt * 4.0, 0, 1));
      this.stillHoldTime = canHold ? this.stillHoldTime + dt : Math.max(0, this.stillHoldTime - dt * 2.5);

      const effDt = dt * (1 - this.stillness * 0.84);
      this.time += effDt;

      if (this.silMorph < 1) {
        this.silMorph = clamp(this.silMorph + dt * 2.8, 0, 1);
        if (this.silMorph >= 0.5) this.currentSilhouette = this.targetSilhouette;
      }

      this.gustTimer -= effDt;
      if (this.gustTimer <= 0 && !this.gustActive && act2Mix > 0.85) {
        this.gustActive = true;
        this.gustX = -0.25;
        this.gustTimer = rand(8.0, 12.0);
        audio.playWindGust();
      }
      if (this.gustActive) {
        this.gustX += effDt * 0.42;
        if (this.gustX > 1.35) this.gustActive = false;
      }

      this.glitchTimer -= dt;
      if (this.glitchTimer <= 0 && act2Mix > 0.9) {
        const li = Math.floor(rand(2, this.layers.length));
        const si = Math.floor(rand(0, this.layers[li].stalks.length));
        this.glitchStalk = { li, si, life: 0.095 };
        this.glitchTimer = rand(32, 48);
      }
      if (this.glitchStalk) {
        this.glitchStalk.life -= dt;
        if (this.glitchStalk.life <= 0) this.glitchStalk = null;
      }
      if (this.shakeGlitch > 0) this.shakeGlitch = Math.max(0, this.shakeGlitch - dt);

      const { w, h, mouse } = state;
      const mouseSpeed = Math.hypot(mouse.vx, mouse.vy);
      let rustleAccum = 0;

      for (const layer of this.layers) {
        const stalks = layer.stalks;
        const baseY = layer.yBase * h;
        const stiffness = 12 + layer.depth * 8;
        const damping = 3.2 + layer.depth * 1.4;

        for (let i = 0; i < stalks.length; i++) {
          const s = stalks[i];
          s.growth = lerp(s.growth, clamp(act2Mix * 1.1 + s.seededBoost * 0.5, 0, 1), clamp(dt * 2.2, 0, 1));

          const sx = s.nx * w;
          const gustForce = this.gustActive ? Math.exp(-Math.pow((s.nx - this.gustX) / 0.16, 2)) * 0.56 : 0;
          const windTarget = (Math.sin(this.time * 1.35 + s.nx * 7.5 + s.phase) * 0.17 + gustForce) * (1 - this.stillness * 0.9);

          const dist = Math.hypot(sx - mouse.x, (baseY - s.height * 0.55) - mouse.y);
          if (dist < 115 && mouseSpeed > 15 && !state.uiBlocked) {
            const influence = (1 - dist / 115) * (0.4 + layer.depth * 0.6);
            s.vel += clamp(mouse.vx * 0.0024, -1.7, 1.7) * influence * 14 * dt;
            rustleAccum += influence * Math.min(1, mouseSpeed / 550);

            if (Math.random() < influence * 0.22 && this.pollen.length < 110) {
              this.pollen.push({
                x: sx,
                y: baseY - s.height * rand(0.5, 0.95),
                vx: mouse.vx * 0.12 + rand(-22, 36),
                vy: rand(-58, -16),
                life: 1,
                ch: Math.random() < 0.6 ? "." : "'"
              });
            }
          }

          s.vel += ((windTarget - s.angle) * stiffness - s.vel * damping) * effDt;
          s.angle = clamp(s.angle + s.vel * effDt, -0.95, 0.95);
        }

        for (let i = 1; i < stalks.length - 1; i++) {
          const avg = (stalks[i - 1].angle + stalks[i + 1].angle) * 0.5;
          stalks[i].vel += (avg - stalks[i].angle) * 2.6 * effDt;
        }
      }

      for (const c of this.clouds) {
        c.x += c.speed * effDt;
        if (c.x > 1.15) c.x = -0.15;
      }
      for (const b of this.birds) {
        b.x += b.speed * effDt;
        if (b.x > 1.15) { b.x = -0.1; b.y = rand(0.14, 0.36); }
      }

      // Светлячки: при удержании ЛКМ мощно и плавно летят к курсору по спирали!
      for (const f of this.fireflies) {
        if (this.stillness > 0.08) {
          const dx = mouse.x - f.x;
          const dy = mouse.y - f.y;
          const d = Math.hypot(dx, dy) + 0.001;
          const pull = (460 + Math.min(480, d * 0.95)) * this.stillness;

          if (d > f.orbitR) {
            // Быстрое притяжение к курсору + лёгкая спираль
            f.vx += ((dx / d) * pull - (dy / d) * 140 * f.orbitDir * this.stillness) * dt;
            f.vy += ((dy / d) * pull + (dx / d) * 140 * f.orbitDir * this.stillness) * dt;
          } else {
            // Мягкое кружение вокруг курсора
            const tangX = -(dy / d) * 115 * f.orbitDir;
            const tangY = (dx / d) * 115 * f.orbitDir;
            f.vx = lerp(f.vx, tangX + (dx / d) * (d - f.orbitR) * 3, clamp(dt * 4, 0, 1));
            f.vy = lerp(f.vy, tangY + (dy / d) * (d - f.orbitR) * 3, clamp(dt * 4, 0, 1));
          }
          const damp = Math.pow(0.18, dt);
          f.vx *= damp;
          f.vy *= damp;
          const spd = Math.hypot(f.vx, f.vy);
          if (spd > 520) { f.vx = (f.vx / spd) * 520; f.vy = (f.vy / spd) * 520; }
        } else {
          f.vx = clamp(f.vx + rand(-28, 28) * effDt, -34, 34);
          f.vy = clamp(f.vy + rand(-22, 22) * effDt, -26, 26);
        }

        f.x += f.vx * dt;
        f.y += f.vy * dt;

        if (this.stillness <= 0.1) {
          if (f.x < 0) f.x = w;
          if (f.x > w) f.x = 0;
          if (f.y < h * 0.32) f.y = h * 0.94;
          if (f.y > h) f.y = h * 0.42;
        }
      }

      for (let i = this.pollen.length - 1; i >= 0; i--) {
        const p = this.pollen[i];
        p.x += (p.vx + 12) * effDt;
        p.y += p.vy * effDt;
        p.vy += 12 * effDt;
        p.life -= dt * 0.55;
        if (p.life <= 0) this.pollen.splice(i, 1);
      }

      return {
        rustleLevel: clamp(rustleAccum * 0.04, 0, 0.18),
        rustlePan: (mouse.x / Math.max(1, w)) * 2 - 1,
        stillness: this.stillness
      };
    }

    render(ctx, state, palette, act2Mix) {
      if (act2Mix <= 0.005) return;
      const { w, h } = state;

      ctx.save();
      ctx.globalAlpha = act2Mix;

      // 1. Небо
      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      grad.addColorStop(0, rgb(...palette.skyTop));
      grad.addColorStop(0.55, rgb(...palette.skyMid));
      grad.addColorStop(1, rgb(...palette.skyHor));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // 2. Звёзды и серп луны
      ctx.font = "11px monospace";
      ctx.textAlign = "center";
      if (palette.hasStars) {
        for (const st of this.stars) {
          const tw = 0.28 + 0.58 * (0.5 + 0.5 * Math.sin(this.time * 1.4 + st.phase));
          ctx.fillStyle = rgb(232, 224, 206, tw * 0.65);
          ctx.fillText(st.ch, st.x * w, st.y * h);
        }
      }
      if (palette.hasMoon) {
        ctx.fillStyle = rgb(238, 228, 204, 0.58);
        ["  .--. ", " /  .' ", " | (   ", " \\  '. ", "  '--' "].forEach((line, i) => {
          ctx.fillText(line, w * 0.82, h * 0.18 + i * 12);
        });
      }

      // 3. Облака и птицы
      ctx.fillStyle = rgb(210, 202, 186, 0.16);
      for (const c of this.clouds) ctx.fillText(c.str, c.x * w, c.y * h);

      if (palette.hasBirds) {
        ctx.fillStyle = rgb(225, 208, 182, 0.38);
        for (const b of this.birds) {
          const wing = Math.sin(this.time * 5.2 + b.phase);
          ctx.fillText(wing > 0.3 ? "v" : wing < -0.3 ? "^" : "~", b.x * w, b.y * h);
        }
      }

      // 4. Дальние и ближние холмы + силуэт на горизонте
      const horY = h * 0.65;
      ctx.fillStyle = rgb(...palette.hillFar);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 28) {
        ctx.lineTo(x, horY + Math.sin(x * 0.0042 + 0.7) * 18 + Math.cos(x * 0.009) * 8);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Мягкая дымка над горизонтом
      const mist = ctx.createLinearGradient(0, horY - 24, 0, horY + 70);
      mist.addColorStop(0, rgb(palette.skyHor[0], palette.skyHor[1], palette.skyHor[2], 0));
      mist.addColorStop(0.5, rgb(palette.skyHor[0], palette.skyHor[1], palette.skyHor[2], 0.24));
      mist.addColorStop(1, rgb(palette.hillNear[0], palette.hillNear[1], palette.hillNear[2], 0.85));
      ctx.fillStyle = mist;
      ctx.fillRect(0, horY - 24, w, 94);

      const silLines = SILHOUETTES[this.currentSilhouette] || SILHOUETTES.tree;
      const silX = w * 0.78;
      const silBaseY = horY + Math.sin(silX * 0.0042 + 0.7) * 18 - 4;
      const silAlpha = 0.50 * Math.abs(this.silMorph * 2 - 1);
      ctx.fillStyle = rgb(214, 198, 170, Math.max(0.14, silAlpha));
      silLines.forEach((line, idx) => ctx.fillText(line, silX, silBaseY - (silLines.length - idx) * 11));

      // 5. Пять ГУСТЫХ слоёв пшеничного поля
      for (let li = 0; li < this.layers.length; li++) {
        const layer = this.layers[li];
        const baseY = layer.yBase * h;
        const fontSize = Math.round(9 + layer.depth * 5);
        ctx.font = `${fontSize}px monospace`;

        for (let si = 0; si < layer.stalks.length; si++) {
          const s = layer.stalks[si];
          const curH = s.height * s.growth;
          if (curH < 8) continue;

          const isGlitch =
            (this.glitchStalk && this.glitchStalk.li === li && this.glitchStalk.si === si) ||
            (this.shakeGlitch > 0 && Math.random() < 0.07);
          const sx = s.nx * w;
          const gustLit = this.gustActive ? Math.exp(-Math.pow((s.nx - this.gustX) / 0.16, 2)) : 0;
          const segs = 6 + Math.floor(layer.depth * 6);

          for (let k = 1; k <= segs; k++) {
            const u = k / segs;
            const px = sx + s.angle * curH * u * u * 0.88;
            const py = baseY - curH * u;
            const isEar = u > 0.64;

            let r, g, b;
            if (isGlitch) {
              r = 216; g = 42; b = 58;
            } else if (isEar) {
              const t = clamp(layer.depth * 0.65 + gustLit * 0.75, 0, 1);
              r = lerp(palette.wheatLight[0], palette.wheatTip[0], t);
              g = lerp(palette.wheatLight[1], palette.wheatTip[1], t);
              b = lerp(palette.wheatLight[2], palette.wheatTip[2], t);
            } else {
              const t = clamp(u * 0.55 + layer.depth * 0.45, 0, 1);
              r = lerp(palette.wheatDark[0], palette.wheatMid[0], t);
              g = lerp(palette.wheatDark[1], palette.wheatMid[1], t);
              b = lerp(palette.wheatDark[2], palette.wheatMid[2], t);
            }

            let ch;
            if (isGlitch) ch = ["0", "1", "#", "/", "!"][k % 5];
            else if (u > 0.93) ch = "'";
            else if (isEar) ch = layer.depth > 0.72 ? (k % 2 === 0 ? "¥" : "#") : (layer.depth > 0.4 ? "%" : ":");
            else ch = s.angle > 0.22 ? "/" : s.angle < -0.22 ? "\\" : "|";

            ctx.fillStyle = rgb(r, g, b, 0.34 + layer.depth * 0.62);
            ctx.fillText(ch, px, py);

            // Листик на стебле для ближних слоёв
            if (s.hasLeaf && layer.depth > 0.5 && k === Math.floor(segs * 0.45)) {
              ctx.fillText(s.leafSide > 0 ? "/" : "\\", px + s.leafSide * 6, py - 2);
            }
          }
        }
      }

      // 6. Травяной подлесок у нижнего края
      ctx.font = "11px monospace";
      for (const g of this.grass) {
        const sway = Math.sin(this.time * 1.4 + g.phase) * 4 * (1 - this.stillness * 0.85);
        ctx.fillStyle = rgb(palette.wheatDark[0] + 22, palette.wheatDark[1] + 18, palette.wheatDark[2] + 8, 0.65);
        ctx.fillText(g.ch, g.nx * w + sway, h - g.h * 0.4);
      }

      // 7. Светлячки (с мягким золотистым свечением) и пыльца
      ctx.font = "12px monospace";
      if (palette.hasFireflies) {
        ctx.save();
        ctx.shadowColor = "rgba(255, 224, 130, 0.85)";
        ctx.shadowBlur = 8 + this.stillness * 6;
        for (const f of this.fireflies) {
          const glow = 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(this.time * 3.0 + f.phase));
          const boost = clamp(glow + this.stillness * 0.35, 0, 1);
          ctx.fillStyle = rgb(252, 232, 158, boost * 0.92);
          ctx.fillText(boost > 0.68 ? "*" : "·", f.x, f.y);
        }
        ctx.restore();
      }
      for (const p of this.pollen) {
        ctx.fillStyle = rgb(244, 214, 140, p.life * 0.78);
        ctx.fillText(p.ch, p.x, p.y);
      }

      // 8. Призрачный мирный бутон из светлячков при долгом удержании штиля
      if (this.stillHoldTime > 1.5) {
        const ghostAlpha = clamp((this.stillHoldTime - 1.5) / 1.3, 0, 0.72);
        for (let p = 0; p < 6; p++) {
          const ang = (p / 6) * Math.PI * 2 + this.time * 0.45;
          for (let r = 1; r <= 3; r++) {
            ctx.fillStyle = rgb(250, 230, 168, ghostAlpha * (1 - r * 0.20));
            ctx.fillText(r === 3 ? "." : r === 2 ? ":" : "*",
              state.mouse.x + Math.cos(ang) * r * 14,
              state.mouse.y + Math.sin(ang) * r * 11.5);
          }
        }
        ctx.fillStyle = rgb(255, 244, 200, ghostAlpha);
        ctx.fillText("o", state.mouse.x, state.mouse.y);
      }

      ctx.restore();
    }
  }

  // =========================================================================
  // Адаптивный ASCII-курсор
  // =========================================================================
  class AsciiCursor {
    constructor() {
      this.canvas = document.getElementById("cursor-canvas");
      this.ctx = this.canvas.getContext("2d");
      this.enabled = window.matchMedia("(pointer: fine)").matches;
      this.x = -100;
      this.y = -100;
      this.hovering = false;
      this.trail = [];

      if (this.enabled) {
        document.body.classList.add("custom-cursor");
        document.addEventListener("mouseover", (e) => {
          this.hovering = Boolean(e.target.closest("a, button, .project-row"));
        });
      }
    }

    resize(w, h, dpr) {
      if (!this.enabled) return;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    update(dt, state) {
      if (!this.enabled) return;
      this.x = lerp(this.x, state.mouse.x, clamp(dt * 24, 0, 1));
      this.y = lerp(this.y, state.mouse.y, clamp(dt * 24, 0, 1));
      if (state.phase === "act2") {
        this.trail.push({ x: this.x, y: this.y, life: 1 });
        if (this.trail.length > 14) this.trail.shift();
      }
      for (let i = this.trail.length - 1; i >= 0; i--) {
        this.trail[i].life -= dt * 2.8;
        if (this.trail[i].life <= 0) this.trail.splice(i, 1);
      }
    }

    render(state, act1, act2) {
      if (!this.enabled) return;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, state.w, state.h);
      if (this.x < 0 || this.y < 0) return;

      ctx.font = "12px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      if (this.hovering) {
        ctx.fillStyle = state.phase === "act2" ? rgb(242, 212, 146, 0.92) : rgb(235, 224, 224, 0.92);
        ctx.fillText("[ · ]", this.x, this.y);
        return;
      }
      if (state.phase === "entry") {
        ctx.fillStyle = rgb(220, 210, 212, 0.78);
        ctx.fillText("+", this.x, this.y);
        return;
      }
      if (state.phase === "act1") {
        const g = act1.pulseVal > 0.6 ? (Math.random() - 0.5) * 3 : 0;
        const sp = 11 - act1.overload * 4;
        const isHot = act1.burns.length > 0 || act1.overload > 0.25;
        ctx.fillStyle = isHot ? rgb(218, 56, 72, 0.9) : rgb(212, 202, 206, 0.78);
        ctx.fillText("┌", this.x - sp + g, this.y - sp);
        ctx.fillText("┐", this.x + sp + g, this.y - sp);
        ctx.fillText("└", this.x - sp - g, this.y + sp);
        ctx.fillText("┘", this.x + sp - g, this.y + sp);
        ctx.fillText("·", this.x, this.y);

        if (act1.overload > 0.04) {
          const dots = Math.floor(act1.overload * 12);
          for (let i = 0; i < dots; i++) {
            const a = -Math.PI / 2 + (i / 12) * Math.PI * 2;
            ctx.fillStyle = rgb(228, 62, 78, 0.92);
            ctx.fillText(".", this.x + Math.cos(a) * 19, this.y + Math.sin(a) * 19);
          }
        }
        return;
      }

      for (const t of this.trail) {
        ctx.fillStyle = rgb(240, 208, 134, t.life * 0.42);
        ctx.fillText(".", t.x, t.y);
      }
      ctx.fillStyle = rgb(248, 226, 168, 0.92);
      ctx.fillText("·", this.x, this.y);

      if (act2.stillness > 0.15) {
        const r = 16 + act2.stillness * 12;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + act2.time * 0.6;
          ctx.fillStyle = rgb(244, 218, 152, act2.stillness * 0.58);
          ctx.fillText(".", this.x + Math.cos(a) * r, this.y + Math.sin(a) * r);
        }
      }
    }
  }

  window.App.Act1 = new Act1Scene();
  window.App.Act2 = new Act2Scene();
  window.App.Cursor = new AsciiCursor();
})();
