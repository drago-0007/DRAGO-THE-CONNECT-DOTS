import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { soundEngine } from '../utils/sound.ts';
import {
  generateGlassFracturePlan,
  traceRoundedRectPath,
  type GlassFracturePlan,
  type GlassFracturePoint,
  type GlassFractureStyle,
} from '../utils/glassFractureEngine.ts';
import {
  resolveApprovedGlassSurface,
  resolveGlassComponentProfile,
  type GlassComponentProfile,
} from '../utils/glassSurfacePolicy.ts';
import { isAnimationSystemPaused, subscribeAnimationPaused } from '../utils/animationController.ts';

export const GLASS_CRACK_TIMING_MS = {
  impactEnd: 150,
  spreadEnd: 650,
  holdEnd: 1200,
  total: 1950,
} as const;

export const GLASS_CRACK_DURATION_MS = GLASS_CRACK_TIMING_MS.total;
export const MAX_SIMULTANEOUS_GLASS_CRACKS = 6;

export interface ActiveGlassCrack {
  key: number;
  x: number;
  y: number;
  rotateDeg: number;
  patternIndex: number;
  plan?: GlassFracturePlan;
}

/** Sample reference plans exported for tests and standalone SVG consumers */
export const GLASS_CRACK_PATTERNS: readonly GlassFracturePlan[] = [
  generateGlassFracturePlan({ localX: 110, localY: 110, width: 220, height: 220, seed: 101, forceStyle: 'radial-impact' }),
  generateGlassFracturePlan({ localX: 18, localY: 110, width: 220, height: 220, seed: 202, forceStyle: 'asymmetric-edge' }),
  generateGlassFracturePlan({ localX: 18, localY: 18, width: 220, height: 220, seed: 303, forceStyle: 'corner-impact' }),
];

const VOID_TAGS = new Set(['CANVAS', 'IMG', 'INPUT', 'TEXTAREA', 'SELECT', 'VIDEO', 'SVG', 'BR', 'HR']);

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  if (document.documentElement.classList.contains('reduced-motion')) return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeInOutQuad(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return clamped < 0.5 ? 2 * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
}

function parsePixelRadius(raw: string, width: number, height: number): number {
  if (!raw) return 0;
  const firstToken = raw.trim().split(/\s+/)[0] ?? '0';
  if (firstToken.endsWith('%')) {
    const pct = parseFloat(firstToken);
    return Number.isFinite(pct) ? (pct / 100) * Math.min(width, height) : 0;
  }
  const px = parseFloat(firstToken);
  return Number.isFinite(px) ? Math.max(0, px) : 0;
}

function pointsToSvgPath(points: GlassFracturePoint[], kind: string): string {
  if (points.length === 0) return '';
  if (kind === 'arc' && points.length === 3) {
    return `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} Q${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)} ${points[2].x.toFixed(1)} ${points[2].y.toFixed(1)}`;
  }
  return points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
}

export function createGlassCrack(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
  seed: number,
  dirX?: number,
  dirY?: number
): ActiveGlassCrack {
  const safeWidth = Math.max(1, rect.width);
  const safeHeight = Math.max(1, rect.height);
  const relX = Math.max(0, Math.min(safeWidth, clientX - rect.left));
  const relY = Math.max(0, Math.min(safeHeight, clientY - rect.top));
  const normalized = Math.abs(Math.floor(seed)) || 1;
  const plan = generateGlassFracturePlan({
    localX: relX,
    localY: relY,
    width: safeWidth,
    height: safeHeight,
    dirX,
    dirY,
    seed: normalized,
  });
  return {
    key: normalized,
    x: relX,
    y: relY,
    rotateDeg: 0,
    patternIndex: normalized % GLASS_CRACK_PATTERNS.length,
    plan,
  };
}

function findEligibleGlassSurface(target: EventTarget | null): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const rootEl =
    document.querySelector('[data-glass-context]') ?? document.documentElement;
  const rootContext = rootEl.getAttribute('data-glass-context');
  return resolveApprovedGlassSurface(target, rootContext);
}

const LIGHT_X = -0.64;
const LIGHT_Y = -0.77;

/**
 * Samples a progressive polyline or quadratic Bezier curve into discrete points up to `progress`.
 */
function samplePartialPoints(
  points: GlassFracturePoint[],
  isArc: boolean,
  progress: number
): GlassFracturePoint[] {
  if (points.length < 2 || progress <= 0.01) return [];
  const tMax = Math.min(1, progress);

  if (isArc && points.length === 3) {
    const [p0, p1, p2] = points;
    const steps = 6;
    const out: GlassFracturePoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * tMax;
      const omt = 1 - t;
      out.push({
        x: omt * omt * p0.x + 2 * omt * t * p1.x + t * t * p2.x,
        y: omt * omt * p0.y + 2 * omt * t * p1.y + t * t * p2.y,
      });
    }
    return out;
  }

  const totalSegs = points.length - 1;
  const scaled = Math.min(totalSegs, totalSegs * tMax);
  const fullSegs = Math.floor(scaled);
  const frac = scaled - fullSegs;
  const out: GlassFracturePoint[] = [points[0]];
  for (let i = 1; i <= fullSegs; i++) {
    out.push(points[i]);
  }
  if (frac > 0 && fullSegs < totalSegs) {
    const a = points[fullSegs];
    const b = points[fullSegs + 1];
    out.push({
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac,
    });
  }
  return out;
}

