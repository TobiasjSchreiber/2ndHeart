import * as THREE from './vendor/three/three.module.min.js';
import { RoomEnvironment } from './vendor/three/addons/environments/RoomEnvironment.js';
import Lenis from './vendor/lenis/lenis.mjs';

/* ════════════════════════════════════════════════════════════════
   SECONDHEART LANDING — Scroll-Driven 3D Case Showcase
   Uses the exact sheet-metal + cork + mainboard geometry and
   folding choreography of the SecondHeart configurator.
   ════════════════════════════════════════════════════════════════ */

const T = 1.0;
const CORK_T = 5.0;
const STANDOFF = CORK_T;
const PCB = 1.6;
const FEET = CORK_T;
const MARGIN = 6;
const TOPCLEAR = 6;
const LIP = 6;
const TAB = 10;
const R = 3;
const CLAMP_W = 14;
const CLAMP_LIP = 4.5;
const FOOT_W = 8;
const FOOT_LEN = 4.2;
const BEND_SLOT_D = 1.8;
const LIP_SLOT_D = 1.2;
const TAB_SLOT_D = 1.4;
const CLAMP_SLOT_D = 0.9;
const DECAL_OFFSET = 0.01;

// Showcase configuration (default 240 × 160 × 20 mm laptop mainboard, raw aluminum + cork)
const S = {
  L: 240,
  B: 160,
  Hc: 20,
  ioSides: { front: false, back: true, left: true, right: false },
  tile: 8,
  pwrType: 12,
  pwrX: 214,
  pwrY: 22,
  vents: 'dots',
};

const comp = Math.max(S.Hc, 14);
const W = S.L + 2 * MARGIN + 2 * T;
const D = S.B + 2 * MARGIN + 2 * T;
const H = T + STANDOFF + PCB + comp + TOPCLEAR + T;

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ───────── DOM hooks & lightweight page interactions ───────── */
const topbar = document.getElementById('topbar');
const heroEl = document.getElementById('top');
const lightSection = document.getElementById('vorteile');
const scrollCue = document.getElementById('scrollCue');
const heroVideo = document.getElementById('heroVideo');
const storyEl = document.getElementById('story');
const storySticky = document.getElementById('storySticky');
const canvas = document.getElementById('caseCanvas');
const counterEl = document.getElementById('storyCounter');
const chapterEls = [...document.querySelectorAll('.chapter')];
const tickBtns = [...document.querySelectorAll('#storyTicks .tick')];
const navLinks = [...document.querySelectorAll('.top-nav a[href^="#"]')];

// Keep floating topbar visible when focused via keyboard
topbar?.addEventListener('focusin', () => topbar.classList.remove('is-hidden'));

// Highlight active section in floating topbar
if ('IntersectionObserver' in window && navLinks.length) {
  const navTargets = navLinks
    .map((a) => ({ link: a, el: document.querySelector(a.getAttribute('href')) }))
    .filter((item) => item.el);
  const navObs = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const match = navTargets.find((t) => t.el === entry.target);
      if (match && entry.isIntersecting) {
        navLinks.forEach((a) => a.classList.toggle('is-active', a === match.link));
      }
    });
  }, { rootMargin: '-35% 0px -55% 0px' });
  navTargets.forEach((t) => navObs.observe(t.el));
}

// Auto-reveal video once a <source> is added to #heroVideo
if (heroVideo) {
  const showVideo = () => heroVideo.classList.add('is-ready');
  heroVideo.addEventListener('loadeddata', showVideo, { once: true });
  heroVideo.addEventListener('playing', showVideo, { once: true });
  if (heroVideo.readyState >= 2) showVideo();
}

// Subtle scroll-reveal for "Warum" & closing sections
const revealEls = [...document.querySelectorAll('[data-reveal]')];
if ('IntersectionObserver' in window && !prefersReducedMotion.matches) {
  const revObs = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        revObs.unobserve(entry.target);
      }
    });
  }, { threshold: 0.16, rootMargin: '0px 0px -8% 0px' });
  revealEls.forEach((el) => revObs.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add('is-in'));
}

/* ───────── Three.js renderer & studio scene (on-demand, full resolution) ───────── */
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'default',
});
renderer.debug.checkShaderErrors = false;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.92;

const camera = new THREE.PerspectiveCamera(32, 1, 5, 12000);

scene.add(new THREE.HemisphereLight(0xf2f6ff, 0x4a505a, 0.78));
const sun = new THREE.DirectionalLight(0xfafcff, 1.65);
sun.position.set(-260, 620, 320);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.radius = 6;
sun.shadow.bias = -0.0004;
Object.assign(sun.shadow.camera, { left: -520, right: 520, top: 520, bottom: -520, near: 10, far: 2000 });
scene.add(sun);

const groundGrid = new THREE.Mesh(
  new THREE.PlaneGeometry(2400, 2400),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      void main() {
        vec2 cMinor = vWorldPos.xz / 20.0;
        vec2 gMinor = abs(fract(cMinor - 0.5) - 0.5) / max(fwidth(cMinor), vec2(0.0001));
        float lMinor = 1.0 - min(min(gMinor.x, gMinor.y), 1.0);

        vec2 cMajor = vWorldPos.xz / 100.0;
        vec2 gMajor = abs(fract(cMajor - 0.5) - 0.5) / max(fwidth(cMajor), vec2(0.0001));
        float lMajor = 1.0 - min(min(gMajor.x, gMajor.y), 1.0);

        float dist = length(vWorldPos.xz);
        float vignette = 1.0 - smoothstep(180.0, 920.0, dist);
        vignette *= vignette;

        float alpha = max(lMinor * 0.14, lMajor * 0.28) * vignette;
        if (alpha < 0.002) discard;

        vec3 col = mix(vec3(0.55), vec3(0.75), lMajor);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  })
);
groundGrid.rotation.x = -Math.PI / 2;
groundGrid.position.y = -0.15;
groundGrid.renderOrder = -2;
scene.add(groundGrid);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(4000, 4000),
  new THREE.ShadowMaterial({ opacity: 0.4 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
ground.renderOrder = -1;
scene.add(ground);

/* ───────── materials ───────── */
const caseMat = new THREE.MeshStandardMaterial({
  color: 0xc6ccd4,
  metalness: 0.85,
  roughness: 0.36,
});
const edgeMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16 });
const bendMat = new THREE.LineDashedMaterial({ color: 0xee233c, dashSize: 4, gapSize: 3, transparent: true });
const engrMat = new THREE.MeshStandardMaterial({
  color: 0x3a3b3e,
  transparent: true,
  opacity: 0.86,
  roughness: 0.88,
  metalness: 0.14,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
});

function makeCorkTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#bc9162';
  ctx.fillRect(0, 0, 256, 256);
  const colors = ['#9e7244', '#865c32', '#cfa676', '#a87c4f', '#754e28', '#d6b084'];
  let seed = 42;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = colors[i % colors.length];
    const x = rnd() * 256;
    const y = rnd() * 256;
    const rx = 0.8 + rnd() * 2.6;
    const ry = 0.6 + rnd() * 1.8;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.05, 0.05);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const corkTex = makeCorkTexture();
const corkMat = new THREE.MeshStandardMaterial({
  map: corkTex,
  bumpMap: corkTex,
  bumpScale: 0.35,
  roughness: 0.9,
  metalness: 0.0,
});
const corkFrameMat = corkMat.clone();
corkFrameMat.transparent = true;
const corkEdgeMat = new THREE.LineBasicMaterial({ color: 0x5a3b1c, transparent: true, opacity: 0.38 });
const corkFrameEdgeMat = new THREE.LineBasicMaterial({ color: 0x5a3b1c, transparent: true, opacity: 0.38 });

const boardPcbMat = new THREE.MeshStandardMaterial({
  color: 0xeef3f8, emissive: 0xc8d4e0, emissiveIntensity: 0.22,
  transparent: true, opacity: 0.42, roughness: 0.7, metalness: 0.05, depthWrite: false,
});
const boardFill = new THREE.MeshStandardMaterial({
  color: 0xffffff, emissive: 0xdce3ec, emissiveIntensity: 0.32,
  transparent: true, opacity: 0.68, roughness: 0.5, metalness: 0.08, depthWrite: false,
});
const boardAccentMat = new THREE.MeshStandardMaterial({
  color: 0xffffff, emissive: 0xe8eef5, emissiveIntensity: 0.42,
  transparent: true, opacity: 0.82, roughness: 0.35, metalness: 0.18, depthWrite: false,
});
const boardEdge = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.68, depthWrite: false });
const boardOutlineMat = new THREE.LineBasicMaterial({ color: 0x4a5d73, transparent: true, opacity: 0.40, depthWrite: false });
const boardDetailEdge = new THREE.LineBasicMaterial({ color: 0x8c9bae, transparent: true, opacity: 0.42, depthWrite: false });

