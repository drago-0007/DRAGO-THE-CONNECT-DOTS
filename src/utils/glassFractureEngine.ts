/**
 * Procedural Touch-Responsive Glass Fracture Engine
 *
 * Implements 10 distinct, physically grounded transparent-glass fracture archetypes:
 *   1. radial-impact      — Classic star impact with uneven radial rays
 *   2. spiderweb          — Dense concentric laminated cobweb rings
 *   3. branching-crystal  — Aggressive dendritic primary/fork/tertiary branching
 *   4. long-diagonal      — Sweeping diagonal shear crack with feather micro-cracks
 *   5. asymmetric-edge    — Edge strike fanning strongly inward with short edge relief cracks
 *   6. corner-impact      — Tightly concentrated diagonal corner fan + conchoidal arcs
 *   7. multi-origin       — 2–3 micro-impact nuclei bridged by delicate hairline cracks
 *   8. fine-hairline      — Wispy subtle tension hairlines drifting across the pane
 *   9. layered-crystal    — Two-tier laminated glass depth with offset inner-pane lines
 *  10. irregular-polygon  — Shattered translucent shard-plate polygonal mosaic
 *
 * Every facet remains strictly translucent (alpha <= 0.14) so real background colors,
 * boards, images, and text remain crystal clear with zero black/gray opaque patches.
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
  startAt: number;
  endAt: number;
  /** Virtual overhead light alignment (0.25..1.0) */
  lightFactor: number;
  /** Subtle prismatic balance (-1 cool ice-blue .. +1 warm diamond) */
  prismTint: number;
}

export interface GlassFractureFacet {
  points: GlassFracturePoint[];
  /** Strictly translucent alpha (<= 0.14) so underlying colors stay intact */
  alpha: number;
  tint: 'white' | 'ice' | 'warm';
  startAt: number;
}

export interface GlassFractureCaustic {
  x: number;
  y: number;
  radius: number;
  startAngle: number;
  endAngle: number;
  alpha: number;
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
  /** Fracture visual intensity multiplier (0.7..1.25) */
  intensity: number;
  biasAngle: number | null;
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
  return Number((0.28 + alignment * 0.72).toFixed(3));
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

/** Grows a single irregular ray with optional secondary forks and tertiary splinters */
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
    angle += (rng() - 0.5) * options.wobbleScale * (0.7 + s * 0.2);
    const segLen = stepLen * (0.74 + rng() * 0.52);
    const rawX = cx + Math.cos(angle) * segLen;
    const rawY = cy + Math.sin(angle) * segLen;
    const hitEdge = rawX <= 0 || rawX >= width || rawY <= 0 || rawY >= height;
    const pt = clampToBox(rawX, rawY, width, height);
    points.push(pt);
    intermediates.push(pt);

    if (s >= 1 && s < options.steps && rng() < options.forkProb) {
      const sign = rng() > 0.5 ? 1 : -1;
      const fAngle = angle + sign * (0.36 + rng() * 0.54);
      const fBox = rayDistanceToBox(pt.x, pt.y, Math.cos(fAngle), Math.sin(fAngle), width, height);
      const fLen = Math.min(fBox * 0.92, (targetLength - s * stepLen * 0.4) * (0.32 + rng() * 0.34));
      if (fLen >= 6) {
        const mid = clampToBox(
          pt.x + Math.cos(fAngle) * fLen * 0.5,
          pt.y + Math.sin(fAngle) * fLen * 0.5,
          width,
          height
        );
        const fBend = fAngle + (rng() - 0.5) * 0.3;
        const end = clampToBox(
          mid.x + Math.cos(fBend) * fLen * 0.5,
          mid.y + Math.sin(fBend) * fLen * 0.5,
          width,
          height
        );
        segments.push({
          points: [pt, mid, end],
          kind: 'fork',
          width: Math.max(0.82, options.baseWidth * 0.72),
          startAt: (options.startOffset ?? 0) + 0.065 + s * 0.024,
          endAt: Math.min(0.31, (options.startOffset ?? 0) + 0.2 + s * 0.024),
          lightFactor: computeLightFactor(pt.x, pt.y, end.x, end.y),
          prismTint: rng() * 2 - 1,
        });

        if (fLen > 12 && rng() < options.tertiaryProb) {
          const tAngle = fBend - sign * (0.38 + rng() * 0.52);
          const tLen = Math.min(28, fLen * (0.42 + rng() * 0.34));
          const tEnd = clampToBox(mid.x + Math.cos(tAngle) * tLen, mid.y + Math.sin(tAngle) * tLen, width, height);
          segments.push({
            points: [mid, tEnd],
            kind: 'tertiary',
            width: 0.58 + rng() * 0.24,
            startAt: Math.min(0.22, (options.startOffset ?? 0) + 0.11 + rng() * 0.06),
            endAt: Math.min(0.333, (options.startOffset ?? 0) + 0.26 + rng() * 0.065),
            lightFactor: computeLightFactor(mid.x, mid.y, tEnd.x, tEnd.y),
            prismTint: rng() * 2 - 1,
          });
        }
      }
    }

