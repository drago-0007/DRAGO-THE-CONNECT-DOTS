/**
 * Shared procedural organic black-fire simulation & rendering engine for DEMON CASTLE.
 *
 * Design principles:
 * - Amaterasu-inspired deep obsidian black flames with charcoal smoke envelopes and
 *   restrained dark-crimson internal core seams — never neon lines, uniform dots, or blur washes.
 * - Seamless periodic multi-octave noise around true rounded-rectangle arc-length so flames
 *   flow continuously clockwise across all 4 sides and wrap naturally around every corner.
 * - Buoyant upward curl bias on every edge, irregular merging/splitting tongues, and detaching
 *   secondary flame curls (tapered organic shapes, never uniform circles).
 * - One shared module-level requestAnimationFrame scheduler across the entire app to prevent
 *   duplicate animation loops and eliminate per-frame React state updates.
 */

export type OrganicFireTier = 'subtle' | 'normal' | 'premium';

export interface PerimeterSample {
  x: number;
  y: number;
  nx: number;
  ny: number;
  tx: number;
  ty: number;
  isCorner: boolean;
}

export interface RoundedRectMetrics {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  topLen: number;
  rightLen: number;
  bottomLen: number;
  leftLen: number;
  arcLen: number;
  totalLen: number;
}

export interface DetachedWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  bend: number;
  spin: number;
  phase: number;
  hasEmber: boolean;
}

export interface OrganicFlameState {
  time: number;
  surge: number;
  lastBurstToken: number;
  spawnAccum: number;
  seedOffset: number;
  wisps: DetachedWisp[];
}