const pwrIconMat = new THREE.MeshStandardMaterial({
  color: 0x3b2310, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
});

// Subtle status pulse ring around cork power button when HeartOS chapter is active
const osPulseMat = new THREE.MeshBasicMaterial({
  color: 0xee233c,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  depthWrite: false,
});

/* ───────── 2D CAD geometry helpers ───────── */
function rr(p, x0, y0, x1, y1, [bl, br, tr, tl], segs = 8, edgeSlots = null) {
  const pts = [];
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const corner = (cx, cy, r, a0, a1) => {
    if (!r) { pts.push([cx, cy]); return; }
    for (let i = 0; i <= segs; i++) {
      const a = a0 + (a1 - a0) * (i / segs);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  };
  corner(x1 - br, y0 + br, br, -Math.PI / 2, 0);
  if (edgeSlots?.right) {
    const { slots, d } = edgeSlots.right;
    for (const [sa, sb] of slots) {
      const ya = my + sa, yb = my + sb;
      pts.push([x1, ya], [x1 - d, ya], [x1 - d, yb], [x1, yb]);
    }
  }
  corner(x1 - tr, y1 - tr, tr, 0, Math.PI / 2);
  if (edgeSlots?.top) {
    const { slots, d } = edgeSlots.top;
    for (let i = slots.length - 1; i >= 0; i--) {
      const [sa, sb] = slots[i];
      const xa = mx + sa, xb = mx + sb;
      pts.push([xb, y1], [xb, y1 - d], [xa, y1 - d], [xa, y1]);
    }
  }
  corner(x0 + tl, y1 - tl, tl, Math.PI / 2, Math.PI);
  if (edgeSlots?.left) {
    const { slots, d } = edgeSlots.left;
    for (let i = slots.length - 1; i >= 0; i--) {
      const [sa, sb] = slots[i];
      const ya = my + sa, yb = my + sb;
      pts.push([x0, yb], [x0 + d, yb], [x0 + d, ya], [x0, ya]);
    }
  }
  corner(x0 + bl, y0 + bl, bl, Math.PI, Math.PI * 1.5);
  if (edgeSlots?.bottom) {
    const { slots, d } = edgeSlots.bottom;
    for (const [sa, sb] of slots) {
      const xa = mx + sa, xb = mx + sb;
      pts.push([xa, y0], [xa, y0 + d], [xb, y0 + d], [xb, y0]);
    }
  }
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

function hingeSlots(w, { endB = 5.2, bridgeW = 5.2, targetSlot = 18, keepSolid = [] } = {}) {
  const inner = w - 2 * endB;
  if (inner < 6) return [];
  const n = Math.max(1, Math.round((inner + bridgeW) / (targetSlot + bridgeW)));
  const sw = (inner - (n - 1) * bridgeW) / n;
  let slots = [];
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + endB + i * (sw + bridgeW);
    slots.push([a, a + sw]);
  }
  for (const { x: kx, halfW } of keepSolid) {
    const k0 = kx - halfW, k1 = kx + halfW;
    const next = [];
    for (const [a, b] of slots) {
      if (b <= k0 || a >= k1) next.push([a, b]);
      else {
        if (k0 - a >= 4.0) next.push([a, k0]);
        if (b - k1 >= 4.0) next.push([k1, b]);
      }
    }
    slots = next;
  }
  return slots;
}

function tabHingeSlots(tabLen) {
  const slots = [];
  const midHalf = Math.min(tabLen * 0.13, tabLen / 4 - 3.6);
  if (midHalf >= 1.8) slots.push([-midHalf, midHalf]);
  const outStart = tabLen / 4 + 3.6;
  const outEnd = tabLen / 2 - 3.8;
  if (outEnd - outStart >= 3.2) {
    slots.unshift([-outEnd, -outStart]);
    slots.push([outStart, outEnd]);
  }
  return slots;
}

function hingeBridges(w, slots = []) {
  const bridges = [];
  let cur = -w / 2;
  for (const [a, b] of slots) {
    if (a > cur + 1e-3) bridges.push([cur, a]);
    cur = b;
  }
  if (w / 2 > cur + 1e-3) bridges.push([cur, w / 2]);
  return bridges;
}

function shapeEdges(shape, depth, curveSegments = 16, rotX = 0, cosThresh = 0.5) {
  const { shape: outer, holes } = shape.extractPoints(curveSegments);
  const verts = [];
  const addLoop = (raw) => {
    const loop = [];
    for (let i = 0; i < raw.length; i++) {
      const p = raw[i];
      const prev = loop[loop.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-4) loop.push(p);
    }
    if (loop.length > 1 && Math.hypot(loop[0].x - loop[loop.length - 1].x, loop[0].y - loop[loop.length - 1].y) <= 1e-4) {
      loop.pop();
    }
    const n = loop.length;
    if (n < 3) return;
    for (let i = 0; i < n; i++) {
      const a = loop[i], b = loop[(i + 1) % n];
      verts.push(a.x, a.y, 0, b.x, b.y, 0);
      verts.push(a.x, a.y, depth, b.x, b.y, depth);
      const prev = loop[(i - 1 + n) % n];
      const dx1 = a.x - prev.x, dy1 = a.y - prev.y, l1 = Math.hypot(dx1, dy1) || 1;
      const dx2 = b.x - a.x, dy2 = b.y - a.y, l2 = Math.hypot(dx2, dy2) || 1;
      if ((dx1 * dx2 + dy1 * dy2) / (l1 * l2) < cosThresh) {
        verts.push(a.x, a.y, 0, a.x, a.y, depth);
      }
    }
  };
  addLoop(outer);
  holes.forEach(addLoop);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  if (rotX) geo.rotateX(rotX);
  return geo;
}

const circ = (x, y, r, n = 16) => {
  const p = new THREE.Path();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    i ? p.lineTo(x + r * Math.cos(a), y + r * Math.sin(a)) : p.moveTo(x + r, y);
  }
  p.closePath();
  return p;
};

const rectHole = (x0, y0, x1, y1) => {
  const p = new THREE.Path();
  p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath();
  return p;
};

function vents(x0, y0, x1, y1, maxN = 260, keepOut = null) {
  const out = [];
  const w = x1 - x0, h = y1 - y0;
  if (w < 12 || h < 8) return out;
  const p = Math.max(6, Math.sqrt((w * h) / maxN));
  const nx = Math.floor(w / p) + 1, ny = Math.floor(h / p) + 1;
  const ox = x0 + (w - (nx - 1) * p) / 2, oy = y0 + (h - (ny - 1) * p) / 2;
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const cx = ox + i * p, cy = oy + j * p;
      if (keepOut && Math.hypot(cx - keepOut.x, cy - keepOut.y) < keepOut.r + 1.6) continue;
      out.push(circ(cx, cy, 1.6, 10));
    }
  }
  return out;
}

function breakoutGrid(x0, y0, x1, y1, pitch = 8) {
  const out = [];
  const w = x1 - x0, h = y1 - y0;
  if (w < 16 || h < 6) return out;
  const nx = Math.max(2, Math.round(w / pitch));
  const ny = Math.max(2, Math.round(h / Math.min(pitch, 7.5)));
  const dx = w / nx, dy = h / ny;
  const kerf = 1.0, bridge = 0.95;
  for (let j = 0; j <= ny; j++) {
    const yc = y0 + j * dy;
    for (let i = 0; i < nx; i++) {
      const xa = x0 + i * dx + bridge, xb = x0 + (i + 1) * dx - bridge;
      if (xb > xa + 0.5) out.push(rectHole(xa, yc - kerf / 2, xb, yc + kerf / 2));
    }
  }
  for (let i = 0; i <= nx; i++) {
    const xc = x0 + i * dx;
    for (let j = 0; j < ny; j++) {
      const ya = y0 + j * dy + bridge, yb = y0 + (j + 1) * dy - bridge;
      if (yb > ya + 0.5) out.push(rectHole(xc - kerf / 2, ya, xc + kerf / 2, yb));
    }
  }
  return out;
}

const flapShape = (w, h, r = R, edgeSlots = null) =>
  rr(new THREE.Shape(), -w / 2, 0, w / 2, h, [0, 0, r, r], 16, edgeSlots);

