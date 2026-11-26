(() => {
  'use strict';

  const canvas = document.getElementById('specimen');
  if (!(canvas instanceof HTMLCanvasElement)) return;

  const context = canvas.getContext('2d', { alpha: true });
  if (!context) return;

  const TAU = Math.PI * 2;
  const glyphs = ['·', '∙', '∘', ':', '+', 'x', '0', '1', '/', '∴'];
  const particles = [];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };

  let width = 0;
  let height = 0;
  let pixelRatio = 1;
  let frameId = 0;
  let previousTime = 0;
  let elapsed = 0;
  let isVisible = !document.hidden;

  const random = (min, max) => min + Math.random() * (max - min);

  function addPetalLayer({ count, length, width: petalWidth, z, scale, samples, offset }) {
    for (let petal = 0; petal < count; petal += 1) {
      const angle = (petal / count) * TAU + offset;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);

      for (let index = 0; index < samples; index += 1) {
        const t = random(0.08, 0.99);
        const across = random(-1, 1);
        const petalShape = Math.pow(Math.sin(Math.PI * t), 0.72);
        const localWidth = petalWidth * petalShape * (0.72 + 0.28 * t);
        const localX = length * t;
        const localY = across * localWidth;

        const x = (localX * cos - localY * sin) * scale;
        const y = (localX * sin + localY * cos) * scale;
        const raisedCenter = Math.sin(Math.PI * t) * (0.16 + random(-0.035, 0.035));
        const curledEdge = -Math.pow(Math.abs(across), 1.8) * petalShape * 0.14;
        const zPosition = z + (raisedCenter + curledEdge + 0.08 * t * t) * scale;

        particles.push({
          x, y, z: zPosition,
          size: random(3.1, 5.9),
          alpha: random(0.48, 0.96),
          hue: random(323, 346),
          lightness: random(59, 82),
          glyph: glyphs[(Math.random() * glyphs.length) | 0],
          twinkle: random(0.4, 1.5)
        });
      }
    }
  }

  function buildSpecimen() {
    particles.length = 0;

    // Multiple overlapping petal layers create a soft, peony-like 3D silhouette.
    addPetalLayer({ count: 10, length: 245, width: 82, z: -22, scale: 1, samples: 210, offset: 0.12 });
    addPetalLayer({ count: 9, length: 190, width: 73, z: 8, scale: 0.86, samples: 175, offset: 0.43 });
    addPetalLayer({ count: 7, length: 125, width: 54, z: 35, scale: 0.77, samples: 145, offset: 0.18 });

    // A dense center gives the object a brighter, more organic core.
    for (let index = 0; index < 680; index += 1) {
      const theta = random(0, TAU);
      const radius = Math.sqrt(Math.random()) * 76;
      const x = Math.cos(theta) * radius;
      const y = Math.sin(theta) * radius;
      const z = random(-38, 70) * (1 - radius / 105);
      particles.push({
        x, y, z,
        size: random(3.4, 6.2),
        alpha: random(0.58, 1),
        hue: random(325, 348),
        lightness: random(65, 91),
        glyph: glyphs[(Math.random() * glyphs.length) | 0],
        twinkle: random(0.6, 1.7)
      });
    }

    // Sparse outer points keep the silhouette from looking mechanically perfect.
    for (let index = 0; index < 170; index += 1) {
      const angle = random(0, TAU);
      const radius = random(250, 310);
      particles.push({
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius,
        z: random(-24, 35),
        size: random(2.2, 3.5),
        alpha: random(0.18, 0.48),
        hue: random(324, 345),
        lightness: random(62, 78),
        glyph: glyphs[(Math.random() * glyphs.length) | 0],
        twinkle: random(0.4, 1.3)
      });
    }
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    pixelRatio = Math.min(window.devicePixelRatio || 1, 1.65);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  function project(particle, rotation, tiltX, tiltY, scale) {
    const cosZ = Math.cos(rotation);
    const sinZ = Math.sin(rotation);
    const spunX = particle.x * cosZ - particle.y * sinZ;
    const spunY = particle.x * sinZ + particle.y * cosZ;

    const cosY = Math.cos(tiltY);
    const sinY = Math.sin(tiltY);
    const x1 = spunX * cosY + particle.z * sinY;
    const z1 = -spunX * sinY + particle.z * cosY;

    const cosX = Math.cos(tiltX);
    const sinX = Math.sin(tiltX);
    const y2 = spunY * cosX - z1 * sinX;
    const z2 = spunY * sinX + z1 * cosX;

    const perspective = 900 / (900 - z2);
    return {
      x: width * 0.5 + x1 * perspective * scale,
      y: height * 0.5 + y2 * perspective * scale,
      depth: z2,
      perspective
    };
  }

  function draw(time) {
    if (!isVisible) {
      frameId = 0;
      return;
    }

    const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.04) : 0;
    previousTime = time;
    elapsed += delta;

    const movement = reducedMotion.matches ? 0 : elapsed;
    pointer.x += (pointer.targetX - pointer.x) * 0.035;
    pointer.y += (pointer.targetY - pointer.y) * 0.035;

    context.clearRect(0, 0, width, height);

    const objectScale = Math.min(width, height) / 690;
    const rotation = movement * 0.105;
    const tiltX = 0.18 + pointer.y * 0.16 + Math.sin(movement * 0.31) * 0.035;
    const tiltY = pointer.x * 0.22 + Math.cos(movement * 0.24) * 0.055;

    const projected = particles.map((particle) => ({
      particle,
      point: project(particle, rotation, tiltX, tiltY, objectScale)
    })).sort((a, b) => a.point.depth - b.point.depth);

    // The central bloom is deliberately subtle; the particles remain the focus.
    const bloom = context.createRadialGradient(width * 0.5, height * 0.5, 2, width * 0.5, height * 0.5, Math.min(width, height) * 0.35);
    bloom.addColorStop(0, 'rgba(201, 61, 128, 0.10)');
    bloom.addColorStop(0.42, 'rgba(112, 31, 72, 0.035)');
    bloom.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = bloom;
    context.fillRect(0, 0, width, height);

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.globalCompositeOperation = 'lighter';

    for (let index = 0; index < projected.length; index += 1) {
      const { particle, point } = projected[index];
      const depthAlpha = Math.max(0.28, Math.min(1, (point.depth + 230) / 360));
      const flicker = 0.82 + Math.sin(movement * particle.twinkle + index * 0.17) * 0.12;
      const alpha = particle.alpha * depthAlpha * flicker;
      const size = particle.size * point.perspective * Math.max(0.8, objectScale);

      context.font = `${Math.max(3.2, size)}px "DM Mono", monospace`;
      context.fillStyle = `hsla(${particle.hue}, 78%, ${particle.lightness}%, ${alpha})`;
      context.shadowColor = `hsla(${particle.hue}, 88%, 68%, ${alpha * 0.48})`;
      context.shadowBlur = size * 1.8;
      context.fillText(particle.glyph, point.x, point.y);
    }

    context.globalCompositeOperation = 'source-over';
    context.shadowBlur = 0;
    frameId = window.requestAnimationFrame(draw);
  }

  function start() {
    if (!frameId && isVisible) {
      previousTime = 0;
      frameId = window.requestAnimationFrame(draw);
    }
  }

  function stop() {
    if (frameId) window.cancelAnimationFrame(frameId);
    frameId = 0;
    previousTime = 0;
  }

  window.addEventListener('resize', resizeCanvas, { passive: true });
  window.addEventListener('pointermove', (event) => {
    pointer.targetX = (event.clientX / window.innerWidth - 0.5) * 2;
    pointer.targetY = (event.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    isVisible = !document.hidden;
    if (isVisible) start();
    else stop();
  });


  buildSpecimen();
  resizeCanvas();
  start();
})();
