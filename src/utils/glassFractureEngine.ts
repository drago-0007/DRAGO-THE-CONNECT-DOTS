/**
 * Procedural Optical Transparent-Glass Fracture Engine
 *
 * Generates small, physically grounded transparent float-glass micro-fractures:
 *   - Localized fingertip-sized radius (~25–38% of full-window shatter size),
 *     strictly proportional to the touched external UI glass surface (12–58 px).
 *   - Closed mini shard polygons with simulated 3D tilt vectors, subtle optical
 *     refraction shifts, and directional Fresnel sheen angles.
 *   - Delicate tapered cleavage cracks with thin-sheet glass thickness parallax.
 *   - Tiny irregular Hertzian micro-spall impact cone + crushed-silica glints.
 *   - 10 distinct small procedural variations with strict anti-repetition.
 *
 * Transparency guarantee: Every facet remains strictly translucent (alpha <= 0.14)
 * with pure light/soda-lime glass tinting — zero black fills, gray patches, or opaque textures.
 */

export type GlassImpactZone = 'center' | 'edge' | 'corner';
export type GlassEdgeName = 'left' | 'right' | 'top' | 'bottom';

export type GlassFractureStyle =
  | 'radial-impact'
  | 'spiderweb'
  | 'branching-crystal'
  | 'long-diagonal'
  | 'asymmetric-edge'
  | 'corner-impact'
  | 'multi-origin'
  | 'fine-hairline'
  | 'layered-crystal'
  | 'irregular-polygon';

export const ALL_GLASS_FRACTURE_STYLES: readonly GlassFractureStyle[] = [
  'radial-impact',
  'spiderweb',
  'branching-crystal',
  'long-diagonal',
  'asymmetric-edge',
  'corner-impact',
  'multi-origin',
  'fine-hairline',
  'layered-crystal',
  'irregular-polygon',
];

export interface GlassFractureRequest {
  /** Touch position relative to surface left/top (px) */
  localX: number;
  localY: number;
  /** Surface width/height (px) */
  width: number;
  height: number;
  /** Optional unit impulse direction vector from touch/pointer motion */
  dirX?: number;
  dirY?: number;
  /** Unique integer seed preventing repeated fracture geometry */
  seed: number;
  /** Previous fracture style to guarantee visual variety on consecutive taps */
  avoidStyle?: GlassFractureStyle | null;
  /** Explicit style override (useful for testing all 10 archetypes) */
  forceStyle?: GlassFractureStyle;
}

export interface GlassFracturePoint {
  x: number;
  y: number;
}

export interface GlassFractureSegment {
  points: GlassFracturePoint[];
  kind: 'primary' | 'fork' | 'tertiary' | 'arc' | 'inner-layer' | 'bridge';
  width: number;
  /** Taper multiplier at segment start (near impact/junction) */
  taperStart: number;
  /** Taper multiplier at segment far tip */
  taperEnd: number;
  startAt: number;
  endAt: number;
  /** Virtual overhead studio light alignment (0.2..1.0) */
  lightFactor: number;
  /** Subtle prismatic dispersion balance (-1 cool silica aqua .. +1 warm crystal) */
  prismTint: number;
  /** Parallax rear-wall direction offset representing crack tilt angle through pane thickness */
  cleavageNx: number;
  cleavageNy: number;
}

export interface GlassFractureFacet {
  points: GlassFracturePoint[];
  /** Strictly translucent base alpha (<= 0.14) so underlying colors stay crystal clear */
  alpha: number;
  tint: 'white' | 'ice' | 'warm';
  startAt: number;
  /** Simulated 3D shard tilt vector (subtle ±0.08 rad) */
  tiltX: number;
  tiltY: number;
  /** Localized pixel refraction displacement derived from tilt * pane thickness */
  refractDx: number;
  refractDy: number;
  /** Micro optical magnification/compression across tilted glass plate */
  refractScale: number;
  /** Directional Fresnel linear reflection ribbon angle (radians) */
  sheenAngle: number;
  /** Sharpness of the reflection highlight band (0.08..0.44) */
  sheenSharpness: number;
  /** Specular reflectivity jump across adjacent broken plates (0.08..1.0) */
  reflectivity: number;
  /** Centroid cached for fast refraction blitting & sheen gradients */
  cx: number;
  cy: number;
}

export interface GlassFractureCaustic {
  x: number;
  y: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  alpha: number;
}

export interface GlassImpactCone {
  innerPoints: GlassFracturePoint[];
  outerPoints: GlassFracturePoint[];
  specks: Array<{ x: number; y: number; r: number; alpha: number }>;
}

export interface GlassFracturePlan {
  seed: number;
  style: GlassFractureStyle;
  signature: string;
  zone: GlassImpactZone;
  nearestEdge: GlassEdgeName;
  originX: number;
  originY: number;
  /** Secondary impact points (populated for multi-origin style) */
  extraOrigins: GlassFracturePoint[];
  surfaceWidth: number;
  surfaceHeight: number;
  maxRadius: number;
  /** Simulated float-glass pane thickness in CSS px (controls double-wall parallax & refraction) */
  thicknessPx: number;
  /** Fracture visual intensity multiplier (0.85..1.25) */
  intensity: number;
  biasAngle: number | null;
  impactCone: GlassImpactCone;
  segments: GlassFractureSegment[];
  facets: GlassFractureFacet[];
  caustics: GlassFractureCaustic[];
}