function footProngShape(w, len) {
  const p = new THREE.Shape();
  const tw = w * 0.58, shoulder = len * 0.42;
  p.moveTo(-w / 2, 0); p.lineTo(w / 2, 0); p.lineTo(w / 2, shoulder);
  p.lineTo(tw / 2, len); p.lineTo(-tw / 2, len); p.lineTo(-w / 2, shoulder);
  p.closePath();
  return p;
}

/* ───────── Shared unit geometries for mainboard ───────── */
const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const UNIT_BOX_EDGES = new THREE.EdgesGeometry(UNIT_BOX_GEO, 28);
const UNIT_CYL_Y_GEO = new THREE.CylinderGeometry(1, 1, 1, 18);
const UNIT_CYL_Y_EDGES = new THREE.EdgesGeometry(UNIT_CYL_Y_GEO, 28);
const UNIT_CYL_Z_GEO = new THREE.CylinderGeometry(1, 1, 1, 16).rotateX(Math.PI / 2);
const UNIT_CYL_Z_EDGES = new THREE.EdgesGeometry(UNIT_CYL_Z_GEO, 25);
const UNIT_RING_GEO = new THREE.RingGeometry(1.9, 3.4, 16).rotateX(-Math.PI / 2);

/* ───────── Build laptop mainboard ───────── */
function buildBoard() {
  const g = new THREE.Group();
  const e = S.L, dp = S.B;

  const addMesh = (geo, mat = boardFill, edge = boardEdge, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (edge) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 28), edge));
    m.renderOrder = 5;
    g.add(m);
    return m;
  };
  const box = (w, h, z_, x, z, y0 = PCB, mat = boardFill, edge = boardEdge, parent = g) => {
    const m = new THREE.Mesh(UNIT_BOX_GEO, mat);
    m.scale.set(w, h, z_);
    m.position.set(x, y0 + h / 2, z);
    if (edge) m.add(new THREE.LineSegments(UNIT_BOX_EDGES, edge));
    m.renderOrder = 5;
    parent.add(m);
    return m;
  };
  const cyl = (r, h, x, z, y0 = PCB, axis = 'y', mat = boardFill, edge = boardEdge, parent = g) => {
    const isZ = axis === 'z';
    const m = new THREE.Mesh(isZ ? UNIT_CYL_Z_GEO : UNIT_CYL_Y_GEO, mat);
    if (isZ) m.scale.set(r, r, h);
    else m.scale.set(r, h, r);
    m.position.set(x, axis === 'y' ? y0 + h / 2 : y0, z);
    if (edge) m.add(new THREE.LineSegments(isZ ? UNIT_CYL_Z_EDGES : UNIT_CYL_Y_EDGES, edge));
    m.renderOrder = 5;
    parent.add(m);
    return m;
  };

  // PCB substrate + mounting holes
  const pcbShape = rr(new THREE.Shape(), -e / 2, -dp / 2, e / 2, dp / 2, [2.5, 2.5, 2.5, 2.5]);
  const mx = e / 2 - 5.5, mz = dp / 2 - 5.5;
  [[-mx, -mz], [mx, -mz], [-mx, mz], [mx, mz]].forEach(([hx, hz]) => {
    pcbShape.holes.push(circ(hx, hz, 1.8, 12));
    const rm = new THREE.Mesh(UNIT_RING_GEO, boardAccentMat);
    rm.position.set(hx, PCB + 0.04, -hz);
    rm.renderOrder = 5;
    g.add(rm);
  });
  const pcbGeo = new THREE.ExtrudeGeometry(pcbShape, { depth: PCB, bevelEnabled: false, curveSegments: 4 });
  pcbGeo.rotateX(-Math.PI / 2);
  const pcbMesh = addMesh(pcbGeo, boardPcbMat, null);
  pcbMesh.add(new THREE.LineSegments(shapeEdges(pcbShape, PCB, 4, -Math.PI / 2), boardOutlineMat));

  // Blower fan + fin stack
  const fr = Math.min(e, dp) * 0.175;
  const fx = e * 0.21, fz = -dp * 0.14;
  const fanH = Math.min(comp, 9.5);
  const shroudShape = new THREE.Shape();
  shroudShape.absarc(0, 0, fr, 0, Math.PI * 2, false);
  shroudShape.holes.push(circ(0, 0, fr * 0.72, 18));
  const shroudGeo = new THREE.ExtrudeGeometry(shroudShape, { depth: fanH, bevelEnabled: false, curveSegments: 18 });
  shroudGeo.rotateX(-Math.PI / 2);
  const shroudMesh = addMesh(shroudGeo, boardFill, null, fx, PCB, fz);
  shroudMesh.add(new THREE.LineSegments(shapeEdges(shroudShape, fanH, 18, -Math.PI / 2), boardEdge));

  cyl(fr * 0.96, 0.8, fx, fz, PCB, 'y', boardPcbMat, null);
  cyl(fr * 0.28, fanH * 0.82, fx, fz, PCB + 0.8, 'y', boardAccentMat, boardEdge);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const bm = box(fr * 0.4, fanH * 0.65, 0.65, fx + Math.cos(a) * fr * 0.47, fz + Math.sin(a) * fr * 0.47, PCB + 0.8, boardAccentMat, boardDetailEdge);
    bm.rotation.y = -a + 0.48;
  }

  const finW = Math.min(13, e * 0.08);
  const finX = Math.min(fx + fr + finW / 2 + 1.5, e / 2 - finW / 2 - CLAMP_LIP - 1.5);
  const finSpanZ = fr * 1.85;
  const finCount = Math.max(8, Math.min(15, Math.floor(finSpanZ / 3.2)));
  box(finW, 0.8, finSpanZ, finX, fz, PCB, boardAccentMat, boardEdge);
  box(finW, 0.8, finSpanZ, finX, fz, PCB + comp - 0.8, boardAccentMat, boardEdge);
  for (let i = 0; i < finCount; i++) {
    const zPos = fz - finSpanZ / 2 + (i / (finCount - 1)) * finSpanZ;
    box(finW - 0.6, comp - 1.6, 0.55, finX, zPos, PCB + 0.8, boardFill, boardDetailEdge);
  }

  // CPU, heatpipes, VRMs
  const cpuX = -e * 0.03, cpuZ = -dp * 0.14;
  const cpuW = Math.min(26, e * 0.14), cpuD = Math.min(24, dp * 0.16);
  box(cpuW, 1.1, cpuD, cpuX, cpuZ, PCB, boardFill, boardEdge);
  box(cpuW * 0.52, 1.2, cpuD * 0.42, cpuX - cpuW * 0.1, cpuZ, PCB + 1.1, boardAccentMat, boardEdge);
  box(cpuW * 0.24, 1.2, cpuD * 0.36, cpuX + cpuW * 0.22, cpuZ, PCB + 1.1, boardAccentMat, boardEdge);
  const hpLen = Math.max(12, finX - cpuX + 4);
  const hpCenterX = (cpuX + finX) / 2;
  box(hpLen, 1.6, 4.2, hpCenterX, fz - 3.2, PCB + 2.4, boardAccentMat, boardEdge);
  box(hpLen, 1.6, 4.2, hpCenterX, fz + 3.2, PCB + 2.4, boardAccentMat, boardEdge);

  for (let i = 0; i < 5; i++) {
    const vx = cpuX - cpuW / 2 + 2.5 + i * ((cpuW - 5) / 4);
    box(3.8, 2.4, 3.8, vx, cpuZ - cpuD / 2 - 4.2, PCB, boardAccentMat, boardDetailEdge);
    cyl(1.5, 2.8, vx, cpuZ - cpuD / 2 - 8.2, PCB, 'y', boardFill, boardDetailEdge);
  }

  // Dual SO-DIMM RAM
  const ramW = Math.min(66, e * 0.31), ramD = 20, ramX = -e * 0.26;
  for (let i = 0; i < 2; i++) {
    const rz = -dp * 0.28 + i * 24;
    const hBase = PCB + i * 1.8;
    box(ramW + 3, 2.8, 3.4, ramX, rz - ramD / 2 + 1.7, hBase, boardAccentMat, boardEdge);
    box(1.8, 2.2, ramD, ramX - ramW / 2 - 1.1, rz, hBase, boardAccentMat, boardDetailEdge);
    box(1.8, 2.2, ramD, ramX + ramW / 2 + 1.1, rz, hBase, boardAccentMat, boardDetailEdge);
    box(ramW, 1.1, ramD - 2.5, ramX, rz + 1.0, hBase + 1.2, boardFill, boardEdge);
    const chipW = (ramW - 12) / 4;
    for (let c = 0; c < 4; c++) {
      const cx = ramX - ramW / 2 + 4 + chipW / 2 + c * (chipW + 1.3);
      box(chipW, 0.9, (ramD - 6) * 0.55, cx, rz + 1.2, hBase + 2.3, boardAccentMat, boardDetailEdge);
    }
  }

  // M.2 NVMe SSD + Wi-Fi + CMOS
  const ssdW = Math.min(76, e * 0.31), ssdD = Math.min(22, dp * 0.15);
  const ssdX = -e * 0.25, ssdZ = dp * 0.22;
  box(4.2, 3.2, ssdD, ssdX + ssdW / 2 - 2.1, ssdZ, PCB, boardAccentMat, boardEdge);
  cyl(2.4, 2.0, ssdX - ssdW / 2 + 1.5, ssdZ, PCB, 'y', boardAccentMat, boardEdge);
  box(ssdW - 3, 1.0, ssdD - 1, ssdX, ssdZ, PCB + 2.0, boardFill, boardEdge);
  box(7, 1.0, 7, ssdX + ssdW * 0.24, ssdZ, PCB + 3.0, boardAccentMat, boardDetailEdge);
  box(13, 1.1, ssdD * 0.62, ssdX - ssdW * 0.02, ssdZ, PCB + 3.0, boardAccentMat, boardDetailEdge);
  box(13, 1.1, ssdD * 0.62, ssdX - ssdW * 0.26, ssdZ, PCB + 3.0, boardAccentMat, boardDetailEdge);

  const wifiX = e * 0.02, wifiZ = dp * 0.23;
  box(3.5, 2.6, 16, wifiX - 9, wifiZ, PCB, boardAccentMat, boardEdge);
  box(20, 0.9, 15, wifiX, wifiZ, PCB + 1.6, boardFill, boardEdge);
  cyl(8.5, 2.6, e * 0.18, dp * 0.20, PCB, 'y', boardAccentMat, boardEdge);
  box(11, 1.4, 11, e * 0.04, dp * 0.05, PCB, boardAccentMat, boardEdge);

  // Back & Left I/O ports
  const port = (fn, x, z, rotY) => {
    const pg = new THREE.Group();
    pg.position.set(x, 0, z);
    pg.rotation.y = rotY;
    fn(pg);
    g.add(pg);
  };
  port((pg) => { box(9.5, 8.5, 11.5, 0, 0, PCB, boardAccentMat, boardEdge, pg); cyl(2.6, 12, 0, -0.5, PCB + 4.25, 'z', boardFill, boardDetailEdge, pg); }, -e * 0.36, -dp / 2 + 6, 0);
  port((pg) => { box(15.5, 11.5, 13.5, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, -e * 0.24, -dp / 2 + 7, 0);
  port((pg) => { box(14.5, 5.5, 10.5, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, -e * 0.11, -dp / 2 + 5.5, 0);
  port((pg) => { box(13, 6.2, 11, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, e * 0.16, -dp / 2 + 5.5, 0);
  port((pg) => { box(8.6, 3.2, 7.5, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, e * 0.28, -dp / 2 + 4, 0);

  port((pg) => { box(8.6, 3.2, 7.5, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, -e / 2 + 4, -dp * 0.30, Math.PI / 2);
  port((pg) => { box(14.5, 5.5, 10.5, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, -e / 2 + 5.5, -dp * 0.16, Math.PI / 2);
  port((pg) => { box(13, 6.2, 11, 0, 0, PCB, boardAccentMat, boardEdge, pg); }, -e / 2 + 5.5, dp * 0.17, Math.PI / 2);

  // Onboard power switch
  const pwrG = new THREE.Group();
  pwrG.position.set(-e / 2 + S.pwrX, 0, -dp / 2 + S.pwrY);
  box(6.8, 2.2, 6.8, 0, 0, PCB, boardAccentMat, boardEdge, pwrG);
  cyl(2.2, 1.8, 0, 0, PCB + 2.2, 'y', boardFill, boardEdge, pwrG);
  g.add(pwrG);

  return g;
}

/* ───────── Build cork sheet & die-cut parts ───────── */
function buildCork(footCoords) {
  const g = new THREE.Group();
  const wallH = H - T;
  const e = S.L, dp = S.B;
  const corkW = e + 28, corkD = dp + 54;
  const sheetX = -(W / 2 + wallH + corkW / 2 + 24);
  const sheetZ = 0;
  const padOffV = 11;
  const cfW = 18, cfD = 14, cfR = 3.5;

  const addCorkMesh = (shape, isFrame = false) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: CORK_T, bevelEnabled: false, curveSegments: 4 });
    const mesh = new THREE.Mesh(geo, isFrame ? corkFrameMat : corkMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.add(new THREE.LineSegments(shapeEdges(shape, CORK_T, 4), isFrame ? corkFrameEdgeMat : corkEdgeMat));
    g.add(mesh);
    return mesh;
  };

  const frameShape = rr(new THREE.Shape(), -corkW / 2, -corkD / 2, corkW / 2, corkD / 2, [4, 4, 4, 4]);
  const kerf = 1.0;
  frameShape.holes.push(
    rr(new THREE.Path(), -(e / 2 + kerf), padOffV - (dp / 2 + kerf), e / 2 + kerf, padOffV + (dp / 2 + kerf), [2.5, 2.5, 2.5, 2.5])
  );
  const footSheetPos = footCoords.map((_, i) => {
    const u = (i - 2) * 22;
    const v = -(corkD / 2 - 14);
    frameShape.holes.push(
      rr(new THREE.Path(), u - (cfW / 2 + kerf), v - (cfD / 2 + kerf), u + (cfW / 2 + kerf), v + (cfD / 2 + kerf), [cfR + 0.5, cfR + 0.5, cfR + 0.5, cfR + 0.5])
    );
    return { u, v };
  });

  // Cork power button
  const holeR = S.pwrType / 2;
  const flangeR = holeR + 1.6;
  const capR = holeR - 0.15;
  const btnU = 46;
  const btnV = -(corkD / 2 - 14);
  frameShape.holes.push(circ(btnU, btnV, flangeR + kerf, 20));

  const btnGroup = new THREE.Group();
  const flangeH = 1.8;
  const flangeShape = new THREE.Shape();
  flangeShape.absarc(0, 0, flangeR, 0, Math.PI * 2, false);
  const flangeMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(flangeShape, { depth: flangeH, bevelEnabled: false, curveSegments: 20 }), corkMat);
  flangeMesh.castShadow = flangeMesh.receiveShadow = true;
  flangeMesh.add(new THREE.LineSegments(shapeEdges(flangeShape, flangeH, 20), corkEdgeMat));
  btnGroup.add(flangeMesh);

  const capH = CORK_T - flangeH;
  const capShape = new THREE.Shape();
  capShape.absarc(0, 0, capR, 0, Math.PI * 2, false);
  const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: capH, bevelEnabled: false, curveSegments: 20 });
  capGeo.translate(0, 0, flangeH);
  const capMesh = new THREE.Mesh(capGeo, corkMat);
  capMesh.castShadow = capMesh.receiveShadow = true;
  capMesh.add(new THREE.LineSegments(shapeEdges(capShape, capH, 20).translate(0, 0, flangeH), corkEdgeMat));
  btnGroup.add(capMesh);

  const ringGeo = new THREE.RingGeometry(capR * 0.40, capR * 0.56, 20, 1, Math.PI * 0.72, Math.PI * 1.56);
  ringGeo.translate(0, 0, CORK_T + 0.03);
  btnGroup.add(new THREE.Mesh(ringGeo, pwrIconMat));

  const barGeo = new THREE.PlaneGeometry(capR * 0.16, capR * 0.54);
  barGeo.translate(0, capR * 0.35, CORK_T + 0.03);
  btnGroup.add(new THREE.Mesh(barGeo, pwrIconMat));

  // Subtle red status halo flush on the aluminum lid around the cork power button (HeartOS chapter)
  const pulseGeo = new THREE.RingGeometry(holeR + 0.6, holeR + 1.8, 32);
  pulseGeo.translate(0, 0, flangeH + T + 0.18);
  const pulseRing = new THREE.Mesh(pulseGeo, osPulseMat);
  btnGroup.add(pulseRing);

  btnGroup.rotation.x = -Math.PI / 2;
  g.add(btnGroup);

  const pwrCork = {
    mesh: btnGroup,
    pulseRing,
    startX: sheetX + btnU,
    startZ: sheetZ - btnV,
    flangeH,
  };

  const frameMesh = addCorkMesh(frameShape, true);

  const padShape = rr(new THREE.Shape(), -e / 2, -dp / 2, e / 2, dp / 2, [2, 2, 2, 2]);
  padShape.holes.push(...vents(-e / 2 + 24, -dp * 0.18, e / 2 - 24, dp * 0.18, 120));
  const padMesh = addCorkMesh(padShape, false);

  const slotW = FOOT_W + 0.6, slotD = T + 0.6;
  const footMeshes = footCoords.map(([fx, fy], i) => {
    const fs = rr(new THREE.Shape(), -cfW / 2, -cfD / 2, cfW / 2, cfD / 2, [cfR, cfR, cfR, cfR]);
    fs.holes.push(rectHole(-slotW / 2, -slotD / 2, slotW / 2, slotD / 2));
    const m = addCorkMesh(fs, false);
    const { u, v } = footSheetPos[i];
    return {
      mesh: m,
      startX: sheetX + u,
      startZ: sheetZ - v,
      targetX: fx,
      targetZ: -(fy + FOOT_LEN / 2 - T / 2),
    };
  });

  return { g, frameMesh, padMesh, padOffV, footMeshes, pwrCork, sheetX, sheetZ };
}

/* ───────── Build sheet-metal case ───────── */
const folds = { feet: [], clampBase: [], clampTop: [], tabs: [], fb: [], side: [], top: [], lip: [] };
let topLidGroup = null;

function addPanel(parent, shape, holes) {
  shape.holes.push(...holes);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 4 });
  const mesh = new THREE.Mesh(geo, caseMat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.add(new THREE.LineSegments(shapeEdges(shape, T, 4), edgeMat));
  parent.add(mesh);
  return mesh;
}

function hinge(parent, x, y, rotZ, len, list, slots = []) {
  const h = new THREE.Group();
  h.position.set(x, y, 0);
  h.rotation.z = rotZ;
  parent.add(h);
  const f = new THREE.Group();
  h.add(f);
  const bridges = hingeBridges(len, slots);
  const pts = [];
  for (const [b0, b1] of bridges) {
    pts.push(new THREE.Vector3(b0, 0, T + 0.15), new THREE.Vector3(b1, 0, T + 0.15));
  }
  const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), bendMat);
  line.computeLineDistances();
  h.add(line);
  folds[list].push(f);
  return f;
}

const root = new THREE.Group();
root.rotation.x = -Math.PI / 2;
root.position.y = FEET;
scene.add(root);

const boardGroup = buildBoard();
scene.add(boardGroup);

const footCoords = [
  [-W / 2 + 18, -D / 2 + 16],
  [-W / 2 + 18,  D / 2 - 16],
  [ W / 2 - 18, -D / 2 + 16],
  [ W / 2 - 18,  D / 2 - 16],
];
const corkAnim = buildCork(footCoords);
scene.add(corkAnim.g);

const wallH = H - T;
const ymid = wallH / 2;
const tabLen = wallH - 6;
const fbW = W - 2 * T;
const lipScrewX = fbW / 2 - 14;
const lw = W - 2 * R - 2;

const fbSlots = hingeSlots(fbW);
const sideSlots = hingeSlots(D);
const lipSlots = hingeSlots(lw, {
  endB: 5.0, bridgeW: 5.2, targetSlot: 18,
  keepSolid: [{ x: -lipScrewX, halfW: 4.5 }, { x: lipScrewX, halfW: 4.5 }],
});
const tabSlots = tabHingeSlots(tabLen);
const clampSlots = [[-2.2, 2.2]];

// Bottom plate + clamps + foot prongs
{
  const bh = [];
  const e = S.L, dp = S.B;
  const riserH = T + STANDOFF + PCB;
  const clampTotal = riserH + CLAMP_LIP;
  const kerf = 0.8;

  bh.push(rr(new THREE.Path(), -e / 2, -(CLAMP_W / 2 + kerf), -e / 2 + clampTotal + kerf, CLAMP_W / 2 + kerf, [0, 0, 0, 0], 4, { left: { slots: clampSlots, d: -CLAMP_SLOT_D } }));
  bh.push(rr(new THREE.Path(), e / 2 - clampTotal - kerf, -(CLAMP_W / 2 + kerf), e / 2, CLAMP_W / 2 + kerf, [0, 0, 0, 0], 4, { right: { slots: clampSlots, d: -CLAMP_SLOT_D } }));
  bh.push(rr(new THREE.Path(), -(CLAMP_W / 2 + kerf), -dp / 2, CLAMP_W / 2 + kerf, -dp / 2 + clampTotal + kerf, [0, 0, 0, 0], 4, { bottom: { slots: clampSlots, d: -CLAMP_SLOT_D } }));
  bh.push(rr(new THREE.Path(), -(CLAMP_W / 2 + kerf), dp / 2 - clampTotal - kerf, CLAMP_W / 2 + kerf, dp / 2, [0, 0, 0, 0], 4, { top: { slots: clampSlots, d: -CLAMP_SLOT_D } }));

  [[-e / 2, 0, -Math.PI / 2], [e / 2, 0, Math.PI / 2], [0, -dp / 2, 0], [0, dp / 2, Math.PI]].forEach(([cx, cy, rz]) => {
    const cf = hinge(root, cx, cy, rz, CLAMP_W, 'clampBase', clampSlots);
    addPanel(cf, rr(new THREE.Shape(), -CLAMP_W / 2, 0, CLAMP_W / 2, riserH, [0, 0, 0, 0], 16, {
      bottom: { slots: clampSlots, d: CLAMP_SLOT_D },
      top: { slots: clampSlots, d: CLAMP_SLOT_D },
    }), []);
    const lf = hinge(cf, 0, riserH, 0, CLAMP_W, 'clampTop', clampSlots);
    addPanel(lf, flapShape(CLAMP_W, CLAMP_LIP, 2, { bottom: { slots: clampSlots, d: CLAMP_SLOT_D } }), []);
  });

  footCoords.forEach(([fx, fy]) => {
    bh.push(rectHole(fx - (FOOT_W / 2 + kerf), fy - FOOT_LEN / 2 - kerf, fx + (FOOT_W / 2 + kerf), fy + FOOT_LEN / 2));
    const ff = hinge(root, fx, fy + FOOT_LEN / 2, Math.PI, FOOT_W, 'feet');
    addPanel(ff, footProngShape(FOOT_W, FOOT_LEN), []);
  });

  bh.push(...vents(-e / 2 + 24, -dp * 0.18, e / 2 - 24, dp * 0.18, 120));
  addPanel(root, rr(new THREE.Shape(), -W / 2, -D / 2, W / 2, D / 2, [0, 0, 0, 0], 16, {
    bottom: { slots: fbSlots, d: BEND_SLOT_D },
    top: { slots: fbSlots, d: BEND_SLOT_D },
    right: { slots: sideSlots, d: BEND_SLOT_D },
    left: { slots: sideSlots, d: BEND_SLOT_D },
  }), bh);
}

const ioHoles = (side, spanW) => {
  if (!S.ioSides[side]) return [];
  const y0 = STANDOFF;
  const gridH = Math.min(Math.max(13, S.Hc * 0.72), wallH - LIP - y0 - 2);
  return breakoutGrid(-(spanW / 2 - 22), y0, spanW / 2 - 22, y0 + gridH, S.tile);
};

const addTabs = (f) => {
  [[fbW / 2, -Math.PI / 2], [-fbW / 2, Math.PI / 2]].forEach(([x, rz]) => {
    const tf = hinge(f, x, ymid, rz, tabLen, 'tabs', tabSlots);
    addPanel(tf, flapShape(tabLen, TAB, 2, { bottom: { slots: tabSlots, d: TAB_SLOT_D } }), [
      circ(tabLen / 4, TAB / 2, 1.7), circ(-tabLen / 4, TAB / 2, 1.7),
    ]);
  });
};

// Front wall
{
  const f = hinge(root, 0, -D / 2, Math.PI, fbW, 'fb', fbSlots);
  addPanel(f, flapShape(fbW, wallH, R, {
    bottom: { slots: fbSlots, d: BEND_SLOT_D },
    right: { slots: tabSlots, d: TAB_SLOT_D },
    left: { slots: tabSlots, d: TAB_SLOT_D },
  }), [circ(lipScrewX, wallH - LIP / 2, 1.7), circ(-lipScrewX, wallH - LIP / 2, 1.7)]);
  addTabs(f);
}

// Back wall + Top lid + Front lip
{
  const f = hinge(root, 0, D / 2, 0, fbW, 'fb', fbSlots);
  addPanel(f, rr(new THREE.Shape(), -fbW / 2, 0, fbW / 2, wallH, [0, 0, 0, 0], 16, {
    bottom: { slots: fbSlots, d: BEND_SLOT_D },
    top: { slots: fbSlots, d: BEND_SLOT_D },
    right: { slots: tabSlots, d: TAB_SLOT_D },
    left: { slots: tabSlots, d: TAB_SLOT_D },
  }), ioHoles('back', fbW));
  addTabs(f);

  const tf = hinge(f, 0, wallH, 0, fbW, 'top', fbSlots);
  topLidGroup = tf;
  const pwrR = S.pwrType / 2;
  const pwrTx = -S.L / 2 + S.pwrX;
  const pwrTy = MARGIN + T + S.pwrY;
  const pwrKeepOut = { x: pwrTx, y: pwrTy, r: pwrR + 4.0 };
  const th = [...vents(8, 14, W / 2 - 14, D - 14, 260, pwrKeepOut), circ(pwrTx, pwrTy, pwrR, 24)];
  const topMesh = addPanel(tf, flapShape(W, D + T, R, {
    bottom: { slots: fbSlots, d: BEND_SLOT_D },
    top: { slots: lipSlots, d: LIP_SLOT_D },
  }), th);
  tf.userData.topMesh = topMesh;
  tf.userData.topDecal = null;

  // Load real product logo onto the top lid (adapted for raw aluminum finish)
  const logoImg = new Image();
  logoImg.onload = () => {
    const iw = logoImg.naturalWidth || logoImg.width;
    const ih = logoImg.naturalHeight || logoImg.height;
    const c = document.createElement('canvas');
    c.width = iw; c.height = ih;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(logoImg, 0, 0);
    const data = ctx.getImageData(0, 0, iw, ih).data;
    let minX = iw, minY = ih, maxX = -1, maxY = -1;
    for (let y = 0; y < ih; y++) {
      for (let x = 0; x < iw; x++) {
        if (data[(y * iw + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const pad = 2;
    const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
    const sw = Math.min(iw, maxX - minX + 1 + pad * 2);
    const sh = Math.min(ih, maxY - minY + 1 + pad * 2);
    const out = document.createElement('canvas');
    out.width = sw; out.height = sh;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.drawImage(logoImg, sx, sy, sw, sh, 0, 0, sw, sh);
    const imgData = octx.getImageData(0, 0, sw, sh);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue;
      px[i] = 255;
      px[i + 1] = 255;
      px[i + 2] = 255;
    }
    octx.putImageData(imgData, 0, 0);

    const b = document.createElement('canvas');
    b.width = sw; b.height = sh;
    const bctx = b.getContext('2d');
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(0, 0, sw, sh);
    bctx.save();
    bctx.filter = 'blur(2px)';
    bctx.globalCompositeOperation = 'destination-out';
    bctx.drawImage(out, 0, 0);
    bctx.restore();
    bctx.globalCompositeOperation = 'destination-over';
    bctx.fillStyle = '#000000';
    bctx.fillRect(0, 0, sw, sh);

    const tex = new THREE.CanvasTexture(out);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;

    const bumpTex = new THREE.CanvasTexture(b);
    bumpTex.anisotropy = 8;

    const mat = engrMat.clone();
    mat.map = tex;
    mat.bumpMap = bumpTex;
    mat.bumpScale = 0.85;

    let lh = 6.5, lwLogo = lh * (sw / sh);
    const maxW = W / 2 - 26;
    if (lwLogo > maxW) { lh *= maxW / lwLogo; lwLogo = maxW; }
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(lwLogo, lh), mat);
    decal.rotation.x = Math.PI;
    decal.position.set(-W / 2 + 14 + lwLogo / 2, 14 + lh / 2, -DECAL_OFFSET);
    tf.add(decal);
    tf.userData.topDecal = decal;
    applyFold(curFold);
    needs3DRender = true;
  };
  logoImg.src = 'icons/product-logo.png';

  const lf = hinge(tf, 0, D + T, 0, lw, 'lip', lipSlots);
  addPanel(lf, flapShape(lw, LIP, 2, { bottom: { slots: lipSlots, d: LIP_SLOT_D } }), [
    circ(lipScrewX, LIP / 2, 1.7), circ(-lipScrewX, LIP / 2, 1.7),
  ]);
}

// Side walls
const tabHolesSide = () => {
  const out = [];
  const dx = D / 2 - T - TAB / 2;
  [dx, -dx].forEach(lx => [ymid - tabLen / 4, ymid + tabLen / 4].forEach(ly => out.push(circ(lx, ly, 1.7))));
  return out;
};
[['right', W / 2, -Math.PI / 2], ['left', -W / 2, Math.PI / 2]].forEach(([side, x, rz]) => {
  const f = hinge(root, x, 0, rz, D, 'side', sideSlots);
  const holes = [...ioHoles(side, D), ...tabHolesSide()];
  if (!S.ioSides[side]) holes.push(...vents(-D / 2 + 24, wallH * 0.3, D / 2 - 24, wallH * 0.72, 120));
  addPanel(f, flapShape(D, wallH, R, { bottom: { slots: sideSlots, d: BEND_SLOT_D } }), holes);
});

/* ───────── Folding choreography (0 = flat plates → 1 = assembled server) ───────── */
const ease = (t, a, b) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

let curFold = 0;

function applyFold(t) {
  curFold = t;
  const A = Math.PI / 2;

  const footBend = ease(t, 0.04, 0.22);
  const clampUp = ease(t, 0.04, 0.22);
  const tabFold = ease(t, 0.04, 0.20);
  folds.feet.forEach(f => { f.rotation.x = -A * footBend; });
  folds.clampBase.forEach(f => { f.rotation.x = A * clampUp; });
  folds.tabs.forEach(f => {
    f.rotation.x = A * tabFold;
    f.position.z = T * tabFold;
  });

  const liftUp = ease(t, 0.04, 0.22);
  const pressFoot = ease(t, 0.32, 0.44);
  const rootY = liftUp * (FEET + 8) - pressFoot * 8;
  root.position.y = rootY;

  const boardFade = ease(t, 0.38, 0.45);
  const boardDrop = ease(t, 0.38, 0.54);
  boardGroup.position.set(0, rootY + T + STANDOFF + (1 - boardDrop) * 60, 0);
  boardPcbMat.opacity = 0.42 * boardFade;
  boardFill.opacity = 0.68 * boardFade;
  boardAccentMat.opacity = 0.82 * boardFade;
  boardEdge.opacity = 0.68 * boardFade;
  boardDetailEdge.opacity = 0.42 * boardFade;
  boardOutlineMat.opacity = 0.40 * boardFade;
  boardGroup.visible = boardFade > 0.005;

  const clampLock = ease(t, 0.50, 0.64);
  folds.clampTop.forEach(f => { f.rotation.x = -A * clampLock; });

  const fbFold = ease(t, 0.62, 0.78);
  const sideFold = ease(t, 0.70, 0.86);
  const topFold = ease(t, 0.82, 0.95);
  folds.fb.forEach(f => { f.rotation.x = A * fbFold; });
  folds.side.forEach(f => { f.rotation.x = A * sideFold; });
  folds.top.forEach(f => {
    f.rotation.x = A * topFold;
    if (f.userData.topMesh) f.userData.topMesh.position.z = -T * topFold;
    if (f.userData.topDecal) f.userData.topDecal.position.z = -DECAL_OFFSET - T * topFold;
  });
  folds.lip.forEach(f => { f.rotation.x = A * ease(t, 0.93, 1.00); });

  bendMat.opacity = 1 - ease(t, 0, 0.15);
  root.updateMatrixWorld(true);

  const { frameMesh, padMesh, padOffV, footMeshes, pwrCork, sheetX, sheetZ } = corkAnim;
  const pop = ease(t, 0.02, 0.16);
  const frameFade = ease(t, 0.44, 0.64);
  frameMesh.position.set(sheetX - frameFade * 28, 0, sheetZ);
  corkFrameMat.opacity = 1 - frameFade;
  corkFrameEdgeMat.opacity = 0.38 * (1 - frameFade);
  frameMesh.visible = frameFade < 0.995;

  const padMove = ease(t, 0.15, 0.42);
  const px = THREE.MathUtils.lerp(sheetX, 0, padMove);
  const pz = THREE.MathUtils.lerp(sheetZ - padOffV, 0, padMove);
  const pyLift = pop * (1 - padMove) * 20 + Math.sin(padMove * Math.PI) * 32;
  const pyBase = THREE.MathUtils.lerp(0, rootY + T, padMove);
  padMesh.position.set(px, pyBase + pyLift, pz);

  const footMove = ease(t, 0.18, 0.32);
  footMeshes.forEach(fm => {
    fm.mesh.position.set(
      THREE.MathUtils.lerp(fm.startX, fm.targetX, footMove),
      Math.sin(footMove * Math.PI) * 1.2,
      THREE.MathUtils.lerp(fm.startZ, fm.targetZ, footMove)
    );
  });

  if (pwrCork && topLidGroup) {
    const moveXZ = ease(t, 0.14, 0.36);
    const seatIn = ease(t, 0.36, 0.43);
    const pwrTx = -S.L / 2 + S.pwrX;
    const pwrTy = MARGIN + T + S.pwrY;
    const lidWorldPos = new THREE.Vector3(pwrTx, pwrTy, T + pwrCork.flangeH - T * topFold).applyMatrix4(topLidGroup.matrixWorld);
    const lidWorldRotX = Math.PI / 2 + A * (fbFold + topFold);

    const bx = THREE.MathUtils.lerp(pwrCork.startX, lidWorldPos.x, moveXZ);
    const bz = THREE.MathUtils.lerp(pwrCork.startZ, lidWorldPos.z, moveXZ);
    const startLift = pop * 24;
    const hoverY = lidWorldPos.y + 18 * (1 - seatIn);
    const arcY = Math.sin(moveXZ * Math.PI) * 78;
    pwrCork.mesh.position.set(bx, THREE.MathUtils.lerp(startLift, hoverY, moveXZ) + arcY, bz);
    pwrCork.mesh.rotation.x = THREE.MathUtils.lerp(-Math.PI / 2, lidWorldRotX, moveXZ);
  }
}

/* ───────── Scroll-synchronized camera & chapter choreography ───────── */
// Keyframes along story scroll p in [0, 1]
// ox: horizontal screen framing (- = 3D on RIGHT, + = 3D on LEFT)
// az: azimuth around Y (rad), el: elevation (rad), dist: camera distance (small = big close-up, large = small overview)
// tx/ty/tz: look-at target, fold: 1 = finished case, 0 = flat aluminum & cork plates
const KEYS = [
  { p: 0.00, ox: -0.19, az:  0.54, el: 0.46, dist:  465, tx:    0, ty: 20, tz:   0, fold: 1.00 }, // 01 Finished case — RIGHT, big close-up
  { p: 0.20, ox: -0.19, az:  0.14, el: 0.42, dist:  500, tx:    0, ty: 20, tz:   0, fold: 1.00 }, // 01 Gentle orbit before opening
  { p: 0.38, ox:  0.19, az: -0.56, el: 0.54, dist:  585, tx:   -6, ty: 24, tz:  -6, fold: 0.54 }, // 02 Sweeps FULL LEFT — opens to reveal mainboard
  { p: 0.50, ox:  0.19, az: -0.84, el: 0.62, dist:  640, tx:  -18, ty: 22, tz: -14, fold: 0.46 }, // 02 Shows clamps, cork bed & IO side
  { p: 0.65, ox: -0.14, az: -0.16, el: 1.02, dist: 1260, tx: -145, ty:  8, tz: -72, fold: 0.00 }, // 03 Sweeps FULL RIGHT — zooms out small, unfolds flat
  { p: 0.74, ox: -0.14, az:  0.14, el: 0.94, dist: 1200, tx: -135, ty: 10, tz: -64, fold: 0.06 }, // 03 Flat aluminum + cork plates overview
  { p: 0.87, ox:  0.20, az:  0.58, el: 0.50, dist:  500, tx:    0, ty: 20, tz:   0, fold: 1.00 }, // 04 Sweeps FULL LEFT — folds shut & zooms big for OS + Apps
  { p: 1.00, ox:  0.20, az:  0.90, el: 0.45, dist:  475, tx:    0, ty: 20, tz:   0, fold: 1.00 }, // 04 Closing hero orbit
];

function sampleKeyframes(p) {
  const clamped = Math.min(1, Math.max(0, p));
  let i = 0;
  while (i < KEYS.length - 2 && clamped > KEYS[i + 1].p) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const u = (clamped - a.p) / Math.max(1e-5, b.p - a.p);
  const s = u * u * (3 - 2 * u);
  return {
    ox:   THREE.MathUtils.lerp(a.ox, b.ox, s),
    az:   THREE.MathUtils.lerp(a.az, b.az, s),
    el:   THREE.MathUtils.lerp(a.el, b.el, s),
    dist: THREE.MathUtils.lerp(a.dist, b.dist, s),
    tx:   THREE.MathUtils.lerp(a.tx, b.tx, s),
    ty:   THREE.MathUtils.lerp(a.ty, b.ty, s),
    tz:   THREE.MathUtils.lerp(a.tz, b.tz, s),
    fold: THREE.MathUtils.lerp(a.fold, b.fold, s),
  };
}

let targetProgress = 0;
let curProgress = 0;
let activeChapter = -1;
let isStoryVisible = true;
let viewportW = window.innerWidth;
let viewportH = window.innerHeight;

function getChapterIndex(p) {
  if (p < 0.25) return 0;
  if (p < 0.52) return 1;
  if (p < 0.77) return 2;
  return 3;
}

function updateChapterUI(idx) {
  if (idx === activeChapter) return;
  activeChapter = idx;
  if (counterEl) counterEl.textContent = `0${idx + 1} / 04`;
  if (storySticky) {
    storySticky.dataset.side = chapterEls[idx]?.dataset.align || 'left';
  }
  chapterEls.forEach((el, i) => {
    el.classList.toggle('is-active', i === idx);
  });
  tickBtns.forEach((btn, i) => {
    btn.classList.toggle('is-active', i === idx);
    btn.classList.toggle('is-done', i < idx);
    btn.setAttribute('aria-selected', i === idx ? 'true' : 'false');
  });
}

// Smooth scrolling via Lenis (disabled when reduced motion is preferred)
const lenis = prefersReducedMotion.matches
  ? null
  : new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      anchors: true,
    });

// Clickable chapter ticks jump cleanly to each chapter's showcase sweet spot
const CHAPTER_TARGETS = [0.06, 0.40, 0.66, 0.90];
tickBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const step = Number(btn.dataset.step);
    const rect = storyEl.getBoundingClientRect();
    const storyTop = window.scrollY + rect.top;
    const maxScroll = Math.max(1, storyEl.offsetHeight - window.innerHeight);
    const targetY = storyTop + CHAPTER_TARGETS[step] * maxScroll;
    if (lenis) {
      lenis.scrollTo(targetY, { duration: 1.15 });
    } else {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  });
});

let lastScrollY = window.scrollY;

function readScroll() {
  const y = window.scrollY;
  topbar?.classList.toggle('is-scrolled', y > 24);
  if (topbar) {
    if (lightSection) {
      const lr = lightSection.getBoundingClientRect();
      const barRect = topbar.getBoundingClientRect();
      const barMid = Math.max(24, barRect.top + barRect.height * 0.5);
      topbar.classList.toggle('is-dark', lr.top <= barMid && lr.bottom >= barMid);
    }
    const delta = y - lastScrollY;
    if (y <= 120) {
      topbar.classList.remove('is-hidden');
    } else if (delta > 6) {
      topbar.classList.add('is-hidden');
    } else if (delta < -4) {
      topbar.classList.remove('is-hidden');
    }
  }
  lastScrollY = y;

  if (heroEl && !prefersReducedMotion.matches) {
    const heroP = Math.min(1, Math.max(0, y / Math.max(1, window.innerHeight * 0.65)));
    heroEl.style.setProperty('--hero-p', heroP.toFixed(3));
  }

  scrollCue?.classList.toggle('is-hidden', y > 80);

  if (storyEl) {
    const rect = storyEl.getBoundingClientRect();
    const maxScroll = Math.max(1, storyEl.offsetHeight - window.innerHeight);
    targetProgress = Math.min(1, Math.max(0, -rect.top / maxScroll));
    updateChapterUI(getChapterIndex(targetProgress));
  }

  updateCaseSpinScroll();
}

window.addEventListener('scroll', readScroll, { passive: true });
lenis?.on('scroll', readScroll);

/* ───────── Resize & dynamic left/right view framing ───────── */
function applyCameraFraming(ox) {
  const w = Math.max(1, viewportW);
  const h = Math.max(1, viewportH);
  if (w > 820) {
    camera.setViewOffset(w, h, w * ox, 0, w, h);
  } else {
    // On mobile: 3D sits in upper half with subtle horizontal motion
    camera.setViewOffset(w, h, w * ox * 0.25, h * 0.17, w, h);
  }
  camera.updateProjectionMatrix();
}

function resize() {
  const parent = canvas.parentElement;
  const w = parent ? parent.clientWidth : window.innerWidth;
  const h = parent ? parent.clientHeight : window.innerHeight;
  viewportW = w;
  viewportH = h;
  renderer.setSize(w, h, false);
  camera.aspect = w / Math.max(1, h);
  applyCameraFraming(sampleKeyframes(curProgress).ox);
  needs3DRender = true;
}

let needs3DRender = true;
let lastFoldRendered = -1;

new ResizeObserver(resize).observe(canvas.parentElement || document.body);
resize();

// Pause GPU rendering when the sticky 3D section is completely offscreen
if ('IntersectionObserver' in window && storyEl) {
  const storyObs = new IntersectionObserver((entries) => {
    isStoryVisible = entries[0].isIntersecting;
    if (isStoryVisible) needs3DRender = true;
  }, { rootMargin: '120px 0px' });
  storyObs.observe(storyEl);
}

// Pause offscreen videos so the tablet hardware video decoder can sleep
if ('IntersectionObserver' in window) {
  const videos = [...document.querySelectorAll('video')];
  if (videos.length) {
    const vidObs = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        const v = entry.target;
        if (entry.isIntersecting) {
          v.play().catch(() => {});
        } else if (!v.paused) {
          v.pause();
        }
      });
    }, { rootMargin: '120px 0px' });
    videos.forEach((v) => vidObs.observe(v));
  }
}