/**
 * Draws a physically realistic tapered fracture wall (thicker near impact/junction,
 * fading to a razor hairline at far tips instead of uniform lightning-like strokes).
 */
function strokeTaperedWall(
  ctx: CanvasRenderingContext2D,
  pts: GlassFracturePoint[],
  baseWidth: number,
  taperStart: number,
  taperEnd: number,
  offsetX: number,
  offsetY: number
): void {
  const count = pts.length;
  if (count < 2) return;
  for (let i = 0; i < count - 1; i++) {
    const u = (i + 0.5) / (count - 1);
    const w = Math.max(0.28, baseWidth * (taperStart + (taperEnd - taperStart) * u));
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(pts[i].x + offsetX, pts[i].y + offsetY);
    ctx.lineTo(pts[i + 1].x + offsetX, pts[i + 1].y + offsetY);
    ctx.stroke();
  }
}

/**
 * Draws the subtle glossy internal cleavage wall visible between the front and back
 * surfaces of a fractured pane of glass.
 */
function fillCleavageRibbon(
  ctx: CanvasRenderingContext2D,
  pts: GlassFracturePoint[],
  depthX: number,
  depthY: number,
  fillStyle: string
): void {
  if (pts.length < 2) return;
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    ctx.lineTo(pts[i].x + depthX, pts[i].y + depthY);
  }
  ctx.closePath();
  ctx.fill();
}

function traceClosedPolygon(ctx: CanvasRenderingContext2D, points: GlassFracturePoint[]): void {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
}

/**
 * Renders one physically grounded transparent broken-glass pane inside a local
 * element-attached canvas.
 *
 * Optics pipeline:
 *   1. True clipped live-pixel refraction on <canvas> / <img> surfaces (safe try/catch).
 *   2. Closed tilted shard plates with sharp opposing Fresnel reflection bands &
 *      soft-light contrast modulation (zero black/gray fills — red stays red, blue stays blue).
 *   3. Double-walled tapered cleavage cracks with soda-lime float-glass thickness parallax.
 *   4. Authentic irregular Hertzian micro-spall impact cone + crushed-silica specks.
 *
 * Natural timing:
 *   - 0–150 ms:    Immediate impact cone + Frame-0 fracture stubs (no delay)
 *   - 150–650 ms:  Progressive propagation of cleavage cracks, forks, arcs, and shards
 *   - 650–1200 ms: Clearly visible fractured glass with subtle Fresnel angle shift
 *   - 1200–1950 ms: Smooth optical restoration back to pristine flat glass
 */