/** Fast deterministic Mulberry32 PRNG */
function createRng(seed: number): () => number {
  let state = (seed | 0) ^ 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Primary overhead-left studio light direction (like skylight / screen reflection)
const LIGHT_X = -0.64;
const LIGHT_Y = -0.77;

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a <= -Math.PI) a += Math.PI * 2;
  while (a > Math.PI) a -= Math.PI * 2;
  return a;
}

function clampToBox(x: number, y: number, width: number, height: number): GlassFracturePoint {
  return {
    x: Math.max(0, Math.min(width, x)),
    y: Math.max(0, Math.min(height, y)),
  };
}

function rayDistanceToBox(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  width: number,
  height: number
): number {
  let tMin = Infinity;
  if (dx > 1e-5) tMin = Math.min(tMin, (width - ox) / dx);
  else if (dx < -1e-5) tMin = Math.min(tMin, (0 - ox) / dx);
  if (dy > 1e-5) tMin = Math.min(tMin, (height - oy) / dy);
  else if (dy < -1e-5) tMin = Math.min(tMin, (0 - oy) / dy);
  return Number.isFinite(tMin) ? Math.max(0, tMin) : 0;
}

function computeLightFactor(x0: number, y0: number, x1: number, y1: number): number {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const len = Math.hypot(vx, vy) || 1;
  const nx = -vy / len;
  const ny = vx / len;
  const alignment = Math.abs(nx * LIGHT_X + ny * LIGHT_Y);
  return Number((0.2 + alignment * 0.8).toFixed(3));
}

function computeNormal(x0: number, y0: number, x1: number, y1: number): { nx: number; ny: number } {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const len = Math.hypot(vx, vy) || 1;
  return { nx: -vy / len, ny: vx / len };
}

function polygonCentroid(points: GlassFracturePoint[]): { cx: number; cy: number } {
  if (points.length === 0) return { cx: 0, cy: 0 };
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < points.length; i++) {
    sx += points[i].x;
    sy += points[i].y;
  }
  return { cx: sx / points.length, cy: sy / points.length };
}

function buildFacet(
  points: GlassFracturePoint[],
  originX: number,
  originY: number,
  thicknessPx: number,
  startAt: number,
  rng: () => number,
  alphaMax = 0.135,
  forceReflective = false
): GlassFractureFacet {
  const { cx, cy } = polygonCentroid(points);
  // Real broken shards tilt slightly outward/inward around the strike normal
  const awayX = cx - originX;
  const awayY = cy - originY;
  const dist = Math.hypot(awayX, awayY) || 1;
  const baseDirX = awayX / dist;
  const baseDirY = awayY / dist;
  const tiltSign = rng() > 0.32 ? 1 : -1;
  const tiltMag = 0.025 + rng() * 0.055;
  const tiltX = Number(((baseDirX * tiltMag + (rng() - 0.5) * 0.03) * tiltSign).toFixed(4));
  const tiltY = Number(((baseDirY * tiltMag + (rng() - 0.5) * 0.03) * tiltSign).toFixed(4));

  // Very subtle optical refraction shift proportional to thin sheet thickness
  const refractAmp = thicknessPx * (0.65 + rng() * 0.45);
  const refractDx = Number((tiltX * refractAmp * 11).toFixed(2));
  const refractDy = Number((tiltY * refractAmp * 11).toFixed(2));
  const refractScale = Number((1 + (rng() - 0.44) * 0.018).toFixed(4));

  // Fresnel jump: sharp light alignment contrast between adjacent tilted micro-plates
  const normalDotLight = Math.abs(baseDirX * LIGHT_X + baseDirY * LIGHT_Y);
  const reflectivity = forceReflective
    ? Number((0.62 + rng() * 0.34).toFixed(3))
    : Number(Math.min(1, Math.max(0.08, normalDotLight * 0.68 + (rng() > 0.54 ? 0.32 : 0.04) * rng())).toFixed(3));

  const sheenAngle = Number((Math.atan2(tiltY - LIGHT_Y * 0.4, tiltX - LIGHT_X * 0.4) + (rng() - 0.5) * 0.65).toFixed(3));
  const sheenSharpness = Number((0.12 + rng() * 0.26).toFixed(3));
  const pick = rng();

  return {
    points,
    alpha: Number((0.02 + rng() * Math.max(0.02, Math.min(0.14, alphaMax) - 0.02)).toFixed(3)),
    tint: pick < 0.50 ? 'white' : pick < 0.84 ? 'ice' : 'warm',
    startAt,
    tiltX,
    tiltY,
    refractDx,
    refractDy,
    refractScale,
    sheenAngle,
    sheenSharpness,
    reflectivity,
    cx,
    cy,
  };
}