export function createOrganicFlameState(seedOffset = 0): OrganicFlameState {
  return {
    time: seedOffset * 3.17,
    surge: 0,
    lastBurstToken: 0,
    spawnAccum: 0,
    seedOffset,
    wisps: [],
  };
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Seamless periodic value noise over u ∈ [0, 1) with integer frequency `freq`.
 */
function periodicNoise1D(u: number, freq: number, seed: number): number {
  const x = (((u % 1) + 1) % 1) * freq;
  const i0 = Math.floor(x) % freq;
  const i1 = (i0 + 1) % freq;
  const f = smoothstep(x - Math.floor(x));
  const a = hash1(i0 + seed * 57.3);
  const b = hash1(i1 + seed * 57.3);
  return a + (b - a) * f;
}

/**
 * Non-repeating multi-octave periodic FBM driving irregular flame tongues around a closed loop.
 */
export function periodicFlameNoise(
  u: number,
  time: number,
  seed: number,
  baseFreq = 16
): number {
  const n1 = periodicNoise1D(u - time * 0.042, baseFreq, seed + time * 0.13);
  const n2 = periodicNoise1D(u - time * 0.071, baseFreq * 2, seed + 19.7 + time * 0.27);
  const n3 = periodicNoise1D(u + time * 0.023, baseFreq * 3, seed + 41.3 + time * 0.41);
  const n4 = periodicNoise1D(u - time * 0.113, Math.max(8, Math.round(baseFreq * 4.5)), seed + 73.1 + time * 0.63);
  return n1 * 0.44 + n2 * 0.28 + n3 * 0.18 + n4 * 0.10;
}

/**
 * Non-periodic organic noise for standalone intro/photo wisps.
 */
export function organicNoise(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = smoothstep(x - i);
  const a = hash1(i + seed * 43.1);
  const b = hash1(i + 1 + seed * 43.1);
  return a + (b - a) * f;
}

export function computeRoundedRectMetrics(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): RoundedRectMetrics {
  const r = Math.max(0, Math.min(radius, w * 0.5, h * 0.5));
  const topLen = Math.max(0, w - r * 2);
  const rightLen = Math.max(0, h - r * 2);
  const bottomLen = topLen;
  const leftLen = rightLen;
  const arcLen = Math.PI * 0.5 * r;
  const totalLen = Math.max(1, topLen + rightLen + bottomLen + leftLen + arcLen * 4);
  return { x, y, w, h, r, topLen, rightLen, bottomLen, leftLen, arcLen, totalLen };
}

/**
 * Samples position, smooth outward unit normal, and clockwise tangent along a rounded rectangle.
 */
export function sampleRoundedRectPerimeter(
  m: RoundedRectMetrics,
  u: number
): PerimeterSample {
  let d = ((((u % 1) + 1) % 1) * m.totalLen);
  const { x, y, w, h, r, topLen, rightLen, bottomLen, leftLen, arcLen } = m;

  // Top edge (left -> right)
  if (d <= topLen) {
    return { x: x + r + d, y, nx: 0, ny: -1, tx: 1, ty: 0, isCorner: false };
  }
  d -= topLen;

  // Top-right corner
  if (d <= arcLen && r > 0) {
    const a = -Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    return {
      x: x + w - r + nx * r,
      y: y + r + ny * r,
      nx,
      ny,
      tx: -ny,
      ty: nx,
      isCorner: true,
    };
  }
  d -= arcLen;

  // Right edge (top -> bottom)
  if (d <= rightLen) {
    return { x: x + w, y: y + r + d, nx: 1, ny: 0, tx: 0, ty: 1, isCorner: false };
  }
  d -= rightLen;

  // Bottom-right corner
  if (d <= arcLen && r > 0) {
    const a = (d / arcLen) * (Math.PI * 0.5);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    return {
      x: x + w - r + nx * r,
      y: y + h - r + ny * r,
      nx,
      ny,
      tx: -ny,
      ty: nx,
      isCorner: true,
    };
  }
  d -= arcLen;

  // Bottom edge (right -> left)
  if (d <= bottomLen) {
    return { x: x + w - r - d, y: y + h, nx: 0, ny: 1, tx: -1, ty: 0, isCorner: false };
  }
  d -= bottomLen;

  // Bottom-left corner
  if (d <= arcLen && r > 0) {
    const a = Math.PI * 0.5 + (d / arcLen) * (Math.PI * 0.5);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    return {
      x: x + r + nx * r,
      y: y + h - r + ny * r,
      nx,
      ny,
      tx: -ny,
      ty: nx,
      isCorner: true,
    };
  }
  d -= arcLen;

  // Left edge (bottom -> top)
  if (d <= leftLen) {
    return { x, y: y + h - r - d, nx: -1, ny: 0, tx: 0, ty: -1, isCorner: false };
  }
  d -= leftLen;

  // Top-left corner
  const a = Math.PI + (arcLen > 0 ? Math.min(1, d / arcLen) : 1) * (Math.PI * 0.5);
  const nx = Math.cos(a);
  const ny = Math.sin(a);
  return {
    x: x + r + nx * r,
    y: y + r + ny * r,
    nx,
    ny,
    tx: -ny,
    ty: nx,
    isCorner: true,
  };
}

function traceRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function drawCurvedBand(
  ctx: CanvasRenderingContext2D,
  ptsX: Float32Array,
  ptsY: Float32Array,
  count: number
): void {
  if (count < 3) return;
  ctx.beginPath();
  const lastX = ptsX[count - 1];
  const lastY = ptsY[count - 1];
  const startX = (lastX + ptsX[0]) * 0.5;
  const startY = (lastY + ptsY[0]) * 0.5;
  ctx.moveTo(startX, startY);
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    const midX = (ptsX[i] + ptsX[next]) * 0.5;
    const midY = (ptsY[i] + ptsY[next]) * 0.5;
    ctx.quadraticCurveTo(ptsX[i], ptsY[i], midX, midY);
  }
  ctx.closePath();
}

function drawOrganicWispShape(
  ctx: CanvasRenderingContext2D,
  wisp: DetachedWisp,
  alpha: number,
  isPremium: boolean
): void {
  const t = wisp.age / wisp.life;
  const scale = (1 - t * 0.72) * (0.7 + Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5) * 0.45);
  const len = wisp.size * scale * 2.35;
  const halfW = wisp.size * scale * 0.58;
  if (len < 1.2) return;

  const curl = Math.sin(wisp.phase + wisp.age * wisp.spin) * wisp.bend * len * 0.45;
  const angle = Math.atan2(wisp.vy, wisp.vx) + Math.PI * 0.5;

  ctx.save();
  ctx.translate(wisp.x, wisp.y);
  ctx.rotate(angle);

  // Outer charcoal flame body
  ctx.beginPath();
  ctx.moveTo(0, len * 0.42);
  ctx.bezierCurveTo(halfW * 1.15, len * 0.08, halfW * 0.9 + curl * 0.35, -len * 0.38, curl, -len * 0.95);
  ctx.bezierCurveTo(-halfW * 0.45 + curl * 0.55, -len * 0.42, -halfW * 1.1, len * 0.05, 0, len * 0.42);
  ctx.closePath();
  ctx.globalAlpha = alpha * 0.88;
  ctx.fillStyle = '#070406';
  ctx.fill();

  // Subtle dark-crimson fissure inside larger detached wisps
  if (wisp.hasEmber && alpha > 0.24) {
    ctx.beginPath();
    ctx.moveTo(0, len * 0.22);
    ctx.quadraticCurveTo(halfW * 0.25 + curl * 0.25, -len * 0.22, curl * 0.7, -len * 0.56);
    ctx.strokeStyle = isPremium ? '#DC2626' : '#991B1B';
    ctx.lineWidth = Math.max(0.8, halfW * 0.32);
    ctx.lineCap = 'round';
    ctx.globalAlpha = alpha * (isPremium ? 0.78 : 0.48);
    ctx.stroke();
  }
  ctx.restore();
}