/* ───────── Render loop (on-demand 3D + throttled 2D bitfield) ───────── */
const clock = new THREE.Clock();
const camTarget = new THREE.Vector3();

function renderFrame() {
  const k = sampleKeyframes(curProgress);
  if (Math.abs(k.fold - lastFoldRendered) > 0.0005) {
    applyFold(k.fold);
    lastFoldRendered = k.fold;
    renderer.shadowMap.needsUpdate = true;
  }
  applyCameraFraming(k.ox);

  // Responsive distance scaling so narrow viewports never clip
  const aspectScale = viewportW < 820
    ? Math.max(1.22, 1.02 / Math.max(0.45, camera.aspect))
    : Math.max(1.0, 1.32 / Math.max(0.7, camera.aspect));
  const dist = k.dist * aspectScale;

  const az = k.az;
  const el = k.el;

  camTarget.set(k.tx, k.ty, k.tz);
  camera.position.set(
    camTarget.x + dist * Math.cos(el) * Math.sin(az),
    camTarget.y + dist * Math.sin(el),
    camTarget.z + dist * Math.cos(el) * Math.cos(az)
  );
  camera.lookAt(camTarget);

  const osActive = ease(curProgress, 0.78, 0.87);
  osPulseMat.opacity = osActive > 0.01 ? osActive * 0.65 : 0;

  try {
    renderer.render(scene, camera);
  } catch {
    // ignore transient context loss
  }
}