/** Builds a tiny authentic irregular Hertzian micro-spall cone right at the touch origin */
function buildImpactCone(
  originX: number,
  originY: number,
  minDim: number,
  width: number,
  height: number,
  rng: () => number
): GlassImpactCone {
  const innerR = Math.max(1.4, Math.min(3.1, minDim * 0.02));
  const outerR = Math.max(3.2, Math.min(6.8, minDim * 0.045));
  const sides = 7 + Math.floor(rng() * 4);
  const offset = rng() * Math.PI * 2;
  const innerPoints: GlassFracturePoint[] = [];
  const outerPoints: GlassFracturePoint[] = [];

  for (let i = 0; i < sides; i++) {
    const a = offset + (i * Math.PI * 2) / sides + (rng() - 0.5) * 0.34;
    const ri = innerR * (0.72 + rng() * 0.56);
    const ro = outerR * (0.68 + rng() * 0.62);
    innerPoints.push(clampToBox(originX + Math.cos(a) * ri, originY + Math.sin(a) * ri, width, height));
    outerPoints.push(clampToBox(originX + Math.cos(a) * ro, originY + Math.sin(a) * ro, width, height));
  }

  const speckCount = 8 + Math.floor(rng() * 6);
  const specks: Array<{ x: number; y: number; r: number; alpha: number }> = [];
  for (let i = 0; i < speckCount; i++) {
    const a = rng() * Math.PI * 2;
    const dist = innerR * 0.25 + rng() * (outerR * 1.1);
    const pt = clampToBox(originX + Math.cos(a) * dist, originY + Math.sin(a) * dist, width, height);
    specks.push({
      x: pt.x,
      y: pt.y,
      r: Number((0.25 + rng() * 0.4).toFixed(2)),
      alpha: Number((0.48 + rng() * 0.42).toFixed(2)),
    });
  }

  return { innerPoints, outerPoints, specks };
}

export function classifyGlassImpact(
  localX: number,
  localY: number,
  width: number,
  height: number
): { zone: GlassImpactZone; nearestEdge: GlassEdgeName; biasAngle: number | null } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const nx = Math.max(0, Math.min(1, localX / safeW));
  const ny = Math.max(0, Math.min(1, localY / safeH));

  const dLeft = nx;
  const dRight = 1 - nx;
  const dTop = ny;
  const dBottom = 1 - ny;

  const edges: Array<{ edge: GlassEdgeName; dist: number; inwardAngle: number }> = [
    { edge: 'left', dist: dLeft, inwardAngle: 0 },
    { edge: 'right', dist: dRight, inwardAngle: Math.PI },
    { edge: 'top', dist: dTop, inwardAngle: Math.PI / 2 },
    { edge: 'bottom', dist: dBottom, inwardAngle: -Math.PI / 2 },
  ];
  edges.sort((a, b) => a.dist - b.dist);

  const nearX = Math.min(dLeft, dRight) <= 0.24;
  const nearY = Math.min(dTop, dBottom) <= 0.24;

  if (nearX && nearY) {
    const tx = dLeft < dRight ? 1 : -1;
    const ty = dTop < dBottom ? 1 : -1;
    return {
      zone: 'corner',
      nearestEdge: edges[0].edge,
      biasAngle: Math.atan2(ty, tx),
    };
  }

  if (edges[0].dist <= 0.20) {
    return {
      zone: 'edge',
      nearestEdge: edges[0].edge,
      biasAngle: edges[0].inwardAngle,
    };
  }

  return {
    zone: 'center',
    nearestEdge: edges[0].edge,
    biasAngle: null,
  };
}

function selectFractureStyle(
  zone: GlassImpactZone,
  rng: () => number,
  avoidStyle?: GlassFractureStyle | null,
  forceStyle?: GlassFractureStyle
): GlassFractureStyle {
  if (forceStyle) return forceStyle;

  let candidates: GlassFractureStyle[];
  if (zone === 'corner') {
    candidates = ['corner-impact', 'corner-impact', 'layered-crystal', 'irregular-polygon', 'branching-crystal'];
  } else if (zone === 'edge') {
    candidates = ['asymmetric-edge', 'asymmetric-edge', 'long-diagonal', 'branching-crystal', 'fine-hairline', 'layered-crystal'];
  } else {
    candidates = [
      'radial-impact',
      'spiderweb',
      'branching-crystal',
      'long-diagonal',
      'multi-origin',
      'fine-hairline',
      'layered-crystal',
      'irregular-polygon',
    ];
  }

  const filtered = avoidStyle ? candidates.filter((c) => c !== avoidStyle) : candidates;
  const pool = filtered.length > 0 ? filtered : candidates;
  return pool[Math.floor(rng() * pool.length)];
}

