(function () {
  window.App = window.App || {};
  const { clamp, lerp, easeOutCubic, easeInOutSine, rand, rgb } = window.App.Utils;
  const { SILHOUETTES } = window.App.Config;

  const ORGANIC_CHARS = " .,:;+*?%S#@";
  const WIRE_CHARS = "01+-/|;:";

  // =========================================================================
  // АКТ I: Пиксельный разлом, 3D Z-буферный цветок, лилии и красные лианы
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

      this.seed = {
        petalsOuter: Math.random() < 0.5 ? 5 : 6,
        petalsMid: Math.random() < 0.5 ? 5 : 6,
        petalsInner: Math.random() < 0.5 ? 6 : 7,
        twist: rand(0.28, 0.52),
        ruffle: rand(0.06, 0.12),
        tilt: rand(-0.18, 0.18)
      };

      this.rotX = 0.22;
      this.rotY = 0.0;
      this.targetRotX = 0.22;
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
      this.glitchTimer = rand(1.4, 3.2);
      this.glitchActive = 0;
    }

    startFracture(w, h) {
      this.fractureActive = true;
      this.fractureTime = 0;
      this.fractureBlocks = [];
      const size = Math.max(26, Math.min(54, Math.floor(Math.min(w, h) / 16)));
      const cols = Math.ceil(w / size);
      const rows = Math.ceil(h / size);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = (c + 0.5) * size;
          const cy = (r + 0.5) * size;
          const dist = Math.hypot(cx - w / 2, cy - h / 2) / Math.hypot(w / 2, h / 2);
          const accent = Math.random() < 0.16;
          this.fractureBlocks.push({
            x: c * size,
            y: r * size,
            size,
            vx: (cx - w / 2) * rand(0.15, 0.45) + rand(-40, 40),
            vy: rand(40, 260),
            delay: dist * 0.28 + rand(0, 0.22),
            color: accent ? "#8e2430" : Math.random() < 0.4 ? "#23232b" : "#0b0b0f",
            ch: WIRE_CHARS[(Math.random() * WIRE_CHARS.length) | 0]
          });
        }
      }
    }

    _buildLilies() {
      const list = [];
      for (let i = 0; i < 9; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const lane = Math.floor(i / 2);
        list.push({
          nx: side < 0 ? rand(0.05, 0.30) : rand(0.70, 0.95),
          height: rand(0.32, 0.66),
          lean: side * rand(-0.08, 0.08) + rand(-0.03, 0.03),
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
              reachX: layer === 0 ? rand(0.11, 0.21) : rand(0.07, 0.15),
              spanY: rand(0.55, 0.92),
              freq: rand(2.2, 4.2),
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
        if (this.fractureTime > 1.45) this.fractureActive = false;
      }

      if (state.holding && !this.dissolving && this.time > 0.8) {
        this.overload = clamp(this.overload + dt * 0.42, 0, 1);
      } else {
        this.overload = clamp(this.overload - dt * 0.85, 0, 1);
      }

      const bpm = 68 + this.overload * 78;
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
        this.targetRotY = mx * 0.42;
        this.targetRotX = 0.22 + my * 0.28;
      }
      this.rotX = lerp(this.rotX, this.targetRotX, clamp(dt * 3.2, 0, 1));
      this.rotY = lerp(this.rotY, this.targetRotY, clamp(dt * 3.2, 0, 1));

      for (let i = this.burns.length - 1; i >= 0; i--) {
        this.burns[i].life -= dt * 1.35;
        if (this.burns[i].life <= 0) this.burns.splice(i, 1);
      }

      if (!this.dissolving && this.time > 1.8 && Math.random() < dt * (2.6 + this.pulseVal * 3)) {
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
        this.glitchActive = rand(0.055, 0.088);
        this.glitchTimer = rand(1.9, 4.4) * (1 - this.overload * 0.55);
      }
      if (this.glitchActive > 0) this.glitchActive -= dt;
      if (this.dissolving) this.dissolveT += dt;
    }

    spawnDissolveParticles(state, palette, particles) {
      const { w, h } = state;
      const cx = w * 0.5;
      const cy = h * 0.47;
      const scale = Math.min(w, h) * 0.34;
      const cell = Math.max(9, Math.min(13, Math.floor(Math.min(w, h) / 62)));

      const cols = Math.floor((scale * 2.4) / cell);
      const rows = Math.floor((scale * 2.4) / cell);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sx = cx + (c - cols / 2) * cell;
          const sy = cy + (r - rows / 2) * cell;
          const nx = (sx - cx) / scale;
          const ny = (sy - cy) / scale;
          const rad = Math.hypot(nx, ny);
          if (rad > 1.15 || Math.random() > 0.62) continue;

          const isCore = rad < 0.26;
          const angle = Math.atan2(ny, nx);
          const delay = isCore
            ? 0.82 + rand(0, 0.25)
            : clamp((1.12 - rad) * 0.55 + rand(0, 0.22), 0, 0.72);

          const col = isCore
            ? palette.flowerCore
            : [
                lerp(palette.flowerBase[0], palette.flowerRim[0], clamp(rad, 0, 1)),
                lerp(palette.flowerBase[1], palette.flowerRim[1], clamp(rad, 0, 1)),
                lerp(palette.flowerBase[2], palette.flowerRim[2], clamp(rad, 0, 1))
              ];

          const isSeeder = isCore || Math.random() < 0.28;
          particles.push({
            x: sx,
            y: sy,
            vx: isSeeder ? rand(-70, 95) : rand(45, 220) + Math.cos(angle) * 45,
            vy: isSeeder ? rand(25, 115) : rand(-75, 55),
            r: col[0],
            g: col[1],
            b: col[2],
            ch: ORGANIC_CHARS[Math.min(ORGANIC_CHARS.length - 1, Math.floor(rand(4, ORGANIC_CHARS.length)))],
            delay,
            age: 0,
            life: rand(4.5, 6.8),
            seed: rand(0, 6.28),
            isCore,
            isSeeder,
            seeded: false
          });
        }
      }

      for (let i = 0; i < 95; i++) {
        const left = i % 2 === 0;
        particles.push({
          x: left ? rand(0, w * 0.16) : rand(w * 0.84, w),
          y: rand(0, h),
          vx: left ? rand(25, 120) : rand(-40, 85),
          vy: rand(-35, 35),
          r: 168,
          g: 36,
          b: 52,
          ch: Math.random() < 0.5 ? "~" : "*",
          delay: rand(0, 0.5),
          age: 0,
          life: rand(3.2, 5.2),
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

      if (!this.dissolving || this.dissolveT < 0.95) {
        const flowerFade = this.dissolving ? clamp(1 - this.dissolveT / 0.95, 0, 1) : 1;
        this._renderFlower3D(ctx, w, h, palette, flowerFade);
      }

      if (this.glitchActive > 0 && !this.dissolving) {
        ctx.fillStyle = rgb(165, 32, 48, 0.16);
        ctx.fillRect(0, rand(0.15, 0.85) * h, w, rand(3, 14));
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
              const pr = isTip ? lerp(150, 215, this.pulseVal) : 138;
              const pg = isTip ? lerp(60, 48, this.pulseVal) : 122;
              const pb = isTip ? lerp(76, 62, this.pulseVal) : 132;
              ctx.fillStyle = rgb(pr, pg, pb, alpha * (isTip ? 1.45 : 1.0));
              ctx.fillText(isTip ? "*" : "~", px, py);
            }
          }
        }
      }
    }

    _renderVines(ctx, w, h, state) {
      const grow = easeOutCubic(this.time / 2.5);
      const fade = this.dissolving ? clamp(1 - this.dissolveT * 1.5, 0, 1) : 1;
      if (fade <= 0.01) return;

      const shake = this.overload * 5;
      ctx.font = "12px monospace";
      ctx.textAlign = "center";

      for (const v of this.vines) {
        const segments = 34;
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

    _renderFlower3D(ctx, w, h, palette, flowerFade) {
      const cx = w * 0.5;
      const cy = h * 0.47;
      const scale = Math.min(w, h) * 0.34;
      const cell = Math.max(9, Math.min(13, Math.floor(Math.min(w, h) / 62)));

      const grow = easeOutCubic(this.time / 1.5);
      const bloom = easeInOutSine((this.time - 0.7) / 4.8);
      const wireMix = clamp(1 - (this.time - 0.4) / 2.2, 0, 1);
      const pulseScale = 1 + this.pulseVal * (0.032 + this.overload * 0.045);

      const rx = this.rotX + (this.overload > 0.05 ? (Math.random() - 0.5) * this.overload * 0.06 : 0);
      const ry = this.rotY + this.time * 0.12 + this.seed.tilt;
      const cosX = Math.cos(rx), sinX = Math.sin(rx);
      const cosY = Math.cos(ry), sinY = Math.sin(ry);

      const project = (x, y, z) => {
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const persp = 2.6 / (2.6 - z2 * 0.65);
        return {
          sx: cx + x1 * scale * persp * pulseScale,
          sy: cy + y2 * scale * persp * pulseScale,
          z: z2
        };
      };

      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const zBuf = new Float32Array(cols * rows).fill(-99);
      const drawList = [];

      const plot = (x, y, z, shade, r, g, b, forceChar = null) => {
        const p = project(x, y, z);
        const col = Math.floor(p.sx / cell);
        const row = Math.floor(p.sy / cell);
        if (col < 0 || col >= cols || row < 0 || row >= rows) return;
        const idx = row * cols + col;
        if (p.z <= zBuf[idx]) return;
        zBuf[idx] = p.z;

        let ch = forceChar;
        let rr = r, gg = g, bb = b;
        const nx = (p.sx - cx) / scale;
        const ny = (p.sy - cy) / scale;
        for (const burn of this.burns) {
          if (Math.hypot(nx - burn.nx, ny - burn.ny) < 0.22 * burn.life) {
            rr = 225; gg = 48; bb = 64;
            ch = WIRE_CHARS[((col + row + (this.time * 30) | 0) % WIRE_CHARS.length)];
            break;
          }
        }

        if (!ch) {
          const isWire = wireMix > 0.05 && Math.hypot(x, y) > (1 - wireMix) * 1.15;
          if (isWire) {
            ch = WIRE_CHARS[(col * 3 + row * 7 + (this.time * 12) | 0) % WIRE_CHARS.length];
            rr = lerp(rr, 175, wireMix * 0.7);
            gg = lerp(gg, 185, wireMix * 0.7);
            bb = lerp(bb, 198, wireMix * 0.7);
          } else {
            ch = ORGANIC_CHARS[clamp(Math.floor(shade * (ORGANIC_CHARS.length - 1)), 1, ORGANIC_CHARS.length - 1)];
          }
        }
        drawList.push({ idx, sx: col * cell + cell * 0.5, sy: row * cell + cell * 0.5, ch, rr, gg, bb });
      };

      // 10 нервных нитей снизу чашечки
      const pulseUp = 1 - ((this.pulsePhase * 1.2) % 1);
      for (let t = 0; t < 10; t++) {
        const ang = (t / 10) * Math.PI * 2 + 0.3;
        const spread = 0.22 + (t % 3) * 0.14;
        for (let s = 0; s <= 18; s++) {
          const u = s / 18;
          const sway = Math.sin(u * 4.5 + this.time * 1.6 + t) * 0.09 * u;
          const x = Math.cos(ang) * spread * u + sway;
          const z = Math.sin(ang) * spread * u - 0.15;
          const y = 0.24 + u * 1.05 * grow;
          const imp = Math.exp(-Math.pow((u - pulseUp) / 0.14, 2));
          plot(x, y, z, 0.55 + imp * 0.45, lerp(110, 232, imp), lerp(22, 54, imp), lerp(34, 68, imp), imp > 0.6 ? "*" : (u > 0.5 ? "|" : ":"));
        }
      }

      // 4 слоя 3D-лепестков
      const layers = [
        { count: this.seed.petalsInner, len: 0.36 + 0.20 * bloom, open: 0.25 + 0.55 * bloom, width: 0.28, phase: 0.2, zOff: 0.16 },
        { count: this.seed.petalsMid, len: 0.44 + 0.34 * bloom, open: 0.35 + 0.78 * bloom, width: 0.34, phase: 0.7, zOff: 0.06 },
        { count: this.seed.petalsOuter, len: 0.50 + 0.48 * bloom, open: 0.45 + 1.02 * bloom, width: 0.40, phase: 0.1, zOff: -0.05 },
        { count: this.seed.petalsOuter, len: 0.54 + 0.56 * bloom, open: 0.55 + 1.18 * bloom, width: 0.44, phase: 0.62, zOff: -0.16 }
      ];
      const burnEdge = this.dissolving ? clamp(1.18 - this.dissolveT * 1.45, 0, 1.2) : 2.0;

      for (let li = 0; li < layers.length; li++) {
        const L = layers[li];
        for (let p = 0; p < L.count; p++) {
          const baseAng = (p / L.count) * Math.PI * 2 + L.phase + this.seed.twist * (1 - bloom) * (li + 1);
          const ca = Math.cos(baseAng), sa = Math.sin(baseAng);

          for (let ui = 1; ui <= 16; ui++) {
            const u = ui / 16;
            if (u * L.len > burnEdge) continue;
            const isSpark = this.dissolving && Math.abs(u * L.len - burnEdge) < 0.065;
            const profile = Math.sin(u * Math.PI) * L.width * grow;
            const rLen = u * L.len * grow;
            const curl = Math.pow(u, 1.7) * L.open;

            for (let vi = -9; vi <= 9; vi++) {
              const v = vi / 9;
              const cup = (1 - v * v) * 0.12 * grow;
              const ruffle = Math.sin(v * 3.1 + p + li) * this.seed.ruffle * u * bloom;
              const radial = rLen * Math.sin(curl) + cup;
              const height = -rLen * Math.cos(curl) * 0.65 + L.zOff + ruffle;
              const tang = v * profile;

              const x = ca * radial - sa * tang;
              const y = sa * radial + ca * tang;
              const z = height;

              const rim = Math.exp(-Math.pow((u - 0.88) / 0.18, 2)) + Math.abs(v) * 0.35;
              const light = clamp(0.32 + 0.42 * u + 0.34 * rim + (x * 0.25 - y * 0.2 + z * 0.35), 0.12, 1);

              let rr = lerp(palette.flowerBase[0], palette.flowerRim[0], clamp(rim * 0.75 + u * 0.35, 0, 1));
              let gg = lerp(palette.flowerBase[1], palette.flowerRim[1], clamp(rim * 0.75 + u * 0.35, 0, 1));
              let bb = lerp(palette.flowerBase[2], palette.flowerRim[2], clamp(rim * 0.75 + u * 0.35, 0, 1));

              const pulseTint = this.pulseVal * (1 - u) * 0.55;
              rr = lerp(rr, 215, pulseTint);
              gg = lerp(gg, 36, pulseTint);
              bb = lerp(bb, 54, pulseTint);

              if (isSpark) plot(x, y, z, 1, 255, 246, 224, "*");
              else plot(x, y, z, light, rr, gg, bb);
            }
          }
        }
      }

      // Золотая 3D-сердцевина Фибоначчи
      if ((!this.dissolving || this.dissolveT < 0.86) && grow > 0.15) {
        const goldenAngle = 2.3999632;
        for (let i = 0; i < 42; i++) {
          const frac = i / 42;
          const r = Math.sqrt(frac) * (0.14 + 0.08 * bloom) * grow;
          const theta = i * goldenAngle + this.time * 0.4;
          plot(Math.cos(theta) * r, Math.sin(theta) * r, 0.22 + (1 - frac) * 0.14, 0.55 + 0.45 * (1 - frac),
            palette.flowerCore[0], palette.flowerCore[1], palette.flowerCore[2]);
        }
      }

      ctx.font = `bold ${cell + 1}px monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const seen = new Set();
      for (let i = drawList.length - 1; i >= 0; i--) {
        const d = drawList[i];
        if (seen.has(d.idx)) continue;
        seen.add(d.idx);
        ctx.fillStyle = rgb(d.rr, d.gg, d.bb, flowerFade);
        ctx.fillText(d.ch, d.sx, d.sy);
      }
    }

    _renderFracture(ctx) {
      ctx.font = "13px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const b of this.fractureBlocks) {
        const age = this.fractureTime - b.delay;
        if (age <= 0) {
          ctx.fillStyle = "#040406";
          ctx.fillRect(b.x, b.y, b.size + 1, b.size + 1);
          continue;
        }
        const prog = clamp(age / 0.85, 0, 1);
        if (prog >= 1) continue;
        const x = b.x + b.vx * age;
        const y = b.y + b.vy * age * age * 1.4;
        ctx.globalAlpha = 1 - prog;
        ctx.fillStyle = b.color;
        ctx.fillRect(x, y, b.size, b.size);
        ctx.fillStyle = "rgba(225, 210, 212, 0.55)";
        ctx.fillText(b.ch, x + b.size * 0.5, y + b.size * 0.5);
      }
      ctx.globalAlpha = 1;
    }
  }

  // =========================================================================
  // АКТ II: Живое пшеничное поле, пружинная физика, силуэты и призрак бутона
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
      this.stars = Array.from({ length: 110 }, () => ({
        x: Math.random(),
        y: Math.random() * 0.56,
        phase: rand(0, 6.28),
        ch: Math.random() < 0.72 ? "." : Math.random() < 0.7 ? ":" : "*"
      }));
      this.clouds = Array.from({ length: 5 }, (_, i) => ({
        x: rand(0, 1),
        y: rand(0.08, 0.34),
        speed: rand(0.004, 0.011),
        str: i % 2 === 0 ? " .--==~~==--. " : "  .-~=~-.  "
      }));
      this.birds = Array.from({ length: 6 }, () => ({
        x: rand(-0.2, 1.1),
        y: rand(0.16, 0.38),
        speed: rand(0.018, 0.032),
        phase: rand(0, 6.28)
      }));
      this.fireflies = Array.from({ length: 24 }, () => ({
        x: rand(0, w),
        y: rand(h * 0.45, h * 0.94),
        vx: rand(-14, 14),
        vy: rand(-10, 10),
        phase: rand(0, 6.28)
      }));

      const specs = [
        { depth: 0.20, count: 68, yBase: 0.69, hMin: 36, hMax: 58 },
        { depth: 0.38, count: 62, yBase: 0.75, hMin: 52, hMax: 84 },
        { depth: 0.58, count: 56, yBase: 0.82, hMin: 74, hMax: 118 },
        { depth: 0.80, count: 48, yBase: 0.90, hMin: 102, hMax: 158 },
        { depth: 1.00, count: 38, yBase: 1.01, hMin: 132, hMax: 205 }
      ];
      this.layers = specs.map((spec) => ({
        ...spec,
        stalks: Array.from({ length: spec.count }, (_, i) => ({
          nx: (i + rand(-0.35, 0.35)) / spec.count,
          height: rand(spec.hMin, spec.hMax),
          angle: 0,
          vel: 0,
          phase: rand(0, 6.28),
          growth: 0.25,
          seededBoost: 0
        }))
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

      const canHold = state.holding && act2Mix > 0.75 && !state.uiBlocked;
      this.stillness = lerp(this.stillness, canHold ? 1 : 0, clamp(dt * 3.5, 0, 1));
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
        this.gustTimer = rand(8.5, 12.5);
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
          const gustForce = this.gustActive ? Math.exp(-Math.pow((s.nx - this.gustX) / 0.16, 2)) * 0.52 : 0;
          const windTarget = (Math.sin(this.time * 1.35 + s.nx * 7 + s.phase) * 0.16 + gustForce) * (1 - this.stillness * 0.9);

          const dist = Math.hypot(sx - mouse.x, (baseY - s.height * 0.55) - mouse.y);
          if (dist < 105 && mouseSpeed > 15 && !state.uiBlocked) {
            const influence = (1 - dist / 105) * (0.4 + layer.depth * 0.6);
            s.vel += clamp(mouse.vx * 0.0022, -1.6, 1.6) * influence * 14 * dt;
            rustleAccum += influence * Math.min(1, mouseSpeed / 550);

            if (Math.random() < influence * 0.25 && this.pollen.length < 90) {
              this.pollen.push({
                x: sx,
                y: baseY - s.height * rand(0.5, 0.95),
                vx: mouse.vx * 0.12 + rand(-20, 35),
                vy: rand(-55, -15),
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
          stalks[i].vel += (avg - stalks[i].angle) * 2.4 * effDt;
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
      for (const f of this.fireflies) {
        if (this.stillness > 0.2) {
          const dx = mouse.x - f.x, dy = mouse.y - f.y;
          const d = Math.hypot(dx, dy) + 1;
          if (d > 26) {
            f.vx += (dx / d) * 32 * this.stillness * dt;
            f.vy += (dy / d) * 32 * this.stillness * dt;
          }
          f.vx *= 0.96; f.vy *= 0.96;
        } else {
          f.vx = clamp(f.vx + rand(-18, 18) * effDt, -24, 24);
          f.vy = clamp(f.vy + rand(-14, 14) * effDt, -18, 18);
        }
        f.x = (f.x + f.vx * dt + w) % w;
        f.y += f.vy * dt;
        if (f.y < h * 0.35) f.y = h * 0.92;
        if (f.y > h) f.y = h * 0.45;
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
        rustleLevel: clamp(rustleAccum * 0.045, 0, 0.18),
        rustlePan: (mouse.x / Math.max(1, w)) * 2 - 1,
        stillness: this.stillness
      };
    }

    render(ctx, state, palette, act2Mix) {
      if (act2Mix <= 0.005) return;
      const { w, h } = state;

      ctx.save();
      ctx.globalAlpha = act2Mix;

      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      grad.addColorStop(0, rgb(...palette.skyTop));
      grad.addColorStop(0.55, rgb(...palette.skyMid));
      grad.addColorStop(1, rgb(...palette.skyHor));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.font = "11px monospace";
      ctx.textAlign = "center";
      if (palette.hasStars) {
        for (const st of this.stars) {
          const tw = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(this.time * 1.4 + st.phase));
          ctx.fillStyle = rgb(232, 224, 206, tw * 0.65);
          ctx.fillText(st.ch, st.x * w, st.y * h);
        }
      }
      if (palette.hasMoon) {
        ctx.fillStyle = rgb(238, 228, 204, 0.55);
        ["  .--. ", " /  .' ", " | (   ", " \\  '. ", "  '--' "].forEach((line, i) => {
          ctx.fillText(line, w * 0.82, h * 0.18 + i * 12);
        });
      }

      ctx.fillStyle = rgb(210, 202, 186, 0.16);
      for (const c of this.clouds) ctx.fillText(c.str, c.x * w, c.y * h);

      if (palette.hasBirds) {
        ctx.fillStyle = rgb(225, 208, 182, 0.38);
        for (const b of this.birds) {
          const wing = Math.sin(this.time * 5.2 + b.phase);
          ctx.fillText(wing > 0.3 ? "v" : wing < -0.3 ? "^" : "~", b.x * w, b.y * h);
        }
      }

      const horY = h * 0.66;
      ctx.fillStyle = rgb(...palette.hillFar);
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 32) {
        ctx.lineTo(x, horY + Math.sin(x * 0.0042 + 0.7) * 18 + Math.cos(x * 0.009) * 8);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      const silLines = SILHOUETTES[this.currentSilhouette] || SILHOUETTES.tree;
      const silX = w * 0.78;
      const silBaseY = horY + Math.sin(silX * 0.0042 + 0.7) * 18 - 4;
      const silAlpha = 0.45 * Math.abs(this.silMorph * 2 - 1);
      ctx.fillStyle = rgb(214, 198, 170, Math.max(0.12, silAlpha));
      silLines.forEach((line, idx) => ctx.fillText(line, silX, silBaseY - (silLines.length - idx) * 11));

      for (let li = 0; li < this.layers.length; li++) {
        const layer = this.layers[li];
        const baseY = layer.yBase * h;
        ctx.font = `${Math.round(9 + layer.depth * 5)}px monospace`;

        for (let si = 0; si < layer.stalks.length; si++) {
          const s = layer.stalks[si];
          const curH = s.height * s.growth;
          if (curH < 8) continue;

          const isGlitch =
            (this.glitchStalk && this.glitchStalk.li === li && this.glitchStalk.si === si) ||
            (this.shakeGlitch > 0 && Math.random() < 0.08);
          const sx = s.nx * w;
          const gustLit = this.gustActive ? Math.exp(-Math.pow((s.nx - this.gustX) / 0.16, 2)) : 0;
          const segs = 5 + Math.floor(layer.depth * 5);

          for (let k = 1; k <= segs; k++) {
            const u = k / segs;
            const px = sx + s.angle * curH * u * u * 0.85;
            const py = baseY - curH * u;
            const isEar = u > 0.68;

            let r, g, b;
            if (isGlitch) {
              r = 212; g = 42; b = 58;
            } else if (isEar) {
              const t = clamp(layer.depth * 0.65 + gustLit * 0.65, 0, 1);
              r = lerp(palette.wheatLight[0], palette.wheatTip[0], t);
              g = lerp(palette.wheatLight[1], palette.wheatTip[1], t);
              b = lerp(palette.wheatLight[2], palette.wheatTip[2], t);
            } else {
              const t = clamp(u * 0.6 + layer.depth * 0.4, 0, 1);
              r = lerp(palette.wheatDark[0], palette.wheatMid[0], t);
              g = lerp(palette.wheatDark[1], palette.wheatMid[1], t);
              b = lerp(palette.wheatDark[2], palette.wheatMid[2], t);
            }

            let ch;
            if (isGlitch) ch = ["0", "1", "#", "/", "!"][k % 5];
            else if (u > 0.92) ch = "'";
            else if (isEar) ch = layer.depth > 0.65 ? (k % 2 === 0 ? "%" : "#") : ":";
            else ch = s.angle > 0.22 ? "/" : s.angle < -0.22 ? "\\" : "|";

            ctx.fillStyle = rgb(r, g, b, 0.38 + layer.depth * 0.56);
            ctx.fillText(ch, px, py);
          }
        }
      }

      ctx.font = "11px monospace";
      if (palette.hasFireflies) {
        for (const f of this.fireflies) {
          const glow = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(this.time * 2.6 + f.phase));
          ctx.fillStyle = rgb(246, 224, 148, glow * 0.8);
          ctx.fillText(glow > 0.72 ? "*" : ".", f.x, f.y);
        }
      }
      for (const p of this.pollen) {
        ctx.fillStyle = rgb(244, 214, 140, p.life * 0.75);
        ctx.fillText(p.ch, p.x, p.y);
      }

      if (this.stillHoldTime > 1.8) {
        const ghostAlpha = clamp((this.stillHoldTime - 1.8) / 1.4, 0, 0.62);
        for (let p = 0; p < 6; p++) {
          const ang = (p / 6) * Math.PI * 2 + this.time * 0.4;
          for (let r = 1; r <= 3; r++) {
            ctx.fillStyle = rgb(246, 226, 166, ghostAlpha * (1 - r * 0.22));
            ctx.fillText(r === 3 ? "." : r === 2 ? ":" : "*",
              state.mouse.x + Math.cos(ang) * r * 12,
              state.mouse.y + Math.sin(ang) * r * 10.2);
          }
        }
        ctx.fillStyle = rgb(255, 240, 195, ghostAlpha);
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
        const r = 14 + act2.stillness * 10;
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + act2.time * 0.5;
          ctx.fillStyle = rgb(244, 218, 152, act2.stillness * 0.55);
          ctx.fillText(".", this.x + Math.cos(a) * r, this.y + Math.sin(a) * r);
        }
      }
    }
  }

  window.App.Act1 = new Act1Scene();
  window.App.Act2 = new Act2Scene();
  window.App.Cursor = new AsciiCursor();
})();