export interface RenderPerimeterFireOptions {
  ctx: CanvasRenderingContext2D;
  state: OrganicFlameState;
  cardW: number;
  cardH: number;
  bleed: number;
  rx: number;
  tier: OrganicFireTier;
  compact: boolean;
  dt: number;
  burstToken: number;
}

// Reusable typed buffers to eliminate per-frame heap allocations across all cards
let bufCapacity = 0;
let smokeX = new Float32Array(0);
let smokeY = new Float32Array(0);
let bodyX = new Float32Array(0);
let bodyY = new Float32Array(0);
let coreX = new Float32Array(0);
let coreY = new Float32Array(0);
let baseX = new Float32Array(0);
let baseY = new Float32Array(0);

function ensureBuffers(n: number): void {
  if (n <= bufCapacity) return;
  bufCapacity = Math.max(n, 160);
  smokeX = new Float32Array(bufCapacity);
  smokeY = new Float32Array(bufCapacity);
  bodyX = new Float32Array(bufCapacity);
  bodyY = new Float32Array(bufCapacity);
  coreX = new Float32Array(bufCapacity);
  coreY = new Float32Array(bufCapacity);
  baseX = new Float32Array(bufCapacity);
  baseY = new Float32Array(bufCapacity);
}

/**
 * Draws an individual tapered, asymmetric 2D organic flame tongue rising from (px, py)
 * along outward normal (nx, ny) with upward thermal buoyancy curl.
 */
function drawPerimeterFlameTongue(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  nx: number,
  ny: number,
  tx: number,
  ty: number,
  baseHalfW: number,
  height: number,
  curl: number,
  fill: string,
  alpha: number,
  coreColor: string | null,
  coreAlpha: number
): void {
  const b1x = px - tx * baseHalfW;
  const b1y = py - ty * baseHalfW;
  const b2x = px + tx * baseHalfW;
  const b2y = py + ty * baseHalfW;

  // Gentle upward gravity bias so side & bottom flames lick skyward organically
  const liftX = -nx * height * 0.06;
  const liftY = -Math.abs(nx) * height * 0.42 - (ny > 0.25 ? height * 0.16 : 0);

  const tipX = px + nx * height + tx * curl + liftX;
  const tipY = py + ny * height + ty * curl + liftY;

  const mid1x = px + nx * (height * 0.46) - tx * (baseHalfW * 0.85 - curl * 0.22) + liftX * 0.4;
  const mid1y = py + ny * (height * 0.46) - ty * (baseHalfW * 0.85 - curl * 0.22) + liftY * 0.4;
  const mid2x = px + nx * (height * 0.56) + tx * (baseHalfW * 0.72 + curl * 0.48) + liftX * 0.65;
  const mid2y = py + ny * (height * 0.56) + ty * (baseHalfW * 0.72 + curl * 0.48) + liftY * 0.65;

  const sh1x = px + nx * (height * 0.26) + tx * (baseHalfW * 1.18 + curl * 0.15) + liftX * 0.25;
  const sh1y = py + ny * (height * 0.26) + ty * (baseHalfW * 1.18 + curl * 0.15) + liftY * 0.25;

  ctx.beginPath();
  ctx.moveTo(b1x, b1y);
  ctx.bezierCurveTo(
    b1x + nx * height * 0.22,
    b1y + ny * height * 0.22,
    mid1x,
    mid1y,
    tipX,
    tipY
  );
  ctx.bezierCurveTo(
    mid2x,
    mid2y,
    sh1x,
    sh1y,
    b2x,
    b2y
  );
  ctx.closePath();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.fill();

  if (coreColor && height > 9) {
    const ch = height * 0.54;
    const cw = baseHalfW * 0.42;
    const cliftY = -Math.abs(nx) * ch * 0.36 - (ny > 0.25 ? ch * 0.14 : 0);
    const cTipX = px + nx * ch + tx * (curl * 0.48);
    const cTipY = py + ny * ch + ty * (curl * 0.48) + cliftY;

    ctx.beginPath();
    ctx.moveTo(px - tx * cw, py - ty * cw);
    ctx.quadraticCurveTo(
      px + nx * ch * 0.55 - tx * cw * 0.55,
      py + ny * ch * 0.55 - ty * cw * 0.55 + cliftY * 0.5,
      cTipX,
      cTipY
    );
    ctx.quadraticCurveTo(
      px + nx * ch * 0.48 + tx * cw * 0.65,
      py + ny * ch * 0.48 + ty * cw * 0.65 + cliftY * 0.5,
      px + tx * cw,
      py + ty * cw
    );
    ctx.closePath();
    ctx.globalAlpha = coreAlpha;
    ctx.fillStyle = coreColor;
    ctx.fill();
  }
}