function renderLocalFracture(
  ctx: CanvasRenderingContext2D,
  plan: GlassFracturePlan,
  sourceEl: HTMLCanvasElement | HTMLImageElement | null,
  canvasWidth: number,
  canvasHeight: number,
  subOffsetX: number,
  subOffsetY: number,
  borderRadiusPx: number,
  elapsedMs: number,
  durationMs: number = GLASS_CRACK_DURATION_MS,
  profileIntensity: number = 1
): boolean {
  const effectiveDuration = Math.max(1500, Math.min(2000, durationMs));
  if (elapsedMs >= effectiveDuration) return false;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  const progress = Math.max(0, elapsedMs / effectiveDuration);
  const timeScale = effectiveDuration / GLASS_CRACK_TIMING_MS.total;
  const impactEnd = GLASS_CRACK_TIMING_MS.impactEnd * timeScale;
  const spreadEnd = GLASS_CRACK_TIMING_MS.spreadEnd * timeScale;
  const holdEnd = GLASS_CRACK_TIMING_MS.holdEnd * timeScale;
  const total = effectiveDuration;

  const baseFadeAlpha =
    elapsedMs <= holdEnd
      ? 1
      : 1 - easeInOutQuad((elapsedMs - holdEnd) / Math.max(1, total - holdEnd));
  const fadeAlpha = Math.max(0, Math.min(1, baseFadeAlpha * Math.max(0.8, Math.min(1.12, profileIntensity))));
  if (fadeAlpha <= 0.004) return true;

  // Optical displacement ramps in quickly during propagation and relaxes smoothly at restore
  const optStrength =
    elapsedMs <= impactEnd
      ? 0.6 + 0.4 * easeOutCubic(elapsedMs / impactEnd)
      : fadeAlpha;

  // Gentle ambient reflection shift during hold window (as if viewing angle slightly shifts)
  const angleShift =
    elapsedMs >= impactEnd && elapsedMs <= total
      ? Math.sin(((elapsedMs - impactEnd) / (total - impactEnd)) * Math.PI) * 0.14
      : 0;

  ctx.save();
  traceRoundedRectPath(
    ctx,
    subOffsetX,
    subOffsetY,
    plan.surfaceWidth,
    plan.surfaceHeight,
    borderRadiusPx
  );
  ctx.clip();
  ctx.translate(subOffsetX, subOffsetY);

  // ── 1 & 2. Tilted Glass Shard Plates: Real Pixel Refraction + Fresnel Sheen ──
  const canRefractLive =
    sourceEl !== null &&
    (sourceEl instanceof HTMLCanvasElement
      ? sourceEl.width > 0 && sourceEl.height > 0
      : sourceEl.complete && sourceEl.naturalWidth > 0);

  for (let i = 0; i < plan.facets.length; i++) {
    const facet = plan.facets[i];
    if (progress < facet.startAt || facet.points.length < 3) continue;
    const appear = Math.min(1, (progress - facet.startAt) / 0.075);
    const localFade = appear * fadeAlpha;
    if (localFade <= 0.008) continue;

    ctx.save();
    traceClosedPolygon(ctx, facet.points);
    ctx.clip();

    // 1. Real localized pixel refraction on live <canvas> (Dots & Boxes) & <img> surfaces
    if (canRefractLive && sourceEl) {
      const dx = facet.refractDx * optStrength;
      const dy = facet.refractDy * optStrength;
      const s = 1 + (facet.refractScale - 1) * optStrength;
      ctx.save();
      ctx.globalAlpha = Math.min(0.92, localFade * 0.92);
      ctx.translate(facet.cx + dx, facet.cy + dy);
      ctx.scale(s, s);
      ctx.translate(-facet.cx, -facet.cy);
      try {
        ctx.drawImage(sourceEl, 0, 0, plan.surfaceWidth, plan.surfaceHeight);
      } catch {
        // Ignore tainted canvas/CORS image blits safely — fall back cleanly to optical sheen
      }
      ctx.restore();
    }

    // Compute shard bounding extent along its Fresnel sheen angle
    let minX = facet.points[0].x;
    let maxX = minX;
    let minY = facet.points[0].y;
    let maxY = minY;
    for (let k = 1; k < facet.points.length; k++) {
      const px = facet.points[k].x;
      const py = facet.points[k].y;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    const span = Math.max(14, Math.hypot(maxX - minX, maxY - minY) * 0.65);
    const gAngle = facet.sheenAngle + angleShift * (facet.tiltX >= 0 ? 1 : -1);
    const gx = Math.cos(gAngle) * span;
    const gy = Math.sin(gAngle) * span;

    // 2a. Optical brightness/contrast shift preserving exact underlying hue (red stays red, blue stays blue!)
    const modAlpha = Math.min(0.14, facet.alpha) * localFade;
    if (modAlpha > 0.004) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle =
        facet.tint === 'ice'
          ? `rgba(216, 242, 248, ${(modAlpha * 1.45).toFixed(4)})`
          : facet.tint === 'warm'
            ? `rgba(255, 250, 236, ${(modAlpha * 1.35).toFixed(4)})`
            : `rgba(255, 255, 255, ${(modAlpha * 1.5).toFixed(4)})`;
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }

    // 2b. Directional Fresnel reflection ribbon abruptly clipped at the fracture boundary
    if (facet.reflectivity > 0.24) {
      const peakAlpha = Math.min(0.28, (0.06 + facet.reflectivity * 0.22) * localFade);
      const bandPos = Math.max(0.22, Math.min(0.78, 0.5 + angleShift * 0.9 * (i % 2 === 0 ? 1 : -1)));
      const bandHalf = Math.max(0.08, Math.min(0.32, facet.sheenSharpness));
      const grad = ctx.createLinearGradient(
        facet.cx - gx,
        facet.cy - gy,
        facet.cx + gx,
        facet.cy + gy
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(Math.max(0.02, bandPos - bandHalf), 'rgba(226, 246, 252, 0.015)');
      grad.addColorStop(bandPos, `rgba(255, 255, 255, ${peakAlpha.toFixed(4)})`);
      grad.addColorStop(Math.min(0.98, bandPos + bandHalf), 'rgba(255, 255, 255, 0.018)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.restore();

    // 2c. Razor-thin specular bevel rim ONLY on edges facing the virtual overhead studio light
    for (let e = 0; e < facet.points.length; e++) {
      const p0 = facet.points[e];
      const p1 = facet.points[(e + 1) % facet.points.length];
      const vx = p1.x - p0.x;
      const vy = p1.y - p0.y;
      const len = Math.hypot(vx, vy);
      if (len < 6) continue;
      const align = (-vy / len) * LIGHT_X + (vx / len) * LIGHT_Y;
      if (align <= 0.28) continue;
      const rimAlpha = Math.min(0.68, align * (0.28 + facet.reflectivity * 0.42) * localFade);
      if (rimAlpha <= 0.02) continue;
      ctx.strokeStyle = `rgba(255, 255, 255, ${rimAlpha.toFixed(4)})`;
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }

  // ── 3. Subtle Tight Optical Micro-Impact Flash (0–200 ms only — fingertip-sized) ──
  if (elapsedMs < 200) {
    const flashT = easeOutCubic(elapsedMs / 200);
    const flashAlpha = (1 - flashT) * 0.36 * fadeAlpha;
    if (flashAlpha > 0.01) {
      const r = 3.5 + flashT * Math.min(10, plan.maxRadius * 0.24);
      const grad = ctx.createRadialGradient(plan.originX, plan.originY, 0.3, plan.originX, plan.originY, r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.76, flashAlpha * 1.35).toFixed(4)})`);
      grad.addColorStop(0.45, `rgba(218, 244, 248, ${(flashAlpha * 0.42).toFixed(4)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(plan.originX, plan.originY, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Curved subtle lens caustics catching overhead studio light near the impact
  for (let i = 0; i < plan.caustics.length; i++) {
    const c = plan.caustics[i];
    const spreadGrow = Math.min(1, elapsedMs / spreadEnd);
    const cAlpha = c.alpha * fadeAlpha * (elapsedMs <= holdEnd ? 0.68 : 0.48);
    if (cAlpha <= 0.015) continue;
    ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.68, cAlpha).toFixed(4)})`;
    ctx.lineWidth = i === 0 ? 0.9 : 0.65;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius * (0.9 + spreadGrow * 0.16), c.startAngle, c.endAngle);
    ctx.stroke();
  }

  // ── 4. Double-Walled Tapered Cleavage Cracks (Real Pane Thickness Depth) ──
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const microFadeFactor =
    elapsedMs <= holdEnd
      ? 1
      : 1 - easeInOutQuad(Math.min(1, (elapsedMs - holdEnd) / Math.max(1, (total - holdEnd) * 0.86)));

  for (let i = 0; i < plan.segments.length; i++) {
    const seg = plan.segments[i];
    const isPrimary = seg.kind === 'primary';
    const isBridge = seg.kind === 'bridge';
    const isArc = seg.kind === 'arc';
    const isInner = seg.kind === 'inner-layer';
    const isTertiary = seg.kind === 'tertiary';

    // Guarantee immediate Frame-0 fracture stubs right at the impact point
    const instantStub = (isPrimary || isBridge) && seg.startAt <= 0.05;
    if (!instantStub && progress < seg.startAt) continue;

    const rawSpan = Math.max(0.05, seg.endAt - seg.startAt);
    const easedSpread = easeOutCubic(Math.max(0, (progress - seg.startAt) / rawSpan));
    const localT = instantStub ? Math.max(0.28, easedSpread) : easedSpread;
    if (localT <= 0.01) continue;

    const pts = samplePartialPoints(seg.points, isArc, localT);
    if (pts.length < 2) continue;

    const segFade = isTertiary ? microFadeFactor : fadeAlpha;
    const baseOpacity = isPrimary
      ? 0.98
      : isBridge
        ? 0.9
        : seg.kind === 'fork'
          ? 0.84
          : isArc
            ? 0.78
            : isInner
              ? 0.56
              : 0.64;
    const a = baseOpacity * segFade;
    if (a <= 0.008) continue;

    // Laminated inner-pane depth crack (double-glass thickness reflection)
    if (isInner) {
      ctx.strokeStyle = `rgba(184, 228, 234, ${(0.52 * a).toFixed(4)})`;
      strokeTaperedWall(ctx, pts, seg.width, seg.taperStart, seg.taperEnd, 0, 0);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.32 * a).toFixed(4)})`;
      strokeTaperedWall(ctx, pts, seg.width * 0.55, seg.taperStart, seg.taperEnd, 0.4, 0.35);
      continue;
    }

    // Parallax vector showing the back wall of the fracture through glass thickness
    const depthAmp =
      (isPrimary ? 0.58 : isBridge ? 0.48 : isArc ? 0.42 : isTertiary ? 0.24 : 0.34) *
      plan.thicknessPx *
      optStrength;
    const depthX = seg.cleavageNx * depthAmp;
    const depthY = seg.cleavageNy * depthAmp;

    // 4a. Internal glossy cleavage face ribbon between front & rear fracture walls
    if ((isPrimary || isBridge || isArc) && seg.lightFactor > 0.38) {
      const ribbonAlpha = Math.min(0.24, (seg.lightFactor - 0.25) * 0.26 * a);
      const ribbonColor =
        seg.prismTint < 0
          ? `rgba(196, 234, 238, ${ribbonAlpha.toFixed(4)})`
          : `rgba(255, 255, 255, ${ribbonAlpha.toFixed(4)})`;
      fillCleavageRibbon(ctx, pts, depthX, depthY, ribbonColor);
    }

    // 4b. Rear fracture wall — subtle soda-lime float-glass aqua edge + razor TIR hairline
    ctx.strokeStyle = `rgba(14, 28, 42, ${(0.24 * a * (0.45 + 0.55 * seg.lightFactor)).toFixed(4)})`;
    strokeTaperedWall(ctx, pts, Math.min(0.95, seg.width * 0.72), seg.taperStart, seg.taperEnd, depthX, depthY);

    ctx.strokeStyle =
      seg.prismTint < 0
        ? `rgba(182, 226, 232, ${(0.44 * a * (0.5 + 0.5 * seg.lightFactor)).toFixed(4)})`
        : `rgba(252, 244, 222, ${(0.32 * a * (0.5 + 0.5 * seg.lightFactor)).toFixed(4)})`;
    strokeTaperedWall(ctx, pts, Math.min(0.9, seg.width * 0.62), seg.taperStart, seg.taperEnd, depthX * 0.55, depthY * 0.55);

    // 4c. Front fracture wall — razor-thin total-internal-reflection glint weighted by studio light
    const specAlpha = Math.min(0.94, (0.34 + 0.64 * seg.lightFactor) * a);
    ctx.strokeStyle = `rgba(255, 255, 255, ${specAlpha.toFixed(4)})`;
    strokeTaperedWall(ctx, pts, Math.min(1.15, seg.width * 0.66), seg.taperStart, seg.taperEnd, 0, 0);
  }

  // ── 5. Authentic Irregular Hertzian Micro-Spall Impact Cone (Zero fake '+' star!) ──
  const cone = plan.impactCone;
  if (cone.outerPoints.length >= 3) {
    ctx.save();
    traceClosedPolygon(ctx, cone.outerPoints);
    ctx.fillStyle = `rgba(220, 242, 246, ${(0.1 * fadeAlpha).toFixed(4)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.64 * fadeAlpha).toFixed(4)})`;
    ctx.lineWidth = 0.68;
    ctx.stroke();
    ctx.restore();
  }
  if (cone.innerPoints.length >= 3) {
    ctx.save();
    traceClosedPolygon(ctx, cone.innerPoints);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.14 * fadeAlpha).toFixed(4)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(14, 28, 42, ${(0.22 * fadeAlpha).toFixed(4)})`;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.88 * fadeAlpha).toFixed(4)})`;
    ctx.lineWidth = 0.52;
    ctx.translate(0.35, 0.35);
    ctx.stroke();
    ctx.restore();
  }

  // Fine crushed-silica micro-glints clustered tightly inside the impact cone
  for (let i = 0; i < cone.specks.length; i++) {
    const sp = cone.specks[i];
    ctx.fillStyle = `rgba(255, 255, 255, ${(sp.alpha * fadeAlpha).toFixed(4)})`;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Secondary micro-impact nuclei for multi-origin fractures
  for (let i = 0; i < plan.extraOrigins.length; i++) {
    const eo = plan.extraOrigins[i];
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.68 * fadeAlpha).toFixed(4)})`;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.arc(eo.x, eo.y, 1.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.8 * fadeAlpha).toFixed(4)})`;
    ctx.beginPath();
    ctx.arc(eo.x, eo.y, 0.65, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return true;
}

/**
 * Pooled element-attached Canvas slot — reused across taps so zero DOM nodes
 * are allocated/garbage-collected repeatedly during gameplay.
 */
interface PooledCrackSlot {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  host: HTMLElement | null;
  sourceEl: HTMLCanvasElement | HTMLImageElement | null;
  addedAnchor: boolean;
  plan: GlassFracturePlan | null;
  canvasWidth: number;
  canvasHeight: number;
  subOffsetX: number;
  subOffsetY: number;
  borderRadiusPx: number;
  startedAt: number;
  durationMs: number;
  profileIntensity: number;
}

/**
 * Standalone React hook kept for isolated components & unit tests.
 */
export function useGlassCrack(enabled = true) {
  const [crack, setCrack] = useState<ActiveGlassCrack | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      clearTimer();
      setCrack(null);
    }
    return clearTimer;
  }, [clearTimer, enabled]);

  const triggerGlassCrack = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!enabled || prefersReducedMotion()) return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      seqRef.current += 1;
      const seed = (seqRef.current * 2654435761) ^ Date.now() ^ Math.round(e.clientX * 13 + e.clientY * 29);
      const next = createGlassCrack(e.clientX, e.clientY, rect, seed);
      if (!soundEngine.isUnlocked()) {
        soundEngine.unlock();
      }
      soundEngine.playGlassCrack();
      setCrack(next);
      clearTimer();
      timerRef.current = window.setTimeout(() => {
        setCrack((cur) => (cur && cur.key === next.key ? null : cur));
        timerRef.current = null;
      }, GLASS_CRACK_DURATION_MS);
    },
    [clearTimer, enabled]
  );

  return { crack, triggerGlassCrack };
}

