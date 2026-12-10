/* Fixed viewport dot-matrix (0 / 1 glyphs) + fading Swiss layout guide lines */

const LAYOUT_SELECTOR = [
  '.hero-inner',
  '.hero-title',
  '.hero-sub',
  '.chapter.is-active .chapter-title',
  '.chapter.is-active .app-grid',
  '.pillar-item',
  '.pillar-stage',
  '.pillar-title',
  '.os-head',
  '.os-title',
  '.os-stage',
  '.case-gallery-title',
  '.case-spin-stage',
  '.case-banner',
  '.case-banner-title',
  '.case-banner-text',
  '.render-figure',
  '.shop-grid',
  '.shop-col',
  '.shop-visual',
  '.shop-head',
  '.shop-specs',
  '.shop-actions .btn',
  '.foot-quote',
  '.foot-about',
  '.foot-col',
  '.foot-bottom',
  '.tools',
  '.fold',
  '.panel',
  '.step-head',
  '.step:not([hidden]) .preset-dropdown',
  '.step:not([hidden]) .field',
].join(', ');

const CENTERED_SELECTOR = '.hero-inner, .hero-title, .hero-sub, .case-gallery-title, .case-spin-stage, .case-banner-title, .case-banner-text';

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export function createBitField(bitCanvas, { autoLoop = true } = {}) {
  if (!bitCanvas || bitCanvas.dataset.bitfieldInit === '1') {
    return { update: () => {}, resize: () => {} };
  }
  bitCanvas.dataset.bitfieldInit = '1';

  const bctx = bitCanvas.getContext('2d');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const STEP = 112;
  let gridBits = [];
  const activeGuides = [];

  let bw = 0;
  let bh = 0;
  let cols = 0;
  let rows = 0;
  let ox = 0;
  let oy = 0;
  let nextGuideSpawn = 0;
  let lastScrollY = window.scrollY;
  let lastDraw = 0;

  /* ───────── 0 / 1 fixed dot-matrix grid ───────── */
  function initGridBits(now) {
    const total = cols * rows;
    const prev = gridBits;
    gridBits = new Array(total);
    for (let i = 0; i < total; i++) {
      gridBits[i] = prev[i] || {
        char: Math.random() < 0.5 ? '0' : '1',
        nextFlip: now + 800 + Math.random() * 6800,
      };
    }
  }

  function entryAlpha(entry, now) {
    if (prefersReducedMotion.matches) return 1;
    const age = now - entry.born;
    if (age < 0) return 0;
    if (age < entry.fadeIn) return smoothstep(age / entry.fadeIn);
    if (age < entry.fadeIn + entry.hold) return 1;
    const outAge = age - entry.fadeIn - entry.hold;
    if (outAge < entry.fadeOut) return smoothstep(1 - outAge / entry.fadeOut);
    return -1;
  }

  /* ───────── Layout guide lines (Führungslinien) ───────── */
  function getGuideGeometry(guide) {
    if (guide.kind === 'page') {
      const padX = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad-x')) || 12;
      if (guide.edge === 'margin-left') {
        return { pos: padX, elStart: 0, elEnd: bh, visible: true };
      }
      if (guide.edge === 'margin-right') {
        return { pos: bw - padX, elStart: 0, elEnd: bh, visible: true };
      }
      return { pos: bw * 0.5, elStart: 0, elEnd: bh, visible: true };
    }

    const el = guide.el;
    if (!el || !el.isConnected) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width < 16 || rect.height < 10) return null;

    // Off-screen check
    const inViewY = rect.bottom > -24 && rect.top < bh + 24;
    const inViewX = rect.right > -24 && rect.left < bw + 24;
    if (!inViewY || !inViewX) return { pos: -999, elStart: 0, elEnd: 0, visible: false };

    if (guide.axis === 'v') {
      let pos = rect.left;
      if (guide.edge === 'right') pos = rect.right;
      else if (guide.edge === 'cx') pos = rect.left + rect.width * 0.5;
      if (pos < 4 || pos > bw - 4) return { pos, elStart: rect.top, elEnd: rect.bottom, visible: false };
      return {
        pos,
        elStart: Math.max(0, rect.top),
        elEnd: Math.min(bh, rect.bottom),
        visible: true,
      };
    }

    let pos = rect.top;
    if (guide.edge === 'bottom') pos = rect.bottom;
    if (pos < 4 || pos > bh - 4) return { pos, elStart: rect.left, elEnd: rect.right, visible: false };
    return {
      pos,
      elStart: Math.max(0, rect.left),
      elEnd: Math.min(bw, rect.right),
      visible: true,
    };
  }

  function hasNearbyGuide(axis, pos, minGap = 18) {
    for (const g of activeGuides) {
      if (g.axis !== axis) continue;
      const geom = getGuideGeometry(g);
      if (geom && geom.visible && Math.abs(geom.pos - pos) < minGap) {
        return true;
      }
    }
    return false;
  }

  function collectVisibleElements() {
    const nodes = document.querySelectorAll(LAYOUT_SELECTOR);
    const out = [];
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.classList.contains('is-hidden')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 14) continue;
      if (rect.bottom < 20 || rect.top > bh - 20) continue;
      if (rect.right < 20 || rect.left > bw - 20) continue;
      out.push({ el, rect });
    }
    return out;
  }

  function addGuide(spec, now, prewarm = false) {
    const geom = getGuideGeometry(spec);
    if (!geom || !geom.visible) return false;
    if (hasNearbyGuide(spec.axis, geom.pos)) return false;

    const fadeIn = 800 + Math.random() * 300;
    const hold = 3600 + Math.random() * 3200;
    const fadeOut = 1100 + Math.random() * 400;
    activeGuides.push({
      ...spec,
      born: prewarm ? now - fadeIn - Math.random() * (hold * 0.7) : now,
      fadeIn,
      hold,
      fadeOut,
    });
    return true;
  }

  function spawnGuideCluster(now, prewarm = false) {
    const maxGuides = bw < 640 ? 5 : 8;
    if (countSteadyVisibleGuides(now) >= maxGuides || activeGuides.length >= maxGuides + 4) return;

    // Occasionally spawn a structural page-level margin or center guide
    if (Math.random() < 0.16) {
      const pageEdges = ['margin-left', 'margin-right', 'center'];
      const edge = pageEdges[Math.floor(Math.random() * pageEdges.length)];
      addGuide({ kind: 'page', axis: 'v', edge, dashed: edge === 'center' }, now, prewarm);
      return;
    }

    const candidates = collectVisibleElements();
    if (!candidates.length) return;

    // Shuffle a few tries to find a clean, non-overlapping element guide
    for (let attempt = 0; attempt < 6; attempt++) {
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      const { el, rect } = pick;
      const isCentered = el.matches(CENTERED_SELECTOR);

      // Decide vertical edge based on layout rules
      const vEdges = isCentered && Math.random() < 0.35
        ? ['cx']
        : Math.random() < 0.5
          ? ['left', 'right']
          : ['right', 'left'];
      const hEdge = Math.random() < 0.55 ? 'top' : 'bottom';

      // Choose pattern: corner pair (V+H), column pair (L+R), or single guide
      const roll = Math.random();
      let spawned = false;

      if (roll < 0.55 && activeGuides.length + 2 <= maxGuides) {
        // Corner pair: one vertical + one horizontal guide meeting at the element's corner
        const vAdded = addGuide(
          { kind: 'el', el, axis: 'v', edge: vEdges[0], dashed: vEdges[0] === 'cx' },
          now,
          prewarm
        );
        const hAdded = addGuide(
          { kind: 'el', el, axis: 'h', edge: hEdge, dashed: false },
          now,
          prewarm
        );
        spawned = vAdded || hAdded;
      } else if (roll < 0.8 && rect.width < bw * 0.88 && activeGuides.length + 2 <= maxGuides) {
        // Column pair: left + right vertical guides framing the element
        const lAdded = addGuide({ kind: 'el', el, axis: 'v', edge: 'left', dashed: false }, now, prewarm);
        const rAdded = addGuide({ kind: 'el', el, axis: 'v', edge: 'right', dashed: false }, now, prewarm);
        spawned = lAdded || rAdded;
      } else {
        // Single vertical or horizontal guide
        const isV = Math.random() < 0.6;
        spawned = addGuide(
          isV
            ? { kind: 'el', el, axis: 'v', edge: vEdges[0], dashed: vEdges[0] === 'cx' }
            : { kind: 'el', el, axis: 'h', edge: hEdge, dashed: false },
          now,
          prewarm
        );
      }

      if (spawned) return;
    }
  }

  function drawLayoutGuides(now) {
    if (!bctx || activeGuides.length === 0) return;

    const drawnV = [];
    const drawnH = [];

    bctx.save();
    bctx.lineWidth = 1;

    for (let i = activeGuides.length - 1; i >= 0; i--) {
      const g = activeGuides[i];
      const a = entryAlpha(g, now);
      if (a < 0) {
        activeGuides.splice(i, 1);
        continue;
      }

      const geom = getGuideGeometry(g);
      if (!geom || !geom.visible) {
        // Gently retire guides whose element scrolled out of view
        const elapsed = now - g.born;
        const fadeStart = g.fadeIn + g.hold;
        if (elapsed < fadeStart) {
          g.born = now - fadeStart;
        }
        continue;
      }

      if (a <= 0.005) continue;

      const p = Math.floor(geom.pos) + 0.5;
      const baseAlpha = (g.dashed ? 0.055 : 0.065) * a;
      const edgeAlpha = (g.dashed ? 0.28 : 0.38) * a;

      bctx.setLineDash(g.dashed ? [3, 5] : []);

      const isV = g.axis === 'v';
      const span = isV ? bh : bw;
      const grad = isV
        ? bctx.createLinearGradient(0, 0, 0, bh)
        : bctx.createLinearGradient(0, 0, bw, 0);
      const s0 = Math.max(0.02, Math.min(0.98, geom.elStart / span));
      const s1 = Math.max(s0, Math.min(0.98, geom.elEnd / span));
      const padIn = Math.max(0.01, s0 - 0.04);
      const padOut = Math.min(0.99, s1 + 0.04);

      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(Math.min(0.06, padIn), `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`);
      if (g.kind === 'el' && s1 - s0 > 0.01) {
        grad.addColorStop(padIn, `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`);
        grad.addColorStop(s0, `rgba(255, 255, 255, ${edgeAlpha.toFixed(3)})`);
        grad.addColorStop(s1, `rgba(255, 255, 255, ${edgeAlpha.toFixed(3)})`);
        grad.addColorStop(padOut, `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`);
      }
      grad.addColorStop(Math.max(0.94, padOut), `rgba(255, 255, 255, ${baseAlpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      bctx.strokeStyle = grad;
      bctx.beginPath();
      if (isV) {
        bctx.moveTo(p, 0);
        bctx.lineTo(p, bh);
        drawnV.push({ pos: p, a });
      } else {
        bctx.moveTo(0, p);
        bctx.lineTo(bw, p);
        drawnH.push({ pos: p, a });
      }
      bctx.stroke();
    }

    // Subtle Swiss crosshair ticks (+) where active vertical & horizontal guides intersect
    if (drawnV.length && drawnH.length) {
      bctx.setLineDash([]);
      const arm = 4;
      for (let i = 0; i < drawnV.length; i++) {
        for (let j = 0; j < drawnH.length; j++) {
          const crossA = Math.min(drawnV[i].a, drawnH[j].a);
          if (crossA <= 0.05) continue;
          const x = drawnV[i].pos;
          const y = drawnH[j].pos;
          bctx.strokeStyle = `rgba(255, 255, 255, ${(0.34 * crossA).toFixed(3)})`;
          bctx.beginPath();
          bctx.moveTo(x - arm, y);
          bctx.lineTo(x + arm, y);
          bctx.moveTo(x, y - arm);
          bctx.lineTo(x, y + arm);
          bctx.stroke();
        }
      }
    }

    bctx.restore();
  }

  /* ───────── Combined draw & resize ───────── */
  function drawBitField(now) {
    if (!bctx) return;
    bctx.clearRect(0, 0, bw, bh);

    // 1. Layout guide lines underneath the 0/1 glyphs
    drawLayoutGuides(now);

    // 2. Fixed 0 / 1 dot-matrix grid (every cell populated, toggling 0 <-> 1)
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.font = '500 9px "Geist Mono", ui-monospace, monospace';

    const reduced = prefersReducedMotion.matches;
    bctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    for (let r = 0; r < rows; r++) {
      const y = oy + r * STEP;
      for (let c = 0; c < cols; c++) {
        const cell = gridBits[r * cols + c];
        if (!cell) continue;
        if (!reduced && now >= cell.nextFlip) {
          cell.char = cell.char === '0' ? '1' : '0';
          cell.nextFlip = now + 2200 + Math.random() * 7200;
        }
        bctx.fillText(cell.char, ox + c * STEP, y);
      }
    }
  }

  function resizeBitField() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nw = bitCanvas.clientWidth || window.innerWidth;
    const nh = bitCanvas.clientHeight || window.innerHeight;
    if (nw === bw && nh === bh) return;
    bw = nw;
    bh = nh;
    bitCanvas.width = Math.round(bw * dpr);
    bitCanvas.height = Math.round(bh * dpr);
    bctx?.setTransform(dpr, 0, 0, dpr, 0, 0);

    cols = Math.max(1, Math.floor(bw / STEP));
    oy = STEP * 0.5;
    rows = Math.max(1, Math.floor((bh - oy) / STEP) + 1);
    ox = (bw - (cols - 1) * STEP) * 0.5;

    const now = performance.now();
    initGridBits(now);

    if (activeGuides.length === 0) {
      spawnGuideCluster(now, true);
      spawnGuideCluster(now, true);
      if (bw >= 640) spawnGuideCluster(now, true);
    }

    if (!nextGuideSpawn) nextGuideSpawn = now + 650;
    drawBitField(now);
  }

  function countSteadyVisibleGuides(now) {
    let count = 0;
    for (let i = 0; i < activeGuides.length; i++) {
      const g = activeGuides[i];
      if (now - g.born >= g.fadeIn + g.hold) continue;
      const geom = getGuideGeometry(g);
      if (geom && geom.visible) count++;
    }
    return count;
  }

  function update(now) {
    if (prefersReducedMotion.matches || document.hidden) return;
    const scrolling = Math.abs(window.scrollY - lastScrollY) > 0.5;
    lastScrollY = window.scrollY;
    if (!scrolling && now - lastDraw < 42) return;
    lastDraw = now;

    const steadyGuides = countSteadyVisibleGuides(now);
    if (steadyGuides < 2 || now >= nextGuideSpawn) {
      spawnGuideCluster(now, false);
      nextGuideSpawn = now + 700 + Math.random() * 850;
    }

    drawBitField(now);
  }

  resizeBitField();
  window.addEventListener('resize', resizeBitField, { passive: true });
  if ('ResizeObserver' in window) {
    new ResizeObserver(resizeBitField).observe(bitCanvas);
  }

  if (autoLoop && !prefersReducedMotion.matches) {
    function tick(now) {
      update(now);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  return { update, resize: resizeBitField };
}

// Auto-initialize when loaded directly (e.g. configurator.html) unless managed by landing-scene.js
queueMicrotask(() => {
  const canvas = document.getElementById('bitField');
  if (canvas && canvas.dataset.bitfieldInit !== '1') {
    createBitField(canvas, { autoLoop: true });
  }
});