/**
 * Renders rich, continuous, organic Amaterasu-inspired 2D black fire around a rounded rectangle.
 * Supports 3 distinct tiers:
 * - `subtle`  (Normal Player): quiet, refined obsidian-charcoal micro-flames, zero crimson surge.
 * - `normal`  (Founder): clear, strong obsidian black fire with restrained dark-crimson veins.
 * - `premium` (DEMON CASTLE FOUNDER): elaborate multi-layered billowing 2D flames, splitting
 *             curved tongues, corner plumes, crimson heat cores, and curling detached wisps.
 * Text, photo, and inner card content remain completely untouched via hollow interior cutout.
 */
export function renderPerimeterBlackFire({
  ctx,
  state,
  cardW,
  cardH,
  bleed,
  rx,
  tier,
  compact,
  dt,
  burstToken,
}: RenderPerimeterFireOptions): void {
  const isPremium = tier === 'premium';
  const isSubtle = tier === 'subtle';
  const clampedDt = Math.min(0.05, Math.max(0.001, dt));
  state.time += clampedDt * (isPremium ? 1.24 : isSubtle ? 0.68 : 0.96);

  if (burstToken > state.lastBurstToken) {
    state.lastBurstToken = burstToken;
    state.surge = isSubtle ? 0.35 : 1;
  } else if (state.surge > 0) {
    state.surge = Math.max(0, state.surge - clampedDt * 1.5);
  }

  const totalW = cardW + bleed * 2;
  const totalH = cardH + bleed * 2;
  ctx.clearRect(0, 0, totalW, totalH);

  const metrics = computeRoundedRectMetrics(bleed, bleed, cardW, cardH, rx);
  const sampleStep = isSubtle ? 7.2 : compact ? 5.0 : isPremium ? 4.4 : 5.2;
  const count = Math.max(56, Math.min(280, Math.round(metrics.totalLen / sampleStep)));
  ensureBuffers(count);

  const baseFreq = Math.max(12, Math.min(34, Math.round(metrics.totalLen / (compact ? 22 : 32))));
  const maxHeight = isSubtle
    ? compact ? 4.4 : 7.2
    : compact
      ? isPremium ? 12.2 : 8.4
      : isPremium ? 28.5 : 16.5;
  const surgeBoost = 1 + state.surge * (isPremium ? 0.54 : isSubtle ? 0.16 : 0.34);

  const t = state.time;
  const seed = state.seedOffset;

  // Compute organic layered flame root silhouettes along the perimeter
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const p = sampleRoundedRectPerimeter(metrics, u);

    const carrier = periodicFlameNoise(u, t, seed, baseFreq);
    const secondary = periodicFlameNoise(u + 0.31, t * 1.37, seed + 11.4, Math.round(baseFreq * 1.45));
    const micro = periodicFlameNoise(u - 0.17, t * 1.97, seed + 29.8, Math.round(baseFreq * 2.25));

    const tongueShape = Math.pow(
      Math.max(0, carrier * 0.62 + secondary * 0.38),
      isPremium ? 1.45 : isSubtle ? 1.95 : 1.70
    );
    const secondaryPeak = Math.pow(Math.max(0, secondary * 0.68 + micro * 0.32), 2.05);

    const cornerBoost = p.isCorner
      ? isPremium ? 1.36 : isSubtle ? 1.08 : 1.20
      : 1.0;
    const edgeHeatBias = p.ny < -0.5 ? 1.18 : p.ny > 0.5 ? 0.90 : 1.0;

    const hBody = (
      maxHeight * (isSubtle ? 0.14 : 0.18) +
      tongueShape * maxHeight * (isSubtle ? 0.68 : 0.86) +
      secondaryPeak * maxHeight * (isSubtle ? 0.24 : 0.36)
    ) * cornerBoost * edgeHeatBias * surgeBoost;
    const hSmoke = hBody * (isPremium ? 1.28 : isSubtle ? 1.18 : 1.16) + (isSubtle ? 1.0 : 2.4);
    const hCore = hBody * (isPremium ? 0.56 : 0.42);

    const sway = (micro - 0.48) * (compact ? 4.4 : isSubtle ? 3.8 : 10.5) + (secondary - 0.5) * (isSubtle ? 2.0 : 5.2);
    const liftY = -Math.abs(p.nx) * hBody * 0.40 - (p.ny > 0.3 ? hBody * 0.14 : 0);
    const advectT = sway + (isPremium ? 3.0 : isSubtle ? 0.8 : 1.8);

    baseX[i] = p.x - p.nx * 0.5;
    baseY[i] = p.y - p.ny * 0.5;

    smokeX[i] = p.x + p.nx * hSmoke + p.tx * (advectT * 1.18);
    smokeY[i] = p.y + p.ny * hSmoke + p.ty * (advectT * 1.18) + liftY * 1.24;

    bodyX[i] = p.x + p.nx * hBody + p.tx * advectT;
    bodyY[i] = p.y + p.ny * hBody + p.ty * advectT + liftY;

    coreX[i] = p.x + p.nx * hCore + p.tx * (advectT * 0.52);
    coreY[i] = p.y + p.ny * hCore + p.ty * (advectT * 0.52) + liftY * 0.55;

    // Occasionally detach secondary tapered soot curls from tall flame peaks
    const maxWisps = isSubtle ? 3 : compact ? 6 : isPremium ? 22 : 10;
    if (
      state.wisps.length < maxWisps &&
      tongueShape > (isPremium ? 0.46 : isSubtle ? 0.68 : 0.58) &&
      Math.random() < clampedDt * (isPremium ? 2.4 : isSubtle ? 0.45 : 1.05) * surgeBoost
    ) {
      state.wisps.push({
        x: bodyX[i],
        y: bodyY[i],
        vx: p.nx * (9 + Math.random() * 14) + p.tx * (7 + Math.random() * 14),
        vy: p.ny * (5 + Math.random() * 10) - (16 + Math.random() * 24),
        age: 0,
        life: 0.52 + Math.random() * (isPremium ? 0.72 : isSubtle ? 0.34 : 0.44),
        size: isSubtle
          ? 1.4 + Math.random() * 1.1
          : compact
            ? 1.9 + Math.random() * 1.8
            : isPremium
              ? 3.2 + Math.random() * 3.6
              : 2.3 + Math.random() * 2.2,
        bend: (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.75),
        spin: 4.5 + Math.random() * 5.2,
        phase: Math.random() * Math.PI * 2,
        hasEmber: !isSubtle && Math.random() < (isPremium ? 0.62 : 0.30),
      });
    }
  }

  // Layer 1: Soft volumetric dark charcoal smoke envelope
  drawCurvedBand(ctx, smokeX, smokeY, count);
  ctx.fillStyle = isPremium
    ? 'rgba(20, 7, 11, 0.44)'
    : isSubtle
      ? 'rgba(20, 16, 18, 0.16)'
      : 'rgba(18, 9, 12, 0.30)';
  ctx.fill();

  // Layer 2: Continuous void-black flame root body
  drawCurvedBand(ctx, bodyX, bodyY, count);
  const bodyGrad = ctx.createLinearGradient(0, bleed + cardH, totalW, bleed);
  if (isPremium) {
    bodyGrad.addColorStop(0, '#040203');
    bodyGrad.addColorStop(0.32, '#16050A');
    bodyGrad.addColorStop(0.68, '#080305');
    bodyGrad.addColorStop(1, '#290810');
  } else if (isSubtle) {
    bodyGrad.addColorStop(0, 'rgba(12, 10, 12, 0.52)');
    bodyGrad.addColorStop(0.5, 'rgba(20, 16, 20, 0.42)');
    bodyGrad.addColorStop(1, 'rgba(10, 8, 10, 0.50)');
  } else {
    bodyGrad.addColorStop(0, '#050304');
    bodyGrad.addColorStop(0.5, '#13070A');
    bodyGrad.addColorStop(1, '#070405');
  }
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Layer 2B: Individual irregular curved 2D flame tongues licking outward for true painted-fire silhouettes
  const tongueCount = isSubtle
    ? (compact ? 6 : 10)
    : compact
      ? (isPremium ? 14 : 9)
      : (isPremium ? 26 : 16);
  ctx.save();
  for (let j = 0; j < tongueCount; j++) {
    const jitterU = (hash1(seed * 13.7 + j * 17.9) - 0.5) * (0.45 / tongueCount);
    const driftU = isPremium ? t * 0.018 : isSubtle ? t * 0.008 : t * 0.013;
    const u = (((j / tongueCount) + jitterU + driftU) % 1 + 1) % 1;
    const p = sampleRoundedRectPerimeter(metrics, u);
    const lifeWave = periodicFlameNoise(u, t * 1.45, seed + j * 3.1, 8);
    const flick = Math.pow(Math.max(0, lifeWave), 1.35);
    if (flick < (isSubtle ? 0.42 : 0.24)) continue;

    const cornerMul = p.isCorner ? (isPremium ? 1.32 : isSubtle ? 1.08 : 1.18) : 1.0;
    const tH = (maxHeight * (isSubtle ? 0.55 : 0.62) + flick * maxHeight * (isPremium ? 0.85 : 0.68))
      * cornerMul * surgeBoost;
    const tW = (isSubtle ? 4.2 : compact ? 5.2 : isPremium ? 9.5 : 6.8) * (0.75 + hash1(seed + j * 9.3) * 0.55);
    const curl = Math.sin(t * 2.8 + j * 2.1 + seed) * (isSubtle ? 2.4 : compact ? 4.0 : isPremium ? 9.5 : 5.8);

    drawPerimeterFlameTongue(
      ctx,
      p.x,
      p.y,
      p.nx,
      p.ny,
      p.tx,
      p.ty,
      tW,
      tH,
      curl,
      isSubtle ? '#120E10' : '#060305',
      isSubtle ? 0.44 * flick : isPremium ? 0.90 : 0.78,
      isSubtle ? null : isPremium ? '#B91C1C' : '#7F1D1D',
      isPremium ? 0.58 : 0.34
    );

    // Secondary splitting twin flame tip on strong premium DEMON CASTLE FOUNDER surges
    if (isPremium && !compact && flick > 0.52) {
      drawPerimeterFlameTongue(
        ctx,
        p.x + p.tx * (tW * 0.55),
        p.y + p.ty * (tW * 0.55),
        p.nx,
        p.ny,
        p.tx,
        p.ty,
        tW * 0.52,
        tH * 0.76,
        -curl * 0.75 + 3.2,
        '#0C0407',
        0.74,
        '#DC2626',
        0.42
      );
    }
  }
  ctx.restore();

  // Layer 3: Sharp internal crimson-charcoal heat fissures riding strictly inside Founder flame peaks
  if (!isSubtle) {
    drawCurvedBand(ctx, coreX, coreY, count);
    const coreGrad = ctx.createLinearGradient(0, bleed + cardH, totalW, bleed);
    if (isPremium) {
      coreGrad.addColorStop(0, `rgba(127, 29, 29, ${0.72 + state.surge * 0.24})`);
      coreGrad.addColorStop(0.35, `rgba(220, 38, 38, ${0.52 + state.surge * 0.32})`);
      coreGrad.addColorStop(0.65, 'rgba(20, 6, 10, 0.85)');
      coreGrad.addColorStop(1, `rgba(239, 68, 68, ${0.62 + state.surge * 0.28})`);
    } else {
      coreGrad.addColorStop(0, 'rgba(127, 29, 29, 0.44)');
      coreGrad.addColorStop(0.5, 'rgba(153, 27, 27, 0.34)');
      coreGrad.addColorStop(1, 'rgba(20, 8, 12, 0.55)');
    }
    ctx.fillStyle = coreGrad;
    ctx.fill();
  }

  // Crisp glowing ember seam strictly along the inner flame roots on premium DEMON CASTLE FOUNDER
  if (isPremium && !compact) {
    ctx.save();
    traceRoundedRectPath(ctx, bleed + 0.5, bleed + 0.5, cardW - 1, cardH - 1, rx);
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.58 + state.surge * 0.35})`;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  // Layer 4: Update & draw detaching irregular secondary flame wisps
  let writeIdx = 0;
  for (let i = 0; i < state.wisps.length; i++) {
    const wisp = state.wisps[i];
    wisp.age += clampedDt;
    if (wisp.age >= wisp.life) continue;
    wisp.x += (wisp.vx + Math.sin(wisp.phase + wisp.age * 7) * 10) * clampedDt;
    wisp.y += wisp.vy * clampedDt;
    wisp.vy -= 14 * clampedDt;
    wisp.vx *= 1 - Math.min(0.9, clampedDt * 1.4);
    const fade = Math.pow(1 - wisp.age / wisp.life, 1.35) * (isSubtle ? 0.52 : 1.0);
    drawOrganicWispShape(ctx, wisp, fade, isPremium);
    state.wisps[writeIdx++] = wisp;
  }
  state.wisps.length = writeIdx;

  // Hollow interior cutout: guarantees ZERO black fire covers card text, badges, or photos
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  traceRoundedRectPath(ctx, bleed + 1, bleed + 1, cardW - 2, cardH - 2, Math.max(2, rx - 1));
  ctx.fillStyle = '#000';
  ctx.fill();
  ctx.restore();

  // Razor-sharp structural bevel right along the perimeter seam
  ctx.save();
  traceRoundedRectPath(ctx, bleed + 0.75, bleed + 0.75, cardW - 1.5, cardH - 1.5, rx);
  ctx.strokeStyle = isPremium
    ? 'rgba(220, 38, 38, 0.72)'
    : isSubtle
      ? 'rgba(30, 26, 30, 0.34)'
      : 'rgba(127, 29, 29, 0.48)';
  ctx.lineWidth = compact ? 1.1 : 1.5;
  ctx.stroke();
  ctx.restore();
}

/**
 * Generates a single organic, irregular SVG flame-tongue silhouette path anchored at (baseX, baseY)
 * rising upward with natural asymmetry, lean, and tip curl. Used in Intro, PhotoFrame, and Games.
 */
export function buildOrganicWispPath(
  baseX: number,
  baseY: number,
  width: number,
  height: number,
  time: number,
  seed: number,
  lean = 0
): string {
  const nA = organicNoise(time * 1.45, seed) - 0.5;
  const nB = organicNoise(time * 2.25 + 7.3, seed + 13) - 0.5;
  const nC = organicNoise(time * 0.92 + 19.1, seed + 31) - 0.5;

  const h = Math.max(4, height * (0.86 + nC * 0.28));
  const hw = width * 0.5 * (0.9 + nA * 0.22);
  const tipX = baseX + lean * h + nA * width * 0.78 + nB * width * 0.34;
  const tipY = baseY - h;

  const rMidX = baseX + hw * (0.95 + nB * 0.45) + lean * h * 0.3;
  const rMidY = baseY - h * (0.42 + nC * 0.14);
  const rUpperX = baseX + hw * 0.35 + (tipX - baseX) * 0.45 + nA * hw * 0.6;
  const rUpperY = baseY - h * 0.78;

  const lUpperX = baseX - hw * 0.28 + (tipX - baseX) * 0.52 - nB * hw * 0.55;
  const lUpperY = baseY - h * 0.74;
  const lMidX = baseX - hw * (1.02 - nA * 0.36) + lean * h * 0.22;
  const lMidY = baseY - h * (0.36 - nB * 0.12);

  return `M${baseX.toFixed(1)} ${baseY.toFixed(1)} C${(baseX + hw * 1.05).toFixed(1)} ${(baseY - h * 0.12).toFixed(1)} ${rMidX.toFixed(1)} ${rMidY.toFixed(1)} ${rUpperX.toFixed(1)} ${rUpperY.toFixed(1)} Q${((rUpperX + tipX) * 0.5 + nB * hw * 0.3).toFixed(1)} ${(tipY + h * 0.12).toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${((lUpperX + tipX) * 0.5 - nA * hw * 0.25).toFixed(1)} ${(tipY + h * 0.16).toFixed(1)} ${lUpperX.toFixed(1)} ${lUpperY.toFixed(1)} C${lMidX.toFixed(1)} ${lMidY.toFixed(1)} ${(baseX - hw * 1.08).toFixed(1)} ${(baseY - h * 0.14).toFixed(1)} ${baseX.toFixed(1)} ${baseY.toFixed(1)} Z`;
}

/**
 * Generates irregular organic black-fire flame licks hugging a circular symbol (e.g. Tic-Tac-Toe X/O)
 * instead of dashed geometric circles. Deterministic per cell seed so no two cells look identical.
 */
export function buildOrganicGlyphFlames(cx: number, cy: number, radius: number, seed: number): string[] {
  const paths: string[] = [];
  const tongueCount = 7;
  for (let i = 0; i < tongueCount; i++) {
    const jitterAngle = (hash1(seed * 17.3 + i * 9.7) - 0.5) * 0.42;
    const angle = (Math.PI * 2 * i) / tongueCount + jitterAngle;
    const rBase = radius * (0.94 + hash1(seed * 5.1 + i * 13.3) * 0.1);
    const len = 7 + hash1(seed * 11.7 + i * 23.9) * 9.5;
    const spread = 0.17 + hash1(seed * 3.9 + i * 19.1) * 0.11;
    const curlDir = hash1(seed * 7.3 + i * 31.1) < 0.5 ? -1 : 1;

    const aL = angle - spread;
    const aR = angle + spread;
    const bx1 = cx + Math.cos(aL) * rBase;
    const by1 = cy + Math.sin(aL) * rBase;
    const bx2 = cx + Math.cos(aR) * rBase;
    const by2 = cy + Math.sin(aR) * rBase;

    const midA = angle + curlDir * 0.14;
    const tipX = cx + Math.cos(midA) * (rBase + len);
    const tipY = cy + Math.sin(midA) * (rBase + len) - len * 0.22; // gentle upward buoyancy

    const ctrl1X = cx + Math.cos(angle - spread * 0.5) * (rBase + len * 0.52);
    const ctrl1Y = cy + Math.sin(angle - spread * 0.5) * (rBase + len * 0.52);
    const ctrl2X = cx + Math.cos(angle + spread * 0.55 + curlDir * 0.08) * (rBase + len * 0.46);
    const ctrl2Y = cy + Math.sin(angle + spread * 0.55 + curlDir * 0.08) * (rBase + len * 0.46);

    paths.push(
      `M${bx1.toFixed(1)} ${by1.toFixed(1)} Q${ctrl1X.toFixed(1)} ${ctrl1Y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q${ctrl2X.toFixed(1)} ${ctrl2Y.toFixed(1)} ${bx2.toFixed(1)} ${by2.toFixed(1)} Z`
    );
  }
  return paths;
}

// ==================== Single Shared rAF Scheduler (Zero Duplicate Loops) ====================
type BlackFireTask = (nowMs: number, dtSec: number) => void;

const activeTasks = new Set<BlackFireTask>();
let sharedRafId: number | null = null;
let lastFrameMs = 0;
let frameCount = 0;
let frameTimeSumMs = 0;
let maxFrameTimeMs = 0;

function tickSharedLoop(nowMs: number): void {
  sharedRafId = null;
  if (activeTasks.size === 0) return;
  if (typeof document !== 'undefined' && document.hidden) return;

  const dtSec = lastFrameMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000)) : 1 / 60;
  lastFrameMs = nowMs;

  const workStart = typeof performance !== 'undefined' ? performance.now() : nowMs;
  for (const task of activeTasks) {
    task(nowMs, dtSec);
  }
  const workMs = (typeof performance !== 'undefined' ? performance.now() : nowMs) - workStart;
  frameCount += 1;
  frameTimeSumMs += workMs;
  if (workMs > maxFrameTimeMs) maxFrameTimeMs = workMs;

  if (activeTasks.size > 0 && typeof window !== 'undefined') {
    sharedRafId = window.requestAnimationFrame(tickSharedLoop);
  }
}

function ensureSharedLoopRunning(): void {
  if (sharedRafId !== null || activeTasks.size === 0 || typeof window === 'undefined') return;
  if (typeof document !== 'undefined' && document.hidden) return;
  lastFrameMs = 0;
  sharedRafId = window.requestAnimationFrame(tickSharedLoop);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (sharedRafId !== null) {
        window.cancelAnimationFrame(sharedRafId);
        sharedRafId = null;
      }
      lastFrameMs = 0;
    } else {
      ensureSharedLoopRunning();
    }
  });
}

export function registerBlackFireTask(task: BlackFireTask): () => void {
  activeTasks.add(task);
  ensureSharedLoopRunning();
  return () => {
    activeTasks.delete(task);
    if (activeTasks.size === 0 && sharedRafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(sharedRafId);
      sharedRafId = null;
      lastFrameMs = 0;
    }
  };
}

export function getBlackFireLoopStats(): {
  activeTaskCount: number;
  frameCount: number;
  avgWorkMs: number;
  maxWorkMs: number;
  loopActive: boolean;
} {
  return {
    activeTaskCount: activeTasks.size,
    frameCount,
    avgWorkMs: frameCount > 0 ? frameTimeSumMs / frameCount : 0,
    maxWorkMs: maxFrameTimeMs,
    loopActive: sharedRafId !== null,
  };
}