/** Grows a single irregular tapered fracture ray with secondary forks and fine tertiary splinters */
function growRay(
  segments: GlassFractureSegment[],
  originX: number,
  originY: number,
  baseAngle: number,
  targetLength: number,
  width: number,
  height: number,
  options: {
    steps: number;
    wobbleScale: number;
    baseWidth: number;
    forkProb: number;
    tertiaryProb: number;
    startOffset?: number;
    endSpan?: number;
    kind?: GlassFractureSegment['kind'];
  },
  rng: () => number
): GlassFracturePoint[] {
  const stepLen = targetLength / Math.max(1, options.steps);
  const points: GlassFracturePoint[] = [{ x: originX, y: originY }];
  const intermediates: GlassFracturePoint[] = [];
  let cx = originX;
  let cy = originY;
  let angle = baseAngle;

  for (let s = 1; s <= options.steps; s++) {
    angle += (rng() - 0.5) * options.wobbleScale * (0.72 + s * 0.18);
    const segLen = stepLen * (0.74 + rng() * 0.52);
    const rawX = cx + Math.cos(angle) * segLen;
    const rawY = cy + Math.sin(angle) * segLen;
    const hitEdge = rawX <= 0 || rawX >= width || rawY <= 0 || rawY >= height;
    const pt = clampToBox(rawX, rawY, width, height);
    points.push(pt);
    intermediates.push(pt);

    if (s >= 1 && s < options.steps && rng() < options.forkProb) {
      const sign = rng() > 0.5 ? 1 : -1;
      const fAngle = angle + sign * (0.34 + rng() * 0.52);
      const fBox = rayDistanceToBox(pt.x, pt.y, Math.cos(fAngle), Math.sin(fAngle), width, height);
      const fLen = Math.min(fBox * 0.88, (targetLength - s * stepLen * 0.4) * (0.28 + rng() * 0.32));
      if (fLen >= 3.8) {
        const mid = clampToBox(
          pt.x + Math.cos(fAngle) * fLen * 0.5,
          pt.y + Math.sin(fAngle) * fLen * 0.5,
          width,
          height
        );
        const fBend = fAngle + (rng() - 0.5) * 0.28;
        const end = clampToBox(
          mid.x + Math.cos(fBend) * fLen * 0.5,
          mid.y + Math.sin(fBend) * fLen * 0.5,
          width,
          height
        );
        const fNorm = computeNormal(pt.x, pt.y, end.x, end.y);
        segments.push({
          points: [pt, mid, end],
          kind: 'fork',
          width: Math.max(0.42, options.baseWidth * 0.65),
          taperStart: 1.0,
          taperEnd: 0.26,
          startAt: (options.startOffset ?? 0) + 0.065 + s * 0.024,
          endAt: Math.min(0.31, (options.startOffset ?? 0) + 0.2 + s * 0.024),
          lightFactor: computeLightFactor(pt.x, pt.y, end.x, end.y),
          prismTint: rng() * 2 - 1,
          cleavageNx: fNorm.nx,
          cleavageNy: fNorm.ny,
        });

        if (fLen > 7.5 && rng() < options.tertiaryProb) {
          const tAngle = fBend - sign * (0.38 + rng() * 0.52);
          const tLen = Math.min(11, fLen * (0.38 + rng() * 0.3));
          const tEnd = clampToBox(mid.x + Math.cos(tAngle) * tLen, mid.y + Math.sin(tAngle) * tLen, width, height);
          const tNorm = computeNormal(mid.x, mid.y, tEnd.x, tEnd.y);
          segments.push({
            points: [mid, tEnd],
            kind: 'tertiary',
            width: 0.32 + rng() * 0.14,
            taperStart: 0.9,
            taperEnd: 0.22,
            startAt: Math.min(0.22, (options.startOffset ?? 0) + 0.11 + rng() * 0.06),
            endAt: Math.min(0.333, (options.startOffset ?? 0) + 0.26 + rng() * 0.065),
            lightFactor: computeLightFactor(mid.x, mid.y, tEnd.x, tEnd.y),
            prismTint: rng() * 2 - 1,
            cleavageNx: tNorm.nx,
            cleavageNy: tNorm.ny,
          });
        }
      }
    }

    cx = pt.x;
    cy = pt.y;
    if (hitEdge) break;
  }

  const endPt = points[points.length - 1];
  const pNorm = computeNormal(originX, originY, endPt.x, endPt.y);
  const flipSide = rng() > 0.5 ? 1 : -1;
  segments.push({
    points,
    kind: options.kind ?? 'primary',
    width: options.baseWidth,
    taperStart: 1.32,
    taperEnd: 0.30,
    startAt: options.startOffset ?? rng() * 0.022,
    endAt: Math.min(0.28, (options.startOffset ?? 0) + (options.endSpan ?? 0.16 + rng() * 0.07)),
    lightFactor: computeLightFactor(originX, originY, endPt.x, endPt.y),
    prismTint: rng() * 2 - 1,
    cleavageNx: pNorm.nx * flipSide,
    cleavageNy: pNorm.ny * flipSide,
  });

  return intermediates;
}

/**
 * Generates a unique, physically believable transparent glass fracture plan with
 * closed tilted shard polygons, double-walled tapered cleavage cracks, and an
 * irregular Hertzian impact cone constrained cleanly inside the touched surface.
 */