interface GlassCrackLayerProps {
  crack: ActiveGlassCrack | null;
}

/** Standalone SVG renderer kept for unit tests and isolated glass components */
export const GlassCrackLayer = memo(function GlassCrackLayer({ crack }: GlassCrackLayerProps) {
  if (!crack) return null;
  const plan =
    crack.plan ??
    GLASS_CRACK_PATTERNS[crack.patternIndex % GLASS_CRACK_PATTERNS.length];
  const gradId = `gc-glint-${crack.key}`;

  return (
    <span
      aria-hidden="true"
      data-glass-crack="active"
      data-glass-zone={plan.zone}
      data-glass-style={plan.style}
      data-glass-signature={plan.signature}
      className="glass-crack-layer pointer-events-none select-none"
    >
      <svg
        key={crack.key}
        viewBox={`0 0 ${plan.surfaceWidth} ${plan.surfaceHeight}`}
        width="100%"
        height="100%"
        fill="none"
        className="glass-crack-svg inset-0"
      >
        <defs>
          <radialGradient id={gradId} cx={plan.originX} cy={plan.originY} r="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
            <stop offset="45%" stopColor="#DAF4F8" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {plan.facets.map((facet, idx) => (
          <polygon
            key={`facet-${idx}`}
            points={facet.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            fill={facet.tint === 'ice' ? '#D6F2F6' : facet.tint === 'warm' ? '#FFF8E6' : '#FFFFFF'}
            fillOpacity={Math.min(0.14, facet.alpha)}
            stroke="rgba(255, 255, 255, 0.34)"
            strokeWidth="0.55"
            className="glass-crack-facet"
          />
        ))}

        <circle cx={plan.originX} cy={plan.originY} r="16" fill={`url(#${gradId})`} className="glass-crack-glint" />

        {plan.segments.map((seg, idx) => (
          <path
            key={`edge-${idx}`}
            d={pointsToSvgPath(seg.points, seg.kind)}
            pathLength="100"
            stroke={seg.kind === 'inner-layer' ? 'rgba(184, 228, 234, 0.5)' : 'rgba(14, 28, 42, 0.22)'}
            strokeWidth={Math.min(0.95, seg.width * 0.72)}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="glass-crack-line"
            style={{ animationDelay: `${Math.round(seg.startAt * GLASS_CRACK_DURATION_MS)}ms` }}
          />
        ))}

        <g transform="translate(0.55, 0.45)">
          {plan.segments
            .filter((seg) => seg.kind !== 'inner-layer')
            .map((seg, idx) => (
              <path
                key={`gleam-${idx}`}
                d={pointsToSvgPath(seg.points, seg.kind)}
                pathLength="100"
                stroke="rgba(255, 255, 255, 0.92)"
                strokeWidth={Math.min(1.1, Math.max(0.42, seg.width * 0.64))}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="glass-crack-line"
                style={{ animationDelay: `${Math.round(seg.startAt * GLASS_CRACK_DURATION_MS) + 12}ms` }}
              />
            ))}
        </g>

        {plan.impactCone.outerPoints.length >= 3 && (
          <polygon
            points={plan.impactCone.outerPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            fill="rgba(220, 242, 246, 0.1)"
            stroke="rgba(255, 255, 255, 0.65)"
            strokeWidth="0.65"
            className="glass-crack-glint"
          />
        )}
        {plan.impactCone.innerPoints.length >= 3 && (
          <polygon
            points={plan.impactCone.innerPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            fill="rgba(255, 255, 255, 0.14)"
            stroke="rgba(255, 255, 255, 0.88)"
            strokeWidth="0.55"
            className="glass-crack-glint"
          />
        )}
        {plan.impactCone.specks.map((sp, idx) => (
          <circle
            key={`speck-${idx}`}
            cx={sp.x}
            cy={sp.y}
            r={sp.r}
            fill="#FFFFFF"
            fillOpacity={sp.alpha}
            className="glass-crack-glint"
          />
        ))}
      </svg>
    </span>
  );
});

interface GlobalGlassCrackOverlayProps {
  enabled?: boolean;
}

/**
 * Element-Attached Pooled Local Canvas Fracture Controller.
 *
 * Key architectural fix for scroll lag & detached cracks:
 *   Instead of drawing onto a full-screen `position: fixed` canvas that chases
 *   `window.scrollY` a frame late (and completely breaks on nested `overflow-y-auto`
 *   containers!), each fracture renders on a tiny pooled `<canvas>` attached directly
 *   INSIDE the touched glass element (`position: absolute; inset: 0;`).
 *
 *   Result: Chromium's GPU compositor moves the crack WITH the element on the exact
 *   same hardware frame during main-page scrolling, nested scrolling, fling momentum,
 *   and CSS transforms — 0 px drift, 0 frame lag, and ~95% fewer pixels cleared per frame.
 */
export const GlobalGlassCrackOverlay = memo(function GlobalGlassCrackOverlay({
  enabled = true,
}: GlobalGlassCrackOverlayProps) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') return;

    const idlePool: PooledCrackSlot[] = [];
    const activeSlots: PooledCrackSlot[] = [];
    const anchorRefCounts = new Map<HTMLElement, number>();
    let rafId: number | null = null;
    let seq = 0;
    let lastStyle: GlassFractureStyle | null = null;
    let lastSignature = '';
    let lastTouchStartAt = -999;
    let lastTriggerAt = -999;
    let lastTriggerX = -999;
    let lastTriggerY = -999;
    let lastMoveX = 0;
    let lastMoveY = 0;
    let lastMoveAt = -999;

    const createSlot = (): PooledCrackSlot | null => {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.setAttribute('data-glass-crack', 'active');
      canvas.className = 'glass-crack-attached-canvas';
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return null;
      return {
        canvas,
        ctx,
        host: null,
        sourceEl: null,
        addedAnchor: false,
        plan: null,
        canvasWidth: 1,
        canvasHeight: 1,
        subOffsetX: 0,
        subOffsetY: 0,
        borderRadiusPx: 0,
        startedAt: 0,
        durationMs: GLASS_CRACK_DURATION_MS,
        profileIntensity: 1,
      };
    };

    const releaseSlot = (slot: PooledCrackSlot) => {
      slot.ctx.clearRect(0, 0, slot.canvasWidth, slot.canvasHeight);
      if (slot.canvas.parentNode) {
        slot.canvas.parentNode.removeChild(slot.canvas);
      }
      if (slot.host && slot.addedAnchor) {
        const count = (anchorRefCounts.get(slot.host) ?? 1) - 1;
        if (count <= 0) {
          anchorRefCounts.delete(slot.host);
          slot.host.removeAttribute('data-gc-anchor');
        } else {
          anchorRefCounts.set(slot.host, count);
        }
      }
      slot.host = null;
      slot.sourceEl = null;
      slot.addedAnchor = false;
      slot.plan = null;
      idlePool.push(slot);
    };

    const drawLoop = (nowMs: number) => {
      for (let i = activeSlots.length - 1; i >= 0; i--) {
        const slot = activeSlots[i];
        if (!slot.plan || !slot.host || !slot.host.isConnected) {
          activeSlots.splice(i, 1);
          releaseSlot(slot);
          continue;
        }
        const liveSource = slot.sourceEl && slot.sourceEl.isConnected ? slot.sourceEl : null;
        const alive = renderLocalFracture(
          slot.ctx,
          slot.plan,
          liveSource,
          slot.canvasWidth,
          slot.canvasHeight,
          slot.subOffsetX,
          slot.subOffsetY,
          slot.borderRadiusPx,
          nowMs - slot.startedAt,
          slot.durationMs,
          slot.profileIntensity
        );
        if (!alive) {
          activeSlots.splice(i, 1);
          releaseSlot(slot);
        }
      }

      if (activeSlots.length > 0) {
        rafId = window.requestAnimationFrame(drawLoop);
      } else {
        rafId = null;
      }
    };

    const spawnAt = (target: EventTarget | null, clientX: number, clientY: number) => {
      if (prefersReducedMotion() || isAnimationSystemPaused()) return;
      const nowPerf = performance.now();

      // Deduplicate closely overlapping touchstart/pointerdown or accidental double fires
      if (
        nowPerf - lastTriggerAt < 48 &&
        Math.hypot(clientX - lastTriggerX, clientY - lastTriggerY) < 14
      ) {
        return;
      }

      const surface = findEligibleGlassSurface(target);
      if (!surface) return;

      const isVoid = VOID_TAGS.has(surface.tagName.toUpperCase());
      const host = isVoid ? surface.parentElement : surface;
      if (!host) return;

      const surfaceRect = surface.getBoundingClientRect();
      if (surfaceRect.width < 12 || surfaceRect.height < 12) return;
      const hostRect = isVoid ? host.getBoundingClientRect() : surfaceRect;
      if (hostRect.width < 12 || hostRect.height < 12) return;

      // Record dedupe timestamp and trigger prewarmed micro-crack sound IMMEDIATELY
      // on the gesture before fracture math, style reads, canvas sizing, or DOM append.
      lastTriggerAt = nowPerf;
      lastTriggerX = clientX;
      lastTriggerY = clientY;
      if (!soundEngine.isUnlocked()) {
        soundEngine.unlock();
      }
      soundEngine.playGlassCrack();

      const subOffsetX = isVoid ? surfaceRect.left - hostRect.left : 0;
      const subOffsetY = isVoid ? surfaceRect.top - hostRect.top : 0;

      const localX = Math.max(0, Math.min(surfaceRect.width, clientX - surfaceRect.left));
      const localY = Math.max(0, Math.min(surfaceRect.height, clientY - surfaceRect.top));

      let dirX = 0;
      let dirY = 0;
      if (nowPerf - lastMoveAt < 180) {
        const dx = clientX - lastMoveX;
        const dy = clientY - lastMoveY;
        const len = Math.hypot(dx, dy);
        if (len > 4) {
          dirX = dx / len;
          dirY = dy / len;
        }
      }

      const rawRadius =
        typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(surface).borderRadius
          : '0px';
      const borderRadiusPx = parsePixelRadius(rawRadius, surfaceRect.width, surfaceRect.height);

      const profile: GlassComponentProfile = resolveGlassComponentProfile(
        surface.getAttribute('data-glass-profile'),
        surfaceRect.width,
        surfaceRect.height
      );

      // Generate unique varied fracture plan (never repeats the previous style back-to-back)
      seq += 1;
      let seed =
        ((seq * 2654435761) ^
          Math.floor(Date.now()) ^
          Math.round(clientX * 19 + clientY * 37)) >>>
        0;
      let plan = generateGlassFracturePlan({
        localX,
        localY,
        width: surfaceRect.width,
        height: surfaceRect.height,
        dirX,
        dirY,
        seed,
        avoidStyle: lastStyle,
      });
      if (plan.signature === lastSignature) {
        seed = (seed + 7919) >>> 0;
        plan = generateGlassFracturePlan({
          localX,
          localY,
          width: surfaceRect.width,
          height: surfaceRect.height,
          dirX,
          dirY,
          seed,
          avoidStyle: lastStyle,
        });
      }
      // Apply subtle per-component reach/intensity scaling while keeping micro-crack ceiling <= 68 px
      if (profile.reachScale !== 1 && plan.maxRadius > 0) {
        const cappedScale = Math.min(profile.reachScale, 68 / plan.maxRadius);
        const cx = plan.originX;
        const cy = plan.originY;
        const scalePt = (p: GlassFracturePoint): GlassFracturePoint => ({
          x: cx + (p.x - cx) * cappedScale,
          y: cy + (p.y - cy) * cappedScale,
        });
        plan = {
          ...plan,
          maxRadius: Math.max(10, Math.min(68, plan.maxRadius * cappedScale)),
          segments: plan.segments.map((seg) => ({ ...seg, points: seg.points.map(scalePt) })),
          facets: plan.facets.map((f) => ({
            ...f,
            points: f.points.map(scalePt),
            cx: cx + (f.cx - cx) * cappedScale,
            cy: cy + (f.cy - cy) * cappedScale,
          })),
        };
      }
      lastStyle = plan.style;
      lastSignature = plan.signature;
      lastTriggerAt = nowPerf;
      lastTriggerX = clientX;
      lastTriggerY = clientY;

      // Acquire pooled slot (reclaim oldest active slot cleanly if pool is full)
      let slot = idlePool.pop() ?? null;
      if (!slot && activeSlots.length >= MAX_SIMULTANEOUS_GLASS_CRACKS) {
        const oldest = activeSlots.shift();
        if (oldest) {
          releaseSlot(oldest);
          slot = idlePool.pop() ?? null;
        }
      }
      if (!slot) {
        slot = createSlot();
      }
      if (!slot) return;

      // Size canvas strictly to the touched host element (saves ~95% GPU fill vs full screen!)
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(1, Math.round(hostRect.width));
      const cssH = Math.max(1, Math.round(hostRect.height));
      const pxW = Math.max(1, Math.round(cssW * dpr));
      const pxH = Math.max(1, Math.round(cssH * dpr));
      if (slot.canvas.width !== pxW || slot.canvas.height !== pxH) {
        slot.canvas.width = pxW;
        slot.canvas.height = pxH;
      }
      slot.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Ensure positioning context on host without altering absolute/fixed/sticky/relative nodes
      const hostPos = window.getComputedStyle(host).position;
      let addedAnchor = false;
      if (hostPos === 'static') {
        host.setAttribute('data-gc-anchor', 'true');
        anchorRefCounts.set(host, (anchorRefCounts.get(host) ?? 0) + 1);
        addedAnchor = true;
      } else if (anchorRefCounts.has(host)) {
        anchorRefCounts.set(host, (anchorRefCounts.get(host) ?? 0) + 1);
        addedAnchor = true;
      }

      const sourceEl =
        surface instanceof HTMLCanvasElement || surface instanceof HTMLImageElement
          ? surface
          : null;
      slot.host = host;
      slot.sourceEl = sourceEl;
      slot.addedAnchor = addedAnchor;
      slot.plan = plan;
      slot.canvasWidth = cssW;
      slot.canvasHeight = cssH;
      slot.subOffsetX = subOffsetX;
      slot.subOffsetY = subOffsetY;
      slot.borderRadiusPx = borderRadiusPx;
      slot.startedAt = nowPerf;
      slot.durationMs = profile.durationMs;
      slot.profileIntensity = profile.intensity;
      slot.canvas.setAttribute('data-glass-style', plan.style);
      slot.canvas.setAttribute('data-glass-zone', plan.zone);
      slot.canvas.setAttribute('data-glass-profile', profile.id);
      slot.canvas.setAttribute('data-glass-edge', profile.edgeTreatment);

      host.appendChild(slot.canvas);
      activeSlots.push(slot);

      // Frame-0 synchronous paint: zero delay before the initial impact & cleavage stubs appear!
      renderLocalFracture(
        slot.ctx,
        plan,
        sourceEl,
        cssW,
        cssH,
        subOffsetX,
        subOffsetY,
        borderRadiusPx,
        0,
        profile.durationMs,
        profile.intensity
      );

      if (rafId === null) {
        rafId = window.requestAnimationFrame(drawLoop);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      const touch = e.changedTouches?.[0];
      if (!touch) return;
      lastTouchStartAt = performance.now();
      spawnAt(e.target, touch.clientX, touch.clientY);
    };

    const handlePointerMove = (e: globalThis.PointerEvent) => {
      lastMoveX = e.clientX;
      lastMoveY = e.clientY;
      lastMoveAt = performance.now();
    };

    const handlePointerDown = (e: globalThis.PointerEvent) => {
      if (e.button > 0) return;
      // On Android touch devices, touchstart already fired frame-0 synchronously
      if (e.pointerType === 'touch' || performance.now() - lastTouchStartAt < 180) return;
      spawnAt(e.target, e.clientX, e.clientY);
    };

    const unsubscribePause = subscribeAnimationPaused((paused) => {
      if (!paused) return;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      while (activeSlots.length > 0) {
        const slot = activeSlots.pop();
        if (slot) releaseSlot(slot);
      }
    });

    document.addEventListener('touchstart', handleTouchStart, { passive: true, capture: true });
    document.addEventListener('pointermove', handlePointerMove, { passive: true, capture: true });
    document.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });

    return () => {
      unsubscribePause();
      document.removeEventListener('touchstart', handleTouchStart, { capture: true });
      document.removeEventListener('pointermove', handlePointerMove, { capture: true });
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      while (activeSlots.length > 0) {
        const slot = activeSlots.pop();
        if (slot) {
          releaseSlot(slot);
        }
      }
      for (const slot of idlePool) {
        slot.canvas.width = 0;
        slot.canvas.height = 0;
      }
      idlePool.length = 0;
      for (const host of anchorRefCounts.keys()) {
        host.removeAttribute('data-gc-anchor');
      }
      anchorRefCounts.clear();
    };
  }, [enabled]);

  return null;
});
