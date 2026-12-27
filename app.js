(() => {
  'use strict';

  const root = document.documentElement;
  const poster = document.getElementById('poster');
  const pointerFine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (!pointerFine.matches || reducedMotion.matches) return;

  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight / 2;
  let frame = 0;
  let posterBounds = null;
  let posterActive = false;

  const renderPointer = () => {
    frame = 0;
    root.style.setProperty('--pointer-x', `${pointerX}px`);
    root.style.setProperty('--pointer-y', `${pointerY}px`);

    if (!poster || !posterActive || !posterBounds) return;

    const nx = Math.max(-1, Math.min(1, (pointerX - posterBounds.left) / posterBounds.width * 2 - 1));
    const ny = Math.max(-1, Math.min(1, (pointerY - posterBounds.top) / posterBounds.height * 2 - 1));
    poster.style.setProperty('--tilt-x', `${(-ny * 2.1).toFixed(2)}deg`);
    poster.style.setProperty('--tilt-y', `${(nx * 2.8).toFixed(2)}deg`);
  };

  const scheduleRender = () => {
    if (!frame) frame = window.requestAnimationFrame(renderPointer);
  };

  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    scheduleRender();
  }, { passive: true });

  if (poster) {
    poster.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
      posterActive = true;
      posterBounds = poster.getBoundingClientRect();
    }, { passive: true });

    poster.addEventListener('pointerleave', () => {
      posterActive = false;
      posterBounds = null;
      poster.style.setProperty('--tilt-x', '0deg');
      poster.style.setProperty('--tilt-y', '0deg');
    }, { passive: true });
  }

  const refreshPosterBounds = () => {
    if (posterActive && poster) posterBounds = poster.getBoundingClientRect();
  };

  window.addEventListener('resize', refreshPosterBounds, { passive: true });
  window.addEventListener('scroll', refreshPosterBounds, { passive: true });

  window.addEventListener('blur', () => {
    posterActive = false;
    posterBounds = null;
    if (poster) {
      poster.style.setProperty('--tilt-x', '0deg');
      poster.style.setProperty('--tilt-y', '0deg');
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && poster) {
      posterActive = false;
      posterBounds = null;
      poster.style.setProperty('--tilt-x', '0deg');
      poster.style.setProperty('--tilt-y', '0deg');
    }
  });
})();