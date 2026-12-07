/* Fixed viewport dot-matrix with smoothly fading 0 / 1 glyphs */
const bitCanvas = document.getElementById('bitField');
if (bitCanvas) {
  const bctx = bitCanvas.getContext('2d');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const STEP = 72;
  const activeBits = new Map();
  let bw = 0;
  let bh = 0;
  let cols = 0;
  let rows = 0;
  let ox = 0;
  let oy = 0;
  let nextSpawn = 0;

  function spawnBit(now, prewarm = false) {
    if (cols < 1 || rows < 1) return;
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    const key = r * 1000 + c;
    if (activeBits.has(key)) return;
    const fadeIn = 600;
    const hold = 1500 + Math.random() * 2200;
    const fadeOut = 700;
    activeBits.set(key, {
      char: Math.random() < 0.5 ? '0' : '1',
      born: prewarm ? now - fadeIn - Math.random() * hold : now,
      fadeIn,
      hold,
      fadeOut,
    });
  }

  function bitAlpha(entry, now) {
    if (prefersReducedMotion.matches) return 1;
    const age = now - entry.born;
    if (age < 0) return 0;
    if (age < entry.fadeIn) {
      const t = age / entry.fadeIn;
      return t * t * (3 - 2 * t);
    }
    if (age < entry.fadeIn + entry.hold) return 1;
    const outAge = age - entry.fadeIn - entry.hold;
    if (outAge < entry.fadeOut) {
      const t = 1 - outAge / entry.fadeOut;
      return t * t * (3 - 2 * t);
    }
    return -1;
  }

  function drawBitField(now) {
    if (!bctx) return;
    bctx.clearRect(0, 0, bw, bh);
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.font = '500 9px "Geist Mono", ui-monospace, monospace';

    for (const [key, entry] of activeBits) {
      const r = Math.floor(key / 1000);
      const c = key % 1000;
      const x = ox + c * STEP;
      const y = oy + r * STEP;
      const a = bitAlpha(entry, now);
      if (a < 0) {
        activeBits.delete(key);
      } else if (a > 0.005) {
        bctx.fillStyle = `rgba(255, 255, 255, ${(0.26 * a).toFixed(3)})`;
        bctx.fillText(entry.char, x, y);
      }
    }
  }

  function resizeBitField() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nw = window.innerWidth;
    const nh = window.innerHeight;
    if (nw === bw && nh === bh) return;
    bw = nw;
    bh = nh;
    bitCanvas.width = Math.round(bw * dpr);
    bitCanvas.height = Math.round(bh * dpr);
    bctx?.setTransform(dpr, 0, 0, dpr, 0, 0);

    cols = Math.max(1, Math.floor(bw / STEP));
    rows = Math.max(1, Math.floor(bh / STEP));
    ox = STEP * 0.5;
    oy = STEP * 0.5;

    for (const key of activeBits.keys()) {
      const r = Math.floor(key / 1000);
      const c = key % 1000;
      if (r >= rows || c >= cols) activeBits.delete(key);
    }

    const now = performance.now();
    const targetInitial = Math.max(14, Math.round((cols * rows) * 0.14));
    let tries = 0;
    while (activeBits.size < targetInitial && tries < targetInitial * 4) {
      spawnBit(now, true);
      tries++;
    }
    if (!nextSpawn) nextSpawn = now + 220;
    drawBitField(now);
  }

  resizeBitField();
  window.addEventListener('resize', resizeBitField, { passive: true });

  if (!prefersReducedMotion.matches) {
    let lastDraw = 0;
    function tick(now) {
      if (!document.hidden && now - lastDraw >= 42) {
        lastDraw = now;
        const maxBits = Math.max(18, Math.round((cols * rows) * 0.16));
        if (now >= nextSpawn) {
          if (activeBits.size < maxBits) spawnBit(now, false);
          if (activeBits.size < maxBits - 4) spawnBit(now, false);
          nextSpawn = now + 180 + Math.random() * 240;
        }
        drawBitField(now);
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
}