function loop(now = performance.now()) {
  lenis?.raf(now);

  const dt = Math.min(clock.getDelta(), 0.05);

  if (prefersReducedMotion.matches) {
    if (curProgress !== targetProgress) {
      curProgress = targetProgress;
      needs3DRender = true;
    }
  } else if (Math.abs(targetProgress - curProgress) > 0.0003) {
    const damp = 1 - Math.exp(-8.5 * dt);
    curProgress += (targetProgress - curProgress) * damp;
    needs3DRender = true;
  } else if (curProgress !== targetProgress) {
    curProgress = targetProgress;
    needs3DRender = true;
  }

  if (isStoryVisible && needs3DRender && !document.hidden) {
    needs3DRender = false;
    renderFrame();
  }
  updateBitField(now);
  requestAnimationFrame(loop);
}

/* ───────── Scroll-driven 360° Case Image Sequence (#gehaeuse) ───────── */
let updateCaseSpinScroll = () => {};

{
  const spinSection = document.getElementById('gehaeuse');
  const spinCanvas = document.getElementById('caseSpinCanvas');

  if (spinSection && spinCanvas) {
    const sctx = spinCanvas.getContext('2d');
    const SPIN_FRAMES = 49;
    const frames = new Array(SPIN_FRAMES);
    let targetSpinFrame = 0;
    let drawnSpinFrame = -1;
    let preloadedAll = false;

    function frameUrl(idx) {
      return `media/case-spin/${String(idx).padStart(2, '0')}.webp?v=3`;
    }

    function drawSpinFrame(idx) {
      if (!sctx) return;
      let img = frames[idx];
      let actualIdx = idx;

      if (!img || !img.complete || img.naturalWidth === 0) {
        // Fallback to nearest already-loaded frame while streaming in
        let bestDist = Infinity;
        for (let i = 0; i < SPIN_FRAMES; i++) {
          const cand = frames[i];
          if (cand && cand.complete && cand.naturalWidth > 0) {
            const d = Math.abs(i - idx);
            if (d < bestDist) {
              bestDist = d;
              img = cand;
              actualIdx = i;
            }
          }
        }
      }

      if (!img || !img.complete || img.naturalWidth === 0) return;
      if (actualIdx === drawnSpinFrame) return;

      if (spinCanvas.width !== img.naturalWidth || spinCanvas.height !== img.naturalHeight) {
        spinCanvas.width = img.naturalWidth;
        spinCanvas.height = img.naturalHeight;
      }
      sctx.clearRect(0, 0, spinCanvas.width, spinCanvas.height);
      sctx.drawImage(img, 0, 0, spinCanvas.width, spinCanvas.height);
      drawnSpinFrame = actualIdx;
    }

    function loadFrame(idx, highPriority = false) {
      if (frames[idx]) return;
      const img = new Image();
      img.decoding = 'async';
      if (highPriority) img.fetchPriority = 'high';
      img.onload = () => {
        if (idx === targetSpinFrame || drawnSpinFrame === -1) {
          drawnSpinFrame = -1;
          drawSpinFrame(targetSpinFrame);
        }
      };
      img.src = frameUrl(idx);
      frames[idx] = img;
    }

    function preloadAllFrames() {
      if (preloadedAll) return;
      preloadedAll = true;
      for (let i = 1; i < SPIN_FRAMES; i++) {
        loadFrame(i);
      }
    }

    // Eagerly load first frame so the stage is immediately populated
    loadFrame(0, true);

    if ('IntersectionObserver' in window) {
      const spinObs = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) {
          preloadAllFrames();
          spinObs.disconnect();
        }
      }, { rootMargin: '900px 0px' });
      spinObs.observe(spinSection);
    } else {
      preloadAllFrames();
    }

    updateCaseSpinScroll = () => {
      const rect = spinSection.getBoundingClientRect();
      const maxScroll = Math.max(1, spinSection.offsetHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, -rect.top / maxScroll));
      const idx = Math.round(progress * (SPIN_FRAMES - 1));

      if (idx !== targetSpinFrame) {
        targetSpinFrame = idx;
        drawSpinFrame(idx);
      }
    };
  }
}

/* ───────── Fixed viewport dot-matrix with fading 0 / 1 glyphs ───────── */
const bitCanvas = document.getElementById('bitField');
let updateBitField = () => {};

if (bitCanvas) {
  const bctx = bitCanvas.getContext('2d');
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

    // Keep existing 0/1 glyphs intact on mobile address-bar resize; only prune out-of-bounds cells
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
    let lastBitDraw = 0;
    updateBitField = (now) => {
      if (document.hidden || now - lastBitDraw < 42) return;
      lastBitDraw = now;
      const maxBits = Math.max(18, Math.round((cols * rows) * 0.16));
      if (now >= nextSpawn) {
        if (activeBits.size < maxBits) spawnBit(now, false);
        if (activeBits.size < maxBits - 4) spawnBit(now, false);
        nextSpawn = now + 180 + Math.random() * 240;
      }
      drawBitField(now);
    };
  }
}

// Initial state & boot
readScroll();
curProgress = targetProgress;
renderer.shadowMap.needsUpdate = true;
renderFrame();
needs3DRender = false;
loop();

// Register Service Worker for offline PWA support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
