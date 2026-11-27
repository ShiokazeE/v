(function () {
  window.App = window.App || {};
  const { clamp, lerp, rgb } = window.App.Utils;
  const POLLEN_GLYPHS = ".:*+/~";

  class CardUI {
    constructor() {
      this.profile = window.App.Config.loadProfile();
      this.cardEl = document.getElementById("card");
      this.controlsEl = document.getElementById("corner-controls");
      this.drawerEl = document.getElementById("editor-drawer");
      this.revealed = false;
      this.timers = [];
      this._bindEditor();
      this.renderCard(false);
    }

    _clearTimers() {
      this.timers.forEach((id) => { clearTimeout(id); clearInterval(id); });
      this.timers = [];
    }

    renderCard(animatePollen = false) {
      this._clearTimers();
      const p = this.profile;
      const nameEl = document.getElementById("card-name");
      const roleEl = document.getElementById("card-role");
      const bioEl = document.getElementById("card-bio");
      const listEl = document.getElementById("card-projects");
      const linksEl = document.getElementById("card-links");

      nameEl.textContent = p.name;
      roleEl.textContent = p.role;
      bioEl.textContent = p.bio;

      const animTargets = [nameEl, roleEl, bioEl];

      listEl.innerHTML = "";
      p.projects.forEach((proj) => {
        const li = document.createElement("li");
        li.className = "project-item";

        const a = document.createElement("a");
        a.className = "project-row";
        a.href = proj.url || "#";
        a.target = "_blank";
        a.rel = "noopener noreferrer";

        const titleSpan = document.createElement("span");
        titleSpan.className = "project-title";
        titleSpan.textContent = proj.title;

        const metaSpan = document.createElement("span");
        metaSpan.className = "project-meta";
        metaSpan.textContent = proj.meta || "";

        a.appendChild(titleSpan);
        a.appendChild(metaSpan);
        animTargets.push(titleSpan);

        const desc = document.createElement("div");
        desc.className = "project-desc";
        desc.textContent = proj.desc || "";

        li.addEventListener("mouseenter", () => window.App.Act2.setSilhouette(proj.silhouette || "tree"));
        li.addEventListener("mouseleave", () => window.App.Act2.setSilhouette("tree"));
        li.addEventListener("click", (e) => {
          if (!proj.url || proj.url === "#") {
            e.preventDefault();
            li.classList.toggle("open");
          }
        });

        li.appendChild(a);
        if (proj.desc) li.appendChild(desc);
        listEl.appendChild(li);
      });

      linksEl.innerHTML = "";
      if (p.email) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "card-link";
        btn.textContent = p.email;
        btn.addEventListener("click", () => {
          navigator.clipboard?.writeText(p.email).catch(() => {});
          btn.textContent = "скопировано";
          setTimeout(() => (btn.textContent = p.email), 1500);
        });
        linksEl.appendChild(btn);
        animTargets.push(btn);
      }
      if (p.github) {
        const l = this._makeLink("github", p.github, "terminal");
        linksEl.appendChild(l);
        animTargets.push(l);
      }
      if (p.telegram) {
        const l = this._makeLink("telegram", p.telegram, "tower");
        linksEl.appendChild(l);
        animTargets.push(l);
      }

      if (animatePollen) {
        animTargets.forEach((el, idx) => this._scrambleReveal(el, idx * 90));
      }
    }

    _makeLink(label, href, sil) {
      const a = document.createElement("a");
      a.className = "card-link";
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = label;
      a.addEventListener("mouseenter", () => window.App.Act2.setSilhouette(sil));
      a.addEventListener("mouseleave", () => window.App.Act2.setSilhouette("tree"));
      return a;
    }

    _scrambleReveal(el, delayMs) {
      const finalTxt = el.textContent;
      if (!finalTxt) return;
      el.textContent = finalTxt.replace(/\S/g, () => POLLEN_GLYPHS[(Math.random() * POLLEN_GLYPHS.length) | 0]);
      const tId = setTimeout(() => {
        let frame = 0;
        const iId = setInterval(() => {
          frame++;
          const prog = frame / 22;
          let out = "";
          for (let i = 0; i < finalTxt.length; i++) {
            const ch = finalTxt[i];
            out += ch === " " ? " " : (i / finalTxt.length < prog ? ch : POLLEN_GLYPHS[(Math.random() * POLLEN_GLYPHS.length) | 0]);
          }
          el.textContent = out;
          if (frame >= 22) {
            el.textContent = finalTxt;
            clearInterval(iId);
          }
        }, 28);
        this.timers.push(iId);
      }, delayMs);
      this.timers.push(tId);
    }

    showAct2UI() {
      if (this.revealed) return;
      this.revealed = true;
      this.cardEl.classList.add("visible");
      this.cardEl.setAttribute("aria-hidden", "false");
      this.controlsEl.classList.add("visible");
      this.renderCard(true);
    }

    hideAct2UI() {
      this._clearTimers();
      this.revealed = false;
      this.cardEl.classList.remove("visible");
      this.cardEl.setAttribute("aria-hidden", "true");
      this.controlsEl.classList.remove("visible");
      this.closeEditor();
    }

    openEditor() {
      this._fillEditor();
      this.drawerEl.classList.add("open");
      this.drawerEl.setAttribute("aria-hidden", "false");
    }

    closeEditor() {
      this.drawerEl.classList.remove("open");
      this.drawerEl.setAttribute("aria-hidden", "true");
    }

    isEditorOpen() {
      return this.drawerEl.classList.contains("open");
    }

    _fillEditor() {
      const p = this.profile;
      document.getElementById("ed-name").value = p.name || "";
      document.getElementById("ed-role").value = p.role || "";
      document.getElementById("ed-bio").value = p.bio || "";
      document.getElementById("ed-email").value = p.email || "";
      document.getElementById("ed-github").value = p.github || "";
      document.getElementById("ed-telegram").value = p.telegram || "";
      this._renderEditorProjects();
    }

    _renderEditorProjects() {
      const wrap = document.getElementById("ed-projects-list");
      wrap.innerHTML = "";
      this.profile.projects.forEach((proj, idx) => {
        const box = document.createElement("div");
        box.className = "ed-proj-card";
        box.innerHTML = `
          <div class="ed-proj-row">
            <input data-k="title" placeholder="название" value="${this._esc(proj.title)}" />
            <input data-k="meta" placeholder="стек" value="${this._esc(proj.meta || "")}" />
          </div>
          <div class="ed-proj-row">
            <input data-k="desc" placeholder="описание" value="${this._esc(proj.desc || "")}" />
          </div>
          <div class="ed-proj-row">
            <input data-k="url" placeholder="https://..." value="${this._esc(proj.url || "")}" />
            <select data-k="silhouette">
              ${["tree", "pylon", "lighthouse", "tower", "terminal"]
                .map((s) => `<option value="${s}" ${proj.silhouette === s ? "selected" : ""}>${s}</option>`)
                .join("")}
            </select>
            <button type="button" class="small-btn danger" data-del="${idx}">×</button>
          </div>
        `;
        box.querySelectorAll("input, select").forEach((inp) => {
          inp.addEventListener("input", () => { this.profile.projects[idx][inp.dataset.k] = inp.value; });
        });
        box.querySelector("[data-del]").addEventListener("click", () => {
          this.profile.projects.splice(idx, 1);
          this._renderEditorProjects();
        });
        wrap.appendChild(box);
      });
    }

    _bindEditor() {
      document.getElementById("editor-close").addEventListener("click", () => this.closeEditor());
      document.getElementById("ed-add-project").addEventListener("click", () => {
        this.profile.projects.push({ title: "new-project", meta: "web", desc: "", url: "", silhouette: "tree" });
        this._renderEditorProjects();
      });
      document.getElementById("ed-save").addEventListener("click", () => {
        this.profile.name = document.getElementById("ed-name").value.trim() || "shiokaze";
        this.profile.role = document.getElementById("ed-role").value.trim();
        this.profile.bio = document.getElementById("ed-bio").value.trim();
        this.profile.email = document.getElementById("ed-email").value.trim();
        this.profile.github = document.getElementById("ed-github").value.trim();
        this.profile.telegram = document.getElementById("ed-telegram").value.trim();
        window.App.Config.saveProfile(this.profile);
        this.renderCard(false);
        this.closeEditor();
      });
      document.getElementById("ed-reset").addEventListener("click", () => {
        this.profile = window.App.Config.resetProfile();
        this._fillEditor();
        this.renderCard(false);
      });
    }

    _esc(str) {
      return String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
    }
  }

  const UI = new CardUI();
  window.App.UI = UI;

  // =========================================================================
  // Главный цикл, переходы и управление
  // =========================================================================
  const canvas = document.getElementById("scene-canvas");
  const ctx = canvas.getContext("2d");
  const entryScreen = document.getElementById("entry-screen");
  const entryBtn = document.getElementById("entry-btn");

  const TIME_MODES = ["auto", "night", "dusk", "day"];
  let timeModeIdx = 0;

  const state = {
    w: window.innerWidth,
    h: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    phase: "entry", // entry | act1 | dissolve | act2
    act2Mix: 0,
    holding: false,
    dragging: false,
    uiBlocked: false,
    mouse: { x: window.innerWidth / 2, y: window.innerHeight / 2, vx: 0, vy: 0, lastX: 0, lastY: 0 },
    shakeAccum: 0
  };

  let particles = [];

  function getActivePalette() {
    const mode = TIME_MODES[timeModeIdx] === "auto"
      ? window.App.Utils.detectTimeMode()
      : TIME_MODES[timeModeIdx];
    return window.App.Config.PALETTES[mode];
  }

  function resize() {
    state.w = window.innerWidth;
    state.h = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(state.w * state.dpr);
    canvas.height = Math.floor(state.h * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    window.App.Cursor.resize(state.w, state.h, state.dpr);
    window.App.Act2.init(state.w, state.h);
  }

  function beginExperience() {
    if (state.phase !== "entry") return;
    entryScreen.classList.add("hidden");
    window.App.Audio.init();
    window.App.Audio.playFracture();
    window.App.Act1.reset();
    window.App.Act1.startFracture(state.w, state.h);
    particles = [];
    state.act2Mix = 0;
    state.phase = "act1";
  }

  function triggerDissolve(fromOverload = false) {
    if (state.phase !== "act1" || window.App.Act1.dissolving) return;
    window.App.Act1.dissolving = true;
    window.App.Act1.dissolveT = 0;
    if (fromOverload) window.App.Audio.playExhale();
    window.App.Act1.spawnDissolveParticles(state, getActivePalette(), particles);
    state.phase = "dissolve";
  }

  function replay() {
    UI.hideAct2UI();
    window.App.Audio.playFracture();
    window.App.Act1.reset();
    window.App.Act1.startFracture(state.w, state.h);
    window.App.Act2.init(state.w, state.h);
    particles = [];
    state.act2Mix = 0;
    state.phase = "act1";
  }

  entryBtn.addEventListener("click", beginExperience);
  entryScreen.addEventListener("click", (e) => { if (e.target === entryScreen) beginExperience(); });
  document.getElementById("btn-replay").addEventListener("click", replay);
  document.getElementById("btn-audio").addEventListener("click", (e) => {
    window.App.Audio.init();
    e.currentTarget.classList.toggle("muted", window.App.Audio.toggleMute());
  });
  document.getElementById("btn-time").addEventListener("click", () => {
    timeModeIdx = (timeModeIdx + 1) % TIME_MODES.length;
  });
  document.getElementById("btn-edit").addEventListener("click", () => UI.openEditor());

  window.addEventListener("keydown", (e) => {
    if (UI.isEditorOpen()) {
      if (e.key === "Escape") UI.closeEditor();
      return;
    }
    if (state.phase === "entry" && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      beginExperience();
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "r" || k === "к") replay();
    if (k === "m" || k === "ь") {
      document.getElementById("btn-audio").classList.toggle("muted", window.App.Audio.toggleMute());
    }
    if (k === "t" || k === "е") timeModeIdx = (timeModeIdx + 1) % TIME_MODES.length;
    if (k === "e" || k === "у") UI.openEditor();
  });

  window.addEventListener("pointerdown", (e) => {
    state.uiBlocked = Boolean(e.target.closest("#card, #corner-controls, #editor-drawer, #entry-screen"));
    if (state.uiBlocked) return;
    state.holding = true;
    state.mouse.lastX = e.clientX;
    state.mouse.lastY = e.clientY;
    if (state.phase === "act1" && e.button === 2) state.dragging = true;
  });

  window.addEventListener("pointermove", (e) => {
    const x = e.clientX, y = e.clientY;
    state.mouse.vx = (x - state.mouse.x) * 30;
    state.mouse.vy = (y - state.mouse.y) * 30;
    state.mouse.x = x;
    state.mouse.y = y;

    const speed = Math.hypot(state.mouse.vx, state.mouse.vy);
    if (state.phase === "act2" && speed > 2200) {
      state.shakeAccum += 0.35;
      if (state.shakeAccum > 1.2) {
        window.App.Act2.triggerShakeGlitch();
        state.shakeAccum = 0;
      }
    }

    if (state.phase === "act1") {
      if (state.dragging) {
        window.App.Act1.targetRotY += (x - state.mouse.lastX) * 0.008;
        window.App.Act1.targetRotX += (y - state.mouse.lastY) * 0.008;
      } else {
        const scale = Math.min(state.w, state.h) * 0.34;
        const nx = (x - state.w * 0.5) / scale;
        const ny = (y - state.h * 0.46) / scale;
        if (Math.hypot(nx, ny) < 0.85 && speed > 180) {
          window.App.Act1.addBurn(nx, ny, window.App.Audio);
        }
      }
    }
    state.mouse.lastX = x;
    state.mouse.lastY = y;
  });

  window.addEventListener("pointerup", () => {
    if (state.phase === "act1" && state.holding && window.App.Act1.overload > 0.35) {
      triggerDissolve(true);
    }
    state.holding = false;
    state.dragging = false;
  });

  window.addEventListener("contextmenu", (e) => { if (state.phase === "act1") e.preventDefault(); });
  window.addEventListener("resize", resize);

  function updateAndRenderParticles(dt, palette) {
    if (!particles.length) return;
    ctx.font = "11px monospace";
    ctx.textAlign = "center";

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age < p.delay) continue;

      const t = (p.age - p.delay) / p.life;
      if (t >= 1) {
        particles.splice(i, 1);
        continue;
      }

      p.x += (p.vx * (0.65 + t * 0.7) + Math.sin(p.age * 2.4 + p.seed) * 28) * dt;
      p.y += (p.vy + Math.cos(p.age * 2.0 + p.seed) * 22) * dt;

      if (p.isSeeder && !p.seeded && p.y >= state.h * 0.78) {
        p.seeded = true;
        window.App.Act2.seedAt(p.x, state.w);
      }

      const warm = clamp(state.act2Mix * 1.2 + t * 0.6, 0, 1);
      const r = lerp(p.r, palette.wheatTip[0], warm);
      const g = lerp(p.g, palette.wheatTip[1], warm);
      const b = lerp(p.b, palette.wheatTip[2], warm);
      ctx.fillStyle = rgb(r, g, b, Math.pow(1 - t, 1.35));
      ctx.fillText(t > 0.72 ? "." : t > 0.45 ? ":" : p.ch, p.x, p.y);
    }
  }

  let lastTs = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    state.mouse.vx *= 0.86;
    state.mouse.vy *= 0.86;
    state.shakeAccum = Math.max(0, state.shakeAccum - dt * 1.2);

    ctx.fillStyle = "#040406";
    ctx.fillRect(0, 0, state.w, state.h);

    // Пока пользователь на экране входа — НИЧЕГО лишнего не рисуем!
    if (state.phase !== "entry") {
      const palette = getActivePalette();

      if (state.phase === "act1") {
        window.App.Act1.update(dt, state, window.App.Audio);
        if (window.App.Act1.time >= 8.5) triggerDissolve(false);
      } else if (state.phase === "dissolve") {
        window.App.Act1.update(dt, state, window.App.Audio);
        state.act2Mix = clamp(state.act2Mix + dt * 0.24, 0, 1);
        if (state.act2Mix >= 0.72) UI.showAct2UI();
        if (state.act2Mix >= 1) state.phase = "act2";
      } else if (state.phase === "act2") {
        state.act2Mix = 1;
      }

      const fieldAudio = window.App.Act2.update(dt, state, window.App.Audio, state.act2Mix) || {
        rustleLevel: 0, rustlePan: 0, stillness: 0
      };

      window.App.Audio.update({
        act2Mix: state.act2Mix,
        overload: state.phase === "act1" ? window.App.Act1.overload : 0,
        rustleLevel: fieldAudio.rustleLevel,
        rustlePan: fieldAudio.rustlePan,
        stillness: fieldAudio.stillness
      });

      window.App.Act2.render(ctx, state, palette, state.act2Mix);
      window.App.Act1.render(ctx, state, palette, clamp(1 - state.act2Mix * 1.15, 0, 1));
      updateAndRenderParticles(dt, palette);
    }

    window.App.Cursor.update(dt, state);
    window.App.Cursor.render(state, window.App.Act1, window.App.Act2);

    requestAnimationFrame(tick);
  }

  resize();
  requestAnimationFrame(tick);
})();
