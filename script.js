(() => {
  'use strict';

  const canvas = document.getElementById('ascii-bloom');
  if (!(canvas instanceof HTMLCanvasElement)) return;

  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const mobile = window.matchMedia('(max-width: 700px)').matches;
  const lowPower = (navigator.deviceMemory && navigator.deviceMemory <= 4)
    || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

  // Fewer character cells on phones and low-power devices keeps the render budget predictable.
  const columns = mobile ? (lowPower ? 30 : 36) : (lowPower ? 50 : 64);
  const targetFps = mobile ? (lowPower ? 18 : 24) : (lowPower ? 24 : 30);
  const frameInterval = 1000 / targetFps;
  const glyphs = ' .,:;irsXA253hMHGS#9B&@';
  const shadeColors = ['#914365', '#c86b92', '#ed9abe', '#ffe0ed'];
  const glyphWidth = 28;
  const glyphHeight = 36;
  const atlas = createGlyphAtlas();

  let width = 1;
  let height = 1;
  let dpr = 1;
  let cellWidth = 8;
  let cellHeight = 11;
  let rows = 1;
  let depthBuffer = new Float32Array(1);
  let glyphBuffer = new Uint8Array(1);
  let shadeBuffer = new Uint8Array(1);
  let geometry = createBloomGeometry();
  let animationFrame = 0;
  let lastFrameTime = 0;
  let elapsed = 0;
  let visible = true;
  let pointerX = 0;
  let pointerY = 0;
  let targetPointerX = 0;
  let targetPointerY = 0;

  function createGlyphAtlas() {
    const source = document.createElement('canvas');
    source.width = glyphs.length * glyphWidth;
    source.height = glyphHeight * shadeColors.length;
    const g = source.getContext('2d');
    g.font = '27px Consolas, "Liberation Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';

    for (let shade = 0; shade < shadeColors.length; shade += 1) {
      g.fillStyle = shadeColors[shade];
      for (let index = 0; index < glyphs.length; index += 1) {
        const char = glyphs[index];
        if (char !== ' ') g.fillText(char, index * glyphWidth + glyphWidth / 2, shade * glyphHeight + 28);
      }
    }
    return source;
  }

  // Fixed geometry: petal points are created once, not regenerated every frame.
  function createBloomGeometry() {
    const points = [];
    const layers = [
      { petals: 9, length: 1.00, width: 0.43, base: 0.12, z: -0.14, offset: 0.00, twist: 0.24 },
      { petals: 8, length: 0.80, width: 0.37, base: 0.08, z: -0.015, offset: 0.20, twist: 0.30 },
      { petals: 7, length: 0.59, width: 0.30, base: 0.045, z: 0.10, offset: 0.42, twist: 0.37 },
      { petals: 6, length: 0.39, width: 0.235, base: 0.015, z: 0.20, offset: 0.11, twist: 0.46 }
    ];

    for (let layerIndex = 0; layerIndex < layers.length; layerIndex += 1) {
      const layer = layers[layerIndex];
      const sSteps = 29;
      const acrossSteps = 13;

      for (let petal = 0; petal < layer.petals; petal += 1) {
        const baseAngle = petal / layer.petals * Math.PI * 2 + layer.offset;
        const cos = Math.cos(baseAngle);
        const sin = Math.sin(baseAngle);

        for (let si = 1; si <= sSteps; si += 1) {
          const s = si / sSteps;
          const edgeShape = Math.pow(Math.sin(Math.PI * s), 0.72);
          const radius = layer.base + layer.length * s;
          const angle = baseAngle + layer.twist * s;
          const ca = Math.cos(angle);
          const sa = Math.sin(angle);
          const widthAtS = layer.width * edgeShape;

          for (let vi = 0; vi < acrossSteps; vi += 1) {
            const v = (vi / (acrossSteps - 1)) * 2 - 1;
            const side = v * widthAtS;
            const x = radius * ca - side * sa;
            const y = radius * sa + side * ca;
            const curl = 0.15 * Math.sin(Math.PI * s) + 0.11 * v * v * edgeShape;
            const fold = 0.035 * Math.sin((s * 2.7 + petal * 0.17) * Math.PI) * (1 - Math.abs(v));
            const z = layer.z + curl + fold - 0.055 * s;

            // Approximate a petal normal for inexpensive directional shading.
            const normalRadial = -0.23 * Math.cos(Math.PI * s) - 0.08;
            const normalSide = -v * 0.26;
            const nx = normalRadial * ca - normalSide * sa;
            const ny = normalRadial * sa + normalSide * ca;
            const nz = 0.94;

            points.push({ x, y, z, nx, ny, nz, variation: ((si * 7 + vi * 13 + petal * 17 + layerIndex * 11) % 9) / 8 });
          }
        }
      }
    }

    // A small curled centre makes the flower read as a rose instead of a flat radial disk.
    for (let ring = 0; ring < 6; ring += 1) {
      const radius = 0.025 + ring * 0.037;
      const count = 22 + ring * 5;
      for (let i = 0; i < count; i += 1) {
        const angle = i / count * Math.PI * 2 + ring * 0.63;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        const z = 0.28 + ring * 0.012 + 0.025 * Math.sin(angle * 3);
        points.push({ x, y, z, nx: x * -0.4, ny: y * -0.4, nz: 1, variation: (i % 7) / 6 });
      }
    }
    return points;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);

    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cellWidth = width / columns;
    cellHeight = cellWidth * 1.42;
    rows = Math.max(1, Math.floor(height / cellHeight));
    const size = columns * rows;
    depthBuffer = new Float32Array(size);
    glyphBuffer = new Uint8Array(size);
    shadeBuffer = new Uint8Array(size);
  }


  function render(time) {
    if (!visible) {
      animationFrame = 0;
      return;
    }

    animationFrame = window.requestAnimationFrame(render);
    if (time - lastFrameTime < frameInterval && !reduceMotion.matches) return;
    const delta = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.06) : 0;
    lastFrameTime = time;
    elapsed += delta;

    if (reduceMotion.matches) elapsed = 0;
    if (finePointer && !mobile) {
      pointerX += (targetPointerX - pointerX) * 0.035;
      pointerY += (targetPointerY - pointerY) * 0.035;
    }

    depthBuffer.fill(-Infinity);
    glyphBuffer.fill(0);
    shadeBuffer.fill(0);

    const angleY = reduceMotion.matches ? 0.22 : elapsed * 0.20;
    const angleX = 0.20 + (finePointer ? pointerY * 0.12 : 0) + Math.sin(elapsed * 0.29) * 0.025;
    const angleZ = Math.sin(elapsed * 0.16) * 0.12 + (finePointer ? pointerX * 0.10 : 0);
    const cosY = Math.cos(angleY), sinY = Math.sin(angleY);
    const cosX = Math.cos(angleX), sinX = Math.sin(angleX);
    const cosZ = Math.cos(angleZ), sinZ = Math.sin(angleZ);
    const scale = Math.min(width, height) * 0.325;
    const centerX = width * 0.5;
    const centerY = height * 0.48;
    const focal = 4.4;
    const lightX = -0.36, lightY = -0.48, lightZ = 0.80;

    for (let i = 0; i < geometry.length; i += 1) {
      const p = geometry[i];
      // Inline rotation avoids allocating temporary arrays for every point.
      const xz = p.x * cosZ - p.y * sinZ;
      const yz = p.x * sinZ + p.y * cosZ;
      const x = xz * cosY + p.z * sinY;
      const z = -xz * sinY + p.z * cosY;
      const y = yz * cosX - z * sinX;
      const depth = yz * sinX + z * cosX;
      const perspective = focal / (focal - depth);
      const screenX = centerX + x * perspective * scale;
      const screenY = centerY + y * perspective * scale;
      const col = (screenX / cellWidth) | 0;
      const row = (screenY / cellHeight) | 0;
      if (col < 0 || col >= columns || row < 0 || row >= rows) continue;

      const cell = row * columns + col;
      if (depth <= depthBuffer[cell]) continue;
      depthBuffer[cell] = depth;

      const nxz = p.nx * cosZ - p.ny * sinZ;
      const nyz = p.nx * sinZ + p.ny * cosZ;
      const nx = nxz * cosY + p.nz * sinY;
      const nz1 = -nxz * sinY + p.nz * cosY;
      const ny = nyz * cosX - nz1 * sinX;
      const nz = nyz * sinX + nz1 * cosX;
      const diffuse = Math.max(0, nx * lightX + ny * lightY + nz * lightZ);
      const rim = 0.5 + 0.5 * Math.sin((p.x * 8 + p.y * 5) + elapsed * 0.18);
      const intensity = Math.max(0.08, Math.min(1, 0.22 + diffuse * 0.72 + (rim - 0.5) * 0.10 + p.variation * 0.07));

      glyphBuffer[cell] = Math.min(glyphs.length - 1, Math.floor(intensity * (glyphs.length - 1)));
      shadeBuffer[cell] = intensity > 0.82 ? 3 : intensity > 0.58 ? 2 : intensity > 0.34 ? 1 : 0;
    }

    ctx.clearRect(0, 0, width, height);
    const glyphW = cellWidth;
    const glyphH = cellHeight;
    for (let row = 0; row < rows; row += 1) {
      const y = row * glyphH;
      const rowOffset = row * columns;
      for (let col = 0; col < columns; col += 1) {
        const cell = rowOffset + col;
        const glyph = glyphBuffer[cell];
        if (glyph === 0) continue;
        const shade = shadeBuffer[cell];
        ctx.drawImage(
          atlas,
          glyph * glyphWidth, shade * glyphHeight, glyphWidth, glyphHeight,
          col * glyphW, y, glyphW + 0.25, glyphH + 0.25
        );
      }
    }

    if (reduceMotion.matches) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = 0;
    }
  }

  function start() {
    if (!animationFrame && visible && !reduceMotion.matches) {
      lastFrameTime = 0;
      animationFrame = window.requestAnimationFrame(render);
    } else if (reduceMotion.matches) {
      render(performance.now());
    }
  }

  function stop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    lastFrameTime = 0;
  }

  if (finePointer && !mobile) {
    window.addEventListener('pointermove', (event) => {
      targetPointerX = (event.clientX / window.innerWidth - 0.5) * 2;
      targetPointerY = (event.clientY / window.innerHeight - 0.5) * 2;
    }, { passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    if (visible) start();
    else stop();
  });

  const observer = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting && !document.hidden;
    if (visible) start();
    else stop();
  }, { threshold: 0.01 });
  observer.observe(canvas);

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (!animationFrame) start();
  });
  resizeObserver.observe(canvas);

  document.querySelectorAll('[data-placeholder]').forEach((link) => {
    link.addEventListener('click', (event) => event.preventDefault());
    link.setAttribute('aria-disabled', 'true');
    link.tabIndex = -1;
  });

  resize();
  start();
})();