export function generateGlassFracturePlan(req: GlassFractureRequest): GlassFracturePlan {
  const width = Math.max(16, req.width);
  const height = Math.max(16, req.height);
  const originX = Math.max(0, Math.min(width, req.localX));
  const originY = Math.max(0, Math.min(height, req.localY));
  const seed = Math.floor(req.seed) || 1;
  const rng = createRng(seed);

  const { zone, nearestEdge, biasAngle } = classifyGlassImpact(originX, originY, width, height);
  const style = selectFractureStyle(zone, rng, req.avoidStyle, req.forceStyle);

  const hasImpulse =
    typeof req.dirX === 'number' &&
    typeof req.dirY === 'number' &&
    Math.hypot(req.dirX, req.dirY) > 0.45;
  const impulseAngle = hasImpulse ? Math.atan2(req.dirY!, req.dirX!) : null;

  const minDim = Math.min(width, height);
  const diag = Math.hypot(width, height);
  // Localized micro-fracture radius (~25–38% of previous window-shatter radius)
  // Proportional to surface size, strictly fingertip-sized (12–58 px max!)
  const baseReach = Math.max(12, Math.min(58, minDim * 0.22 + diag * 0.055));
  const thicknessPx = Number(Math.max(0.9, Math.min(1.65, minDim * 0.008 + 0.7)).toFixed(2));
  const maxRadius =
    style === 'long-diagonal'
      ? Math.min(68, baseReach * 1.18)
      : style === 'fine-hairline'
        ? baseReach * 0.92
        : style === 'corner-impact'
          ? Math.min(64, baseReach * 1.12)
          : baseReach;

  const intensity = Number((0.88 + rng() * 0.28).toFixed(2));
  const segments: GlassFractureSegment[] = [];
  const facets: GlassFractureFacet[] = [];
  const caustics: GlassFractureCaustic[] = [];
  const extraOrigins: GlassFracturePoint[] = [];

  const impactCone = buildImpactCone(originX, originY, minDim, width, height, rng);

  const addWebArcs = (
    angles: number[],
    rings: GlassFracturePoint[][],
    ringCount: number,
    probBase: number,
    wrapFull: boolean,
    widthScale = 1
  ) => {
    for (let r = 0; r < ringCount; r++) {
      for (let i = 0; i < angles.length; i++) {
        const nextIdx = (i + 1) % angles.length;
        if (!wrapFull && nextIdx === 0) continue;
        const gap = Math.abs(normalizeAngle(angles[nextIdx] - angles[i]));
        if (gap > Math.PI * 0.62) continue;
        if (rng() > Math.max(0.38, probBase - r * 0.16)) continue;

        const pA = rings[i]?.[r];
        const pB = rings[nextIdx]?.[r];
        if (!pA || !pB) continue;
        const midX = (pA.x + pB.x) * 0.5;
        const midY = (pA.y + pB.y) * 0.5;
        const bow = (rng() > 0.25 ? 0.16 : -0.1) * (0.68 + rng() * 0.55);
        const ctrl = clampToBox(
          midX + (originX - midX) * bow,
          midY + (originY - midY) * bow,
          width,
          height
        );
        const aNorm = computeNormal(pA.x, pA.y, pB.x, pB.y);
        segments.push({
          points: [pA, ctrl, pB],
          kind: 'arc',
          width: (0.44 + rng() * 0.18) * widthScale,
          taperStart: 0.9,
          taperEnd: 0.82,
          startAt: 0.085 + r * 0.05 + rng() * 0.025,
          endAt: Math.min(0.325, 0.205 + r * 0.05 + rng() * 0.03),
          lightFactor: computeLightFactor(pA.x, pA.y, pB.x, pB.y),
          prismTint: rng() * 2 - 1,
          cleavageNx: aNorm.nx,
          cleavageNy: aNorm.ny,
        });
      }
    }
  };

  /**
   * Builds a small localized closed shard mosaic sharing exact vertices with the micro rays.
   */
  const addShardMosaic = (
    angles: number[],
    rings: GlassFracturePoint[][],
    ringDepth: number,
    wrapFull: boolean,
    maxFacets: number,
    alphaMax = 0.125
  ) => {
    for (let i = 0; i < angles.length && facets.length < maxFacets; i++) {
      const nextIdx = (i + 1) % angles.length;
      if (!wrapFull && nextIdx === 0) continue;
      const gap = Math.abs(normalizeAngle(angles[nextIdx] - angles[i]));
      if (gap > Math.PI * 0.7) continue;

      const pA0 = rings[i]?.[0];
      const pB0 = rings[nextIdx]?.[0];
      if (!pA0 || !pB0) continue;

      if (rng() < 0.84) {
        facets.push(
          buildFacet(
            [{ x: originX, y: originY }, pA0, pB0],
            originX,
            originY,
            thicknessPx,
            0.025 + rng() * 0.045,
            rng,
            alphaMax,
            i % 3 === 0
          )
        );
      }

      for (let r = 0; r < ringDepth - 1 && facets.length < maxFacets; r++) {
        const a0 = rings[i]?.[r];
        const b0 = rings[nextIdx]?.[r];
        const a1 = rings[i]?.[r + 1];
        const b1 = rings[nextIdx]?.[r + 1];
        if (!a0 || !b0 || !a1 || !b1) continue;
        if (rng() > 0.68 - r * 0.14) continue;
        facets.push(
          buildFacet(
            [a0, b0, b1, a1],
            originX,
            originY,
            thicknessPx,
            0.075 + r * 0.045 + rng() * 0.035,
            rng,
            alphaMax * (0.92 - r * 0.14),
            (i + r) % 4 === 1
          )
        );
      }
    }
  };

  // Subtle tiny curved lens-highlight caustics hugging the micro-impact cone
  caustics.push({
    x: originX,
    y: originY,
    radius: Math.max(4.5, Math.min(11, minDim * 0.065)),
    startAngle: -Math.PI * 0.9 + (rng() - 0.5) * 0.35,
    endAngle: -Math.PI * 0.2 + (rng() - 0.5) * 0.35,
    alpha: Number((0.42 + rng() * 0.2).toFixed(2)),
  });
  caustics.push({
    x: originX,
    y: originY,
    radius: Math.max(7.5, Math.min(17, minDim * 0.1)),
    startAngle: Math.PI * 0.15 + (rng() - 0.5) * 0.35,
    endAngle: Math.PI * 0.65 + (rng() - 0.5) * 0.35,
    alpha: Number((0.24 + rng() * 0.16).toFixed(2)),
  });

  // ── 10 Fracture Archetypes ──────────────────────────────────────────────────

  if (style === 'spiderweb') {
    const count = 7 + Math.floor(rng() * 3);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.24)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.92, maxRadius * (0.68 + rng() * 0.3));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: 3,
        wobbleScale: 0.12,
        baseWidth: 0.72 + rng() * 0.2,
        forkProb: 0.38,
        tertiaryProb: 0.22,
      }, rng);
    });
    addWebArcs(angles, rings, 2, 0.9, true, 0.98);
    addShardMosaic(angles, rings, 2, true, 10, 0.12);
  } else if (style === 'branching-crystal') {
    const count = 5 + Math.floor(rng() * 3);
    const centerBias = biasAngle ?? (impulseAngle ?? rng() * Math.PI * 2);
    const span = zone === 'center' ? Math.PI * 2 : Math.PI * 0.92;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(
        zone === 'center'
          ? centerBias + (i * span) / count + (rng() - 0.5) * 0.45
          : centerBias + ((i / Math.max(1, count - 1)) - 0.5) * span + (rng() - 0.5) * 0.2
      )
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.92, maxRadius * (0.66 + rng() * 0.32));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: 3,
        wobbleScale: 0.22,
        baseWidth: 0.78 + rng() * 0.22,
        forkProb: 0.84,
        tertiaryProb: 0.62,
      }, rng);
    });
    addWebArcs(angles, rings, 1, 0.48, zone === 'center');
    addShardMosaic(angles, rings, 2, zone === 'center', 8, 0.115);
  } else if (style === 'long-diagonal') {
    // Small curved diagonal shear micro-crack (kept strictly within micro-fracture bounds)
    const mainAngle =
      impulseAngle !== null
        ? impulseAngle + (rng() - 0.5) * 0.3
        : (rng() > 0.5 ? Math.atan2(height, width) : Math.atan2(-height, width)) + (rng() - 0.5) * 0.42;
    const angles = [
      mainAngle,
      normalizeAngle(mainAngle + Math.PI + (rng() - 0.5) * 0.28),
      normalizeAngle(mainAngle + 0.58 + (rng() - 0.5) * 0.26),
      normalizeAngle(mainAngle - 0.54 + (rng() - 0.5) * 0.26),
      normalizeAngle(mainAngle + Math.PI - 0.6 + (rng() - 0.5) * 0.26),
      normalizeAngle(mainAngle + Math.PI + 0.56 + (rng() - 0.5) * 0.26),
    ].sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const distFromMain = Math.min(
        Math.abs(normalizeAngle(a - mainAngle)),
        Math.abs(normalizeAngle(a - (mainAngle + Math.PI)))
      );
      const isMain = distFromMain < 0.26;
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(
        box * 0.92,
        maxRadius * (isMain ? 0.82 + rng() * 0.18 : 0.4 + rng() * 0.24)
      );
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: isMain ? 4 : 2,
        wobbleScale: isMain ? 0.22 : 0.24,
        baseWidth: isMain ? 0.88 + rng() * 0.18 : 0.54 + rng() * 0.14,
        forkProb: isMain ? 0.72 : 0.36,
        tertiaryProb: isMain ? 0.46 : 0.2,
      }, rng);
    });
    addShardMosaic(angles, rings, 2, false, 6, 0.105);
  } else if (style === 'asymmetric-edge') {
    const inward = biasAngle ?? 0;
    const inwardCount = 5 + Math.floor(rng() * 3);
    const fanHalf = Math.PI * (0.42 + rng() * 0.14);
    const angles: number[] = [];
    for (let i = 0; i < inwardCount; i++) {
      const t = inwardCount === 1 ? 0.5 : i / (inwardCount - 1);
      angles.push(normalizeAngle(inward + (t - 0.5) * 2 * fanHalf + (rng() - 0.5) * 0.2));
    }
    const backCount = 1 + (rng() > 0.5 ? 1 : 0);
    for (let i = 0; i < backCount; i++) {
      angles.push(normalizeAngle(inward + Math.PI + (rng() - 0.5) * 0.75));
    }
    angles.sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const isBack = Math.abs(normalizeAngle(a - inward)) > Math.PI * 0.68;
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(
        box * 0.92,
        maxRadius * (isBack ? 0.24 + rng() * 0.16 : 0.64 + rng() * 0.34)
      );
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: isBack ? 2 : 3,
        wobbleScale: 0.18,
        baseWidth: isBack ? 0.56 : 0.78 + rng() * 0.2,
        forkProb: isBack ? 0.22 : 0.62,
        tertiaryProb: isBack ? 0.1 : 0.38,
      }, rng);
    });
    addWebArcs(angles, rings, 2, 0.7, false);
    addShardMosaic(angles, rings, 2, false, 8, 0.12);
  } else if (style === 'corner-impact') {
    const inward = biasAngle ?? Math.PI * 0.25;
    const fanCount = 6 + Math.floor(rng() * 2);
    const fanHalf = Math.PI * (0.19 + rng() * 0.05);
    const angles: number[] = [];
    for (let i = 0; i < fanCount; i++) {
      const t = fanCount === 1 ? 0.5 : i / (fanCount - 1);
      angles.push(normalizeAngle(inward + (t - 0.5) * 2 * fanHalf + (rng() - 0.5) * 0.06));
    }
    angles.sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.92, maxRadius * (0.6 + rng() * 0.38));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: 3,
        wobbleScale: 0.12,
        baseWidth: 0.76 + rng() * 0.22,
        forkProb: 0.66,
        tertiaryProb: 0.42,
      }, rng);
    });
    addWebArcs(angles, rings, 2, 0.82, false);
    addShardMosaic(angles, rings, 2, false, 9, 0.12);
  } else if (style === 'multi-origin') {
    const extraCount = 1;
    const allOrigins: GlassFracturePoint[] = [{ x: originX, y: originY }];
    for (let e = 0; e < extraCount; e++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.max(8, Math.min(20, maxRadius * 0.4)) * (0.7 + rng() * 0.4);
      const pt = clampToBox(originX + Math.cos(a) * dist, originY + Math.sin(a) * dist, width, height);
      extraOrigins.push(pt);
      allOrigins.push(pt);
      const mid = clampToBox(
        (originX + pt.x) * 0.5 + (rng() - 0.5) * 5,
        (originY + pt.y) * 0.5 + (rng() - 0.5) * 5,
        width,
        height
      );
      const bNorm = computeNormal(originX, originY, pt.x, pt.y);
      segments.push({
        points: [{ x: originX, y: originY }, mid, pt],
        kind: 'bridge',
        width: 0.68,
        taperStart: 1.1,
        taperEnd: 0.95,
        startAt: 0.025 + e * 0.02,
        endAt: 0.16 + e * 0.03,
        lightFactor: computeLightFactor(originX, originY, pt.x, pt.y),
        prismTint: rng() * 2 - 1,
        cleavageNx: bNorm.nx,
        cleavageNy: bNorm.ny,
      });
    }
    allOrigins.forEach((org, oi) => {
      const count = oi === 0 ? 5 : 4;
      const baseOff = rng() * Math.PI * 2;
      const angles = Array.from({ length: count }, (_, i) =>
        normalizeAngle(baseOff + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.48)
      ).sort((a, b) => a - b);
      const reach = oi === 0 ? maxRadius * 0.72 : maxRadius * 0.44;
      const rings = angles.map((a) => {
        const box = rayDistanceToBox(org.x, org.y, Math.cos(a), Math.sin(a), width, height);
        const len = Math.min(box * 0.9, reach * (0.58 + rng() * 0.42));
        return growRay(segments, org.x, org.y, a, len, width, height, {
          steps: oi === 0 ? 3 : 2,
          wobbleScale: 0.2,
          baseWidth: oi === 0 ? 0.7 : 0.54,
          forkProb: 0.5,
          tertiaryProb: 0.28,
          startOffset: oi * 0.04,
        }, rng);
      });
      if (oi === 0) {
        addWebArcs(angles, rings, 1, 0.52, true);
        addShardMosaic(angles, rings, 1, true, 5, 0.11);
      }
    });
  } else if (style === 'fine-hairline') {
    const count = 5 + Math.floor(rng() * 3);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.5)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.9, maxRadius * (0.62 + rng() * 0.32));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: 3,
        wobbleScale: 0.26,
        baseWidth: 0.5 + rng() * 0.14,
        forkProb: 0.56,
        tertiaryProb: 0.34,
      }, rng);
    });
    addShardMosaic(angles, rings, 1, true, 4, 0.085);
  } else if (style === 'layered-crystal') {
    const count = 5 + Math.floor(rng() * 3);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.4)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.92, maxRadius * (0.62 + rng() * 0.34));
      const innerPts = growRay(segments, originX, originY, a, len, width, height, {
        steps: 3,
        wobbleScale: 0.18,
        baseWidth: 0.78 + rng() * 0.2,
        forkProb: 0.58,
        tertiaryProb: 0.36,
      }, rng);
      const shiftX = (rng() - 0.5) * thicknessPx * 2.2;
      const shiftY = (rng() - 0.5) * thicknessPx * 2.2;
      const layeredPts = [{ x: originX, y: originY }, ...innerPts].map((p) =>
        clampToBox(p.x + shiftX, p.y + shiftY, width, height)
      );
      const lNorm = computeNormal(layeredPts[0].x, layeredPts[0].y, layeredPts[layeredPts.length - 1].x, layeredPts[layeredPts.length - 1].y);
      segments.push({
        points: layeredPts,
        kind: 'inner-layer',
        width: 0.52,
        taperStart: 1.08,
        taperEnd: 0.3,
        startAt: 0.045 + rng() * 0.03,
        endAt: 0.24 + rng() * 0.055,
        lightFactor: 0.85,
        prismTint: -0.8,
        cleavageNx: lNorm.nx,
        cleavageNy: lNorm.ny,
      });
      return innerPts;
    });
    addWebArcs(angles, rings, 1, 0.72, true);
    addShardMosaic(angles, rings, 2, true, 8, 0.125);
  } else if (style === 'irregular-polygon') {
    const sides = 5 + Math.floor(rng() * 3);
    const innerRing: GlassFracturePoint[] = [];
    const outerRing: GlassFracturePoint[] = [];
    const baseOff = rng() * Math.PI * 2;
    const angles: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = normalizeAngle(baseOff + (i * Math.PI * 2) / sides + (rng() - 0.5) * 0.32);
      angles.push(a);
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const r1 = Math.min(box * 0.54, maxRadius * (0.28 + rng() * 0.16));
      const r2 = Math.min(box * 0.9, maxRadius * (0.64 + rng() * 0.32));
      const p1 = clampToBox(originX + Math.cos(a) * r1, originY + Math.sin(a) * r1, width, height);
      const p2 = clampToBox(originX + Math.cos(a) * r2, originY + Math.sin(a) * r2, width, height);
      innerRing.push(p1);
      outerRing.push(p2);
      const pNorm = computeNormal(originX, originY, p2.x, p2.y);
      segments.push({
        points: [{ x: originX, y: originY }, p1, p2],
        kind: 'primary',
        width: 0.72 + rng() * 0.18,
        taperStart: 1.18,
        taperEnd: 0.3,
        startAt: rng() * 0.025,
        endAt: 0.18 + rng() * 0.06,
        lightFactor: computeLightFactor(originX, originY, p2.x, p2.y),
        prismTint: rng() * 2 - 1,
        cleavageNx: pNorm.nx,
        cleavageNy: pNorm.ny,
      });
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      const inNorm = computeNormal(innerRing[i].x, innerRing[i].y, innerRing[next].x, innerRing[next].y);
      segments.push({
        points: [innerRing[i], innerRing[next]],
        kind: 'arc',
        width: 0.56,
        taperStart: 0.9,
        taperEnd: 0.85,
        startAt: 0.075 + rng() * 0.035,
        endAt: 0.21 + rng() * 0.05,
        lightFactor: computeLightFactor(innerRing[i].x, innerRing[i].y, innerRing[next].x, innerRing[next].y),
        prismTint: rng() * 2 - 1,
        cleavageNx: inNorm.nx,
        cleavageNy: inNorm.ny,
      });
      if (rng() > 0.25) {
        const outNorm = computeNormal(outerRing[i].x, outerRing[i].y, outerRing[next].x, outerRing[next].y);
        segments.push({
          points: [outerRing[i], outerRing[next]],
          kind: 'arc',
          width: 0.44,
          taperStart: 0.88,
          taperEnd: 0.8,
          startAt: 0.14 + rng() * 0.045,
          endAt: 0.31 + rng() * 0.025,
          lightFactor: computeLightFactor(outerRing[i].x, outerRing[i].y, outerRing[next].x, outerRing[next].y),
          prismTint: rng() * 2 - 1,
          cleavageNx: outNorm.nx,
          cleavageNy: outNorm.ny,
        });
      }
      facets.push(
        buildFacet(
          [{ x: originX, y: originY }, innerRing[i], innerRing[next]],
          originX,
          originY,
          thicknessPx,
          0.03 + rng() * 0.04,
          rng,
          0.12,
          i % 2 === 0
        )
      );
      if (facets.length < 10 && rng() > 0.4) {
        facets.push(
          buildFacet(
            [innerRing[i], innerRing[next], outerRing[next], outerRing[i]],
            originX,
            originY,
            thicknessPx,
            0.09 + rng() * 0.05,
            rng,
            0.11,
            i % 3 === 1
          )
        );
      }
    }
  } else {
    // radial-impact (default small radial micro-fracture)
    const count = 6 + Math.floor(rng() * 4);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.38)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const boost =
        impulseAngle !== null
          ? 0.92 + 0.16 * Math.max(0, Math.cos(a - impulseAngle))
          : 1;
      const len = Math.min(box * 0.92, maxRadius * (0.58 + rng() * 0.38) * boost);
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: 3,
        wobbleScale: 0.18,
        baseWidth: 0.72 + rng() * 0.22,
        forkProb: 0.62,
        tertiaryProb: 0.38,
      }, rng);
    });
    addWebArcs(angles, rings, 1, 0.78, true);
    addShardMosaic(angles, rings, 2, true, 9, 0.12);
  }

  const firstRay = segments.find((s) => s.kind === 'primary')?.points[1];
  const signature = [
    style,
    zone,
    segments.length,
    facets.length,
    Math.round(originX),
    Math.round(originY),
    firstRay ? `${Math.round(firstRay.x)}:${Math.round(firstRay.y)}` : '0:0',
  ].join('|');

  return {
    seed,
    style,
    signature,
    zone,
    nearestEdge,
    originX,
    originY,
    extraOrigins,
    surfaceWidth: width,
    surfaceHeight: height,
    maxRadius,
    thicknessPx,
    intensity,
    biasAngle,
    impactCone,
    segments,
    facets,
    caustics,
  };
}

/**
 * Helper to trace a rounded-rectangle path on any 2D context, including older Android WebViews
 * that lack native ctx.roundRect().
 */
export function traceRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, w * 0.5, h * 0.5));
  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