    cx = pt.x;
    cy = pt.y;
    if (hitEdge) break;
  }

  const endPt = points[points.length - 1];
  segments.push({
    points,
    kind: options.kind ?? 'primary',
    width: options.baseWidth,
    startAt: options.startOffset ?? rng() * 0.022,
    endAt: Math.min(0.28, (options.startOffset ?? 0) + (options.endSpan ?? 0.16 + rng() * 0.07)),
    lightFactor: computeLightFactor(originX, originY, endPt.x, endPt.y),
    prismTint: rng() * 2 - 1,
  });

  return intermediates;
}

/**
 * Generates a unique, physically believable glass fracture plan constrained cleanly
 * inside the tapped glass surface.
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
  const baseReach = Math.max(30, Math.min(240, minDim * 0.68 + diag * 0.19));
  const maxRadius =
    style === 'long-diagonal'
      ? Math.min(diag * 0.9, baseReach * 1.48)
      : style === 'fine-hairline'
        ? baseReach * 0.95
        : style === 'corner-impact'
          ? baseReach * 1.22
          : baseReach * 1.04;

  const intensity = Number((0.92 + rng() * 0.32).toFixed(2));
  const segments: GlassFractureSegment[] = [];
  const facets: GlassFractureFacet[] = [];
  const caustics: GlassFractureCaustic[] = [];
  const extraOrigins: GlassFracturePoint[] = [];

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
        if (rng() > Math.max(0.36, probBase - r * 0.16)) continue;

        const pA = rings[i]?.[r];
        const pB = rings[nextIdx]?.[r];
        if (!pA || !pB) continue;
        const midX = (pA.x + pB.x) * 0.5;
        const midY = (pA.y + pB.y) * 0.5;
        const bow = (rng() > 0.25 ? 0.16 : -0.11) * (0.7 + rng() * 0.55);
        const ctrl = clampToBox(
          midX + (originX - midX) * bow,
          midY + (originY - midY) * bow,
          width,
          height
        );
        segments.push({
          points: [pA, ctrl, pB],
          kind: 'arc',
          width: (0.78 + rng() * 0.34) * widthScale,
          startAt: 0.09 + r * 0.05 + rng() * 0.025,
          endAt: Math.min(0.325, 0.21 + r * 0.05 + rng() * 0.03),
          lightFactor: computeLightFactor(pA.x, pA.y, pB.x, pB.y),
          prismTint: rng() * 2 - 1,
        });
      }
    }
  };

  const addFacets = (
    angles: number[],
    rings: GlassFracturePoint[][],
    maxCount: number,
    wrapFull: boolean,
    alphaMax = 0.13
  ) => {
    for (let i = 0; i < angles.length && facets.length < maxCount; i++) {
      const nextIdx = (i + 1) % angles.length;
      if (!wrapFull && nextIdx === 0) continue;
      const pA = rings[i]?.[0];
      const pB = rings[nextIdx]?.[0];
      if (!pA || !pB) continue;
      if (rng() > 0.72) continue;
      const pick = rng();
      facets.push({
        points: [{ x: originX, y: originY }, pA, pB],
        alpha: Number((0.045 + rng() * Math.max(0.02, Math.min(0.14, alphaMax) - 0.045)).toFixed(3)),
        tint: pick < 0.52 ? 'white' : pick < 0.82 ? 'ice' : 'warm',
        startAt: 0.03 + rng() * 0.055,
      });
    }
  };

  // Multi-angle curved lens-highlight caustics catching overhead light around impact
  caustics.push({
    x: originX,
    y: originY,
    radius: Math.max(9, Math.min(26, minDim * 0.14)),
    startAngle: -Math.PI * 0.88 + (rng() - 0.5) * 0.35,
    endAngle: -Math.PI * 0.18 + (rng() - 0.5) * 0.35,
    alpha: Number((0.52 + rng() * 0.24).toFixed(2)),
  });
  caustics.push({
    x: originX,
    y: originY,
    radius: Math.max(15, Math.min(40, minDim * 0.24)),
    startAngle: Math.PI * 0.12 + (rng() - 0.5) * 0.35,
    endAngle: Math.PI * 0.62 + (rng() - 0.5) * 0.35,
    alpha: Number((0.32 + rng() * 0.2).toFixed(2)),
  });

  // ── Archetype builders ──────────────────────────────────────────────────────

  if (style === 'spiderweb') {
    const count = 9 + Math.floor(rng() * 4);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.22)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.96, maxRadius * (0.72 + rng() * 0.28));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: 4,
        wobbleScale: 0.1,
        baseWidth: 1.32 + rng() * 0.36,
        forkProb: 0.52,
        tertiaryProb: 0.34,
      }, rng);
    });
    addWebArcs(angles, rings, 3, 0.94, true, 1.08);
    addFacets(angles, rings, 6, true, 0.13);
  } else if (style === 'branching-crystal') {
    const count = 6 + Math.floor(rng() * 3);
    const centerBias = biasAngle ?? (impulseAngle ?? rng() * Math.PI * 2);
    const span = zone === 'center' ? Math.PI * 2 : Math.PI * 0.95;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(
        zone === 'center'
          ? centerBias + (i * span) / count + (rng() - 0.5) * 0.45
          : centerBias + ((i / Math.max(1, count - 1)) - 0.5) * span + (rng() - 0.5) * 0.2
      )
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.96, maxRadius * (0.76 + rng() * 0.36));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: len > 70 ? 5 : 4,
        wobbleScale: 0.2,
        baseWidth: 1.44 + rng() * 0.42,
        forkProb: 0.92,
        tertiaryProb: 0.72,
      }, rng);
    });
    addWebArcs(angles, rings, 1, 0.55, zone === 'center');
    addFacets(angles, rings, 4, zone === 'center', 0.12);
  } else if (style === 'long-diagonal') {
    const mainAngle =
      impulseAngle !== null
        ? impulseAngle + (rng() - 0.5) * 0.3
        : (rng() > 0.5 ? Math.atan2(height, width) : Math.atan2(-height, width)) + (rng() - 0.5) * 0.42;
    const angles = [
      mainAngle,
      normalizeAngle(mainAngle + Math.PI + (rng() - 0.5) * 0.25),
      normalizeAngle(mainAngle + 0.52 + (rng() - 0.5) * 0.25),
      normalizeAngle(mainAngle - 0.5 + (rng() - 0.5) * 0.25),
      normalizeAngle(mainAngle + Math.PI - 0.56 + (rng() - 0.5) * 0.25),
      normalizeAngle(mainAngle + Math.PI + 0.54 + (rng() - 0.5) * 0.25),
    ];
    const rings = angles.map((a, idx) => {
      const isMain = idx < 2;
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(
        box * 0.98,
        maxRadius * (isMain ? 0.98 + rng() * 0.25 : 0.42 + rng() * 0.26)
      );
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: isMain ? 6 : 3,
        wobbleScale: isMain ? 0.14 : 0.22,
        baseWidth: isMain ? 1.62 + rng() * 0.34 : 1.02 + rng() * 0.26,
        forkProb: isMain ? 0.84 : 0.48,
        tertiaryProb: isMain ? 0.56 : 0.28,
      }, rng);
    });
    addFacets(angles, rings, 4, false, 0.115);
  } else if (style === 'asymmetric-edge') {
    const inward = biasAngle ?? 0;
    const inwardCount = 6 + Math.floor(rng() * 3);
    const fanHalf = Math.PI * (0.44 + rng() * 0.14);
    const angles: number[] = [];
    for (let i = 0; i < inwardCount; i++) {
      const t = inwardCount === 1 ? 0.5 : i / (inwardCount - 1);
      angles.push(normalizeAngle(inward + (t - 0.5) * 2 * fanHalf + (rng() - 0.5) * 0.2));
    }
    // 1-2 short edge-ward relief cracks terminating into the struck edge
    const backCount = 1 + (rng() > 0.45 ? 1 : 0);
    for (let i = 0; i < backCount; i++) {
      angles.push(normalizeAngle(inward + Math.PI + (rng() - 0.5) * 0.8));
    }
    angles.sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const isBack = Math.abs(normalizeAngle(a - inward)) > Math.PI * 0.68;
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(
        box * 0.96,
        maxRadius * (isBack ? 0.26 + rng() * 0.18 : 0.72 + rng() * 0.42)
      );
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: isBack ? 2 : 4,
        wobbleScale: 0.18,
        baseWidth: isBack ? 1.02 : 1.42 + rng() * 0.36,
        forkProb: isBack ? 0.28 : 0.74,
        tertiaryProb: isBack ? 0.12 : 0.48,
      }, rng);
    });
    addWebArcs(angles, rings, 2, 0.78, false);
    addFacets(angles, rings, 5, false, 0.125);
  } else if (style === 'corner-impact') {
    const inward = biasAngle ?? Math.PI * 0.25;
    const fanCount = 7 + Math.floor(rng() * 3);
    const fanHalf = Math.PI * (0.19 + rng() * 0.05);
    const angles: number[] = [];
    for (let i = 0; i < fanCount; i++) {
      const t = fanCount === 1 ? 0.5 : i / (fanCount - 1);
      angles.push(normalizeAngle(inward + (t - 0.5) * 2 * fanHalf + (rng() - 0.5) * 0.06));
    }
    angles.sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.96, maxRadius * (0.68 + rng() * 0.4));
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: len > 72 ? 5 : 4,
        wobbleScale: 0.12,
        baseWidth: 1.38 + rng() * 0.38,
        forkProb: 0.78,
        tertiaryProb: 0.56,
      }, rng);
    });
    addWebArcs(angles, rings, 3, 0.88, false);
    addFacets(angles, rings, 5, false, 0.13);
  } else if (style === 'multi-origin') {
    const extraCount = 1 + (rng() > 0.45 ? 1 : 0);
    const allOrigins: GlassFracturePoint[] = [{ x: originX, y: originY }];
    for (let e = 0; e < extraCount; e++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.max(14, Math.min(52, minDim * 0.28)) * (0.7 + rng() * 0.5);
      const pt = clampToBox(originX + Math.cos(a) * dist, originY + Math.sin(a) * dist, width, height);
      extraOrigins.push(pt);
      allOrigins.push(pt);
      // Crisp bridge crack linking micro-impact nuclei
      const mid = clampToBox(
        (originX + pt.x) * 0.5 + (rng() - 0.5) * 10,
        (originY + pt.y) * 0.5 + (rng() - 0.5) * 10,
        width,
        height
      );
      segments.push({
        points: [{ x: originX, y: originY }, mid, pt],
        kind: 'bridge',
        width: 1.24,
        startAt: 0.025 + e * 0.02,
        endAt: 0.16 + e * 0.03,
        lightFactor: computeLightFactor(originX, originY, pt.x, pt.y),
        prismTint: rng() * 2 - 1,
      });
    }
    allOrigins.forEach((org, oi) => {
      const count = oi === 0 ? 5 : 4;
      const baseOff = rng() * Math.PI * 2;
      const angles = Array.from({ length: count }, (_, i) =>
        normalizeAngle(baseOff + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.48)
      );
      const reach = oi === 0 ? maxRadius * 0.85 : maxRadius * 0.54;
      angles.forEach((a) => {
        const box = rayDistanceToBox(org.x, org.y, Math.cos(a), Math.sin(a), width, height);
        const len = Math.min(box * 0.94, reach * (0.58 + rng() * 0.42));
        growRay(segments, org.x, org.y, a, len, width, height, {
          steps: oi === 0 ? 4 : 3,
          wobbleScale: 0.2,
          baseWidth: oi === 0 ? 1.32 : 1.06,
          forkProb: 0.62,
          tertiaryProb: 0.36,
          startOffset: oi * 0.04,
        }, rng);
      });
    });
  } else if (style === 'fine-hairline') {
    const count = 5 + Math.floor(rng() * 3);
    const offset = rng() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.5);
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.94, maxRadius * (0.68 + rng() * 0.34));
      growRay(segments, originX, originY, a, len, width, height, {
        steps: 5,
        wobbleScale: 0.24,
        baseWidth: 0.96 + rng() * 0.24,
        forkProb: 0.66,
        tertiaryProb: 0.44,
      }, rng);
    }
  } else if (style === 'layered-crystal') {
    const count = 6 + Math.floor(rng() * 3);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.4)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const len = Math.min(box * 0.95, maxRadius * (0.68 + rng() * 0.38));
      const innerPts = growRay(segments, originX, originY, a, len, width, height, {
        steps: 4,
        wobbleScale: 0.18,
        baseWidth: 1.44 + rng() * 0.34,
        forkProb: 0.72,
        tertiaryProb: 0.46,
      }, rng);
      // Offset inner-laminate ghost crack simulating thick double-pane glass depth
      const shiftX = (rng() - 0.5) * 6.5;
      const shiftY = (rng() - 0.5) * 6.5;
      const layeredPts = [{ x: originX, y: originY }, ...innerPts].map((p) =>
        clampToBox(p.x + shiftX, p.y + shiftY, width, height)
      );
      segments.push({
        points: layeredPts,
        kind: 'inner-layer',
        width: 0.96,
        startAt: 0.045 + rng() * 0.03,
        endAt: 0.24 + rng() * 0.055,
        lightFactor: 0.85,
        prismTint: -0.8,
      });
      return innerPts;
    });
    addWebArcs(angles, rings, 2, 0.76, true);
    addFacets(angles, rings, 5, true, 0.135);
  } else if (style === 'irregular-polygon') {
    const sides = 6 + Math.floor(rng() * 3);
    const innerRing: GlassFracturePoint[] = [];
    const outerRing: GlassFracturePoint[] = [];
    const baseOff = rng() * Math.PI * 2;
    const angles: number[] = [];
    for (let i = 0; i < sides; i++) {
      const a = normalizeAngle(baseOff + (i * Math.PI * 2) / sides + (rng() - 0.5) * 0.32);
      angles.push(a);
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const r1 = Math.min(box * 0.6, maxRadius * (0.24 + rng() * 0.16));
      const r2 = Math.min(box * 0.96, maxRadius * (0.64 + rng() * 0.36));
      const p1 = clampToBox(originX + Math.cos(a) * r1, originY + Math.sin(a) * r1, width, height);
      const p2 = clampToBox(originX + Math.cos(a) * r2, originY + Math.sin(a) * r2, width, height);
      innerRing.push(p1);
      outerRing.push(p2);
      segments.push({
        points: [{ x: originX, y: originY }, p1, p2],
        kind: 'primary',
        width: 1.38 + rng() * 0.32,
        startAt: rng() * 0.025,
        endAt: 0.18 + rng() * 0.06,
        lightFactor: computeLightFactor(originX, originY, p2.x, p2.y),
        prismTint: rng() * 2 - 1,
      });
    }
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      segments.push({
        points: [innerRing[i], innerRing[next]],
        kind: 'arc',
        width: 1.05,
        startAt: 0.075 + rng() * 0.035,
        endAt: 0.21 + rng() * 0.05,
        lightFactor: computeLightFactor(innerRing[i].x, innerRing[i].y, innerRing[next].x, innerRing[next].y),
        prismTint: rng() * 2 - 1,
      });
      if (rng() > 0.2) {
        segments.push({
          points: [outerRing[i], outerRing[next]],
          kind: 'arc',
          width: 0.86,
          startAt: 0.14 + rng() * 0.045,
          endAt: 0.31 + rng() * 0.025,
          lightFactor: computeLightFactor(outerRing[i].x, outerRing[i].y, outerRing[next].x, outerRing[next].y),
          prismTint: rng() * 2 - 1,
        });
      }
      if (facets.length < 6 && rng() > 0.28) {
        facets.push({
          points: [{ x: originX, y: originY }, innerRing[i], innerRing[next]],
          alpha: Number((0.05 + rng() * 0.08).toFixed(3)),
          tint: rng() < 0.52 ? 'white' : rng() < 0.82 ? 'ice' : 'warm',
          startAt: 0.03 + rng() * 0.05,
        });
      }
    }
  } else {
    // radial-impact (default classic center star)
    const count = 8 + Math.floor(rng() * 4);
    const offset = rng() * Math.PI * 2;
    const angles = Array.from({ length: count }, (_, i) =>
      normalizeAngle(offset + (i * Math.PI * 2) / count + (rng() - 0.5) * 0.38)
    ).sort((a, b) => a - b);
    const rings = angles.map((a) => {
      const box = rayDistanceToBox(originX, originY, Math.cos(a), Math.sin(a), width, height);
      const boost =
        impulseAngle !== null
          ? 0.92 + 0.22 * Math.max(0, Math.cos(a - impulseAngle))
          : 1;
      const len = Math.min(box * 0.96, maxRadius * (0.66 + rng() * 0.38) * boost);
      return growRay(segments, originX, originY, a, len, width, height, {
        steps: len > 72 ? 5 : 4,
        wobbleScale: 0.16,
        baseWidth: 1.38 + rng() * 0.42,
        forkProb: 0.72,
        tertiaryProb: 0.48,
      }, rng);
    });
    addWebArcs(angles, rings, 2, 0.82, true);
    addFacets(angles, rings, 5, true, 0.13);
  }

  const firstRay = segments.find((s) => s.kind === 'primary')?.points[1];
  const signature = [
    style,
    zone,
    segments.length,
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
    intensity,
    biasAngle,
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
