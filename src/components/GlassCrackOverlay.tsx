import { memo, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { soundEngine } from '../utils/sound.ts';
import {
  generateGlassFracturePlan,
  traceRoundedRectPath,
  type GlassFracturePlan,
  type GlassFracturePoint,
  type GlassFractureStyle,
} from '../utils/glassFractureEngine.ts';

export const GLASS_CRACK_DURATION_MS = 740;
export const MAX_SIMULTANEOUS_GLASS_CRACKS = 4;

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

const GLASS_TARGET_SELECTOR = [
  'button:not(:disabled)',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]',
  'a[href]',
  'summary',
  '.glass-game-card',
  '.paper-card',
  '.paper-card-soft',
  '.glass-surface',
  '[data-glass-interactive="true"]',
  'canvas',
].join(', ');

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
  if (!(target instanceof Element)) return null;
  if (target.closest('[data-glass-crack-ignore="true"]')) return null;
  const matched = target.closest(GLASS_TARGET_SELECTOR);
  if (!(matched instanceof HTMLElement)) return null;
  if (matched instanceof HTMLButtonElement && matched.disabled) return null;
  if (matched.getAttribute('aria-disabled') === 'true') return null;
  return matched;
}

/**
 * Progressive polyline or exact quadratic Bezier (de Casteljau) stroke helper.
 */
function strokePartialPath(
  ctx: CanvasRenderingContext2D,
  points: GlassFracturePoint[],
  isArc: boolean,
  progress: number,
  offsetX: number,
  offsetY: number
): void {
  if (points.length < 2 || progress <= 0.01) return;

  ctx.beginPath();
  if (isArc && points.length === 3) {
    const [p0, p1, p2] = points;
    const t = Math.min(1, progress);
    const q0x = p0.x + (p1.x - p0.x) * t;
    const q0y = p0.y + (p1.y - p0.y) * t;
    const q1x = p1.x + (p2.x - p1.x) * t;
    const q1y = p1.y + (p2.y - p1.y) * t;
    const endX = q0x + (q1x - q0x) * t;
    const endY = q0y + (q1y - q0y) * t;
    ctx.moveTo(p0.x + offsetX, p0.y + offsetY);
    ctx.quadraticCurveTo(q0x + offsetX, q0y + offsetY, endX + offsetX, endY + offsetY);
    ctx.stroke();
    return;
  }

  const totalSegs = points.length - 1;
  const scaled = Math.min(totalSegs, totalSegs * progress);
  const fullSegs = Math.floor(scaled);
  const frac = scaled - fullSegs;

  ctx.moveTo(points[0].x + offsetX, points[0].y + offsetY);
  for (let i = 1; i <= fullSegs; i++) {
    ctx.lineTo(points[i].x + offsetX, points[i].y + offsetY);
  }
  if (frac > 0 && fullSegs < totalSegs) {
    const a = points[fullSegs];
    const b = points[fullSegs + 1];
    ctx.lineTo(a.x + (b.x - a.x) * frac + offsetX, a.y + (b.y - a.y) * frac + offsetY);
  }
  ctx.stroke();
}

/**
 * Renders one realistic, completely transparent glass fracture inside a local
 * element-attached canvas. Because the canvas lives inside the element itself,
 * Chromium's GPU compositor moves it pixel-locked with the element on every scroll frame.
 */
function renderLocalFracture(
  ctx: CanvasRenderingContext2D,
  plan: GlassFracturePlan,
  canvasWidth: number,
  canvasHeight: number,
  subOffsetX: number,
  subOffsetY: number,
  borderRadiusPx: number,
  elapsedMs: number
): boolean {
  if (elapsedMs >= GLASS_CRACK_DURATION_MS) return false;

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  const progress = Math.max(0, elapsedMs / GLASS_CRACK_DURATION_MS);
  const fadeAlpha =
    progress < 0.50 ? 1 : 1 - easeInOutQuad((progress - 0.50) / 0.50);
  if (fadeAlpha <= 0.005) return true;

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

  // 1. Strictly ultra-transparent crystalline shard facets (real background stays >91% crisp)
  for (let i = 0; i < plan.facets.length; i++) {
    const facet = plan.facets[i];
    if (progress < facet.startAt) continue;
    const appear = Math.min(1, (progress - facet.startAt) / 0.14);
    const alpha = facet.alpha * appear * fadeAlpha;
    if (alpha <= 0.003) continue;
    ctx.beginPath();
    ctx.moveTo(facet.points[0].x, facet.points[0].y);
    for (let k = 1; k < facet.points.length; k++) {
      ctx.lineTo(facet.points[k].x, facet.points[k].y);
    }
    ctx.closePath();
    if (facet.tint === 'ice') ctx.fillStyle = `rgba(214, 242, 255, ${alpha.toFixed(4)})`;
    else if (facet.tint === 'warm') ctx.fillStyle = `rgba(255, 247, 224, ${alpha.toFixed(4)})`;
    else ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(4)})`;
    ctx.fill();
  }

  // 2. Impact flash + expanding thin elastic refraction ripple at exact origin(s)
  const flashT = Math.min(1, progress / 0.38);
  const flashAlpha = (1 - easeOutCubic(flashT)) * 0.54 * fadeAlpha;
  if (flashAlpha > 0.01) {
    const r = 9 + easeOutCubic(flashT) * Math.min(34, plan.maxRadius * 0.34);
    const grad = ctx.createRadialGradient(plan.originX, plan.originY, 0.5, plan.originX, plan.originY, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${(flashAlpha * 1.15).toFixed(4)})`);
    grad.addColorStop(0.36, `rgba(224, 242, 254, ${(flashAlpha * 0.54).toFixed(4)})`);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(plan.originX, plan.originY, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const rippleT = Math.min(1, progress / 0.56);
  const rippleAlpha = (1 - easeOutCubic(rippleT)) * 0.48 * fadeAlpha;
  if (rippleAlpha > 0.01) {
    const rippleR = 5 + easeOutCubic(rippleT) * Math.min(54, plan.maxRadius * 0.56);
    ctx.strokeStyle = `rgba(255, 255, 255, ${rippleAlpha.toFixed(4)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(plan.originX, plan.originY, rippleR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 3. Subtle localized curved lens caustics catching overhead light
  for (let i = 0; i < plan.caustics.length; i++) {
    const c = plan.caustics[i];
    const cAlpha = c.alpha * fadeAlpha * (1 - progress * 0.55);
    if (cAlpha <= 0.01) continue;
    ctx.strokeStyle = `rgba(255, 255, 255, ${cAlpha.toFixed(4)})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius * (0.85 + progress * 0.35), c.startAngle, c.endAngle);
    ctx.stroke();
  }

  // 4. Multi-layer transparent cut-glass fracture lines
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < plan.segments.length; i++) {
    const seg = plan.segments[i];
    if (progress < seg.startAt) continue;
    const localT = easeOutCubic((progress - seg.startAt) / Math.max(0.08, seg.endAt - seg.startAt));
    const isArc = seg.kind === 'arc';
    const isInner = seg.kind === 'inner-layer';
    const baseOpacity =
      seg.kind === 'primary'
        ? 0.95
        : seg.kind === 'bridge'
          ? 0.84
          : seg.kind === 'fork'
            ? 0.78
            : seg.kind === 'arc'
              ? 0.7
              : isInner
                ? 0.44
                : 0.58;
    const a = baseOpacity * fadeAlpha;

    if (isInner) {
      // Soft laminated inner-pane depth reflection
      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.56 * a).toFixed(4)})`;
      ctx.lineWidth = seg.width;
      strokePartialPath(ctx, seg.points, false, localT, 0, 0);
      continue;
    }

    // 4a. Whisper-thin optical bevel shadow (<= 0.14 alpha — NEVER black/gray patches!)
    ctx.strokeStyle = `rgba(15, 23, 42, ${(0.14 * a).toFixed(4)})`;
    ctx.lineWidth = seg.width;
    strokePartialPath(ctx, seg.points, isArc, localT, -0.45, -0.4);

    // 4b. Prismatic refraction tint offset (cool ice / warm diamond edge dispersion)
    const prismAlpha = (0.34 + 0.38 * seg.lightFactor) * a;
    ctx.strokeStyle =
      seg.prismTint < 0
        ? `rgba(186, 230, 253, ${prismAlpha.toFixed(4)})`
        : `rgba(254, 243, 199, ${(prismAlpha * 0.84).toFixed(4)})`;
    ctx.lineWidth = Math.max(0.4, seg.width * 0.72);
    strokePartialPath(ctx, seg.points, isArc, localT, -0.7, -0.55);

    // 4c. Crisp overhead-light-weighted white specular ridge
    const specAlpha = Math.min(0.96, (0.56 + 0.44 * seg.lightFactor) * a);
    ctx.strokeStyle = `rgba(255, 255, 255, ${specAlpha.toFixed(4)})`;
    ctx.lineWidth = Math.max(0.44, seg.width * 0.82);
    strokePartialPath(ctx, seg.points, isArc, localT, 0.65, 0.55);
  }

  // 5. Crisp pinpoint glints at primary & secondary micro-impact nuclei
  if (fadeAlpha > 0.08) {
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.94 * fadeAlpha).toFixed(4)})`;
    ctx.beginPath();
    ctx.arc(plan.originX, plan.originY, 1.55, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < plan.extraOrigins.length; i++) {
      const eo = plan.extraOrigins[i];
      ctx.beginPath();
      ctx.arc(eo.x, eo.y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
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
  addedAnchor: boolean;
  plan: GlassFracturePlan | null;
  canvasWidth: number;
  canvasHeight: number;
  subOffsetX: number;
  subOffsetY: number;
  borderRadiusPx: number;
  startedAt: number;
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
      setCrack(next);
      soundEngine.playCrystalTinkle();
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
          <radialGradient id={gradId} cx={plan.originX} cy={plan.originY} r="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="35%" stopColor="#E0F2FE" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {plan.facets.map((facet, idx) => (
          <polygon
            key={`facet-${idx}`}
            points={facet.points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
            fill={facet.tint === 'ice' ? '#D6F2FF' : facet.tint === 'warm' ? '#FFF7E0' : '#FFFFFF'}
            fillOpacity={facet.alpha}
            className="glass-crack-facet"
          />
        ))}

        <circle cx={plan.originX} cy={plan.originY} r="26" fill={`url(#${gradId})`} className="glass-crack-glint" />
        <circle
          cx={plan.originX}
          cy={plan.originY}
          r="14"
          fill="none"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth="1"
          className="glass-crack-ripple"
        />

        {plan.segments.map((seg, idx) => (
          <path
            key={`edge-${idx}`}
            d={pointsToSvgPath(seg.points, seg.kind)}
            pathLength="100"
            stroke={seg.kind === 'inner-layer' ? 'rgba(186, 230, 253, 0.36)' : 'rgba(15, 23, 42, 0.14)'}
            strokeWidth={seg.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="glass-crack-line"
            style={{ animationDelay: `${Math.round(seg.startAt * 180)}ms` }}
          />
        ))}

        <g transform="translate(0.65, 0.55)">
          {plan.segments
            .filter((seg) => seg.kind !== 'inner-layer')
            .map((seg, idx) => (
              <path
                key={`gleam-${idx}`}
                d={pointsToSvgPath(seg.points, seg.kind)}
                pathLength="100"
                stroke="rgba(255, 255, 255, 0.92)"
                strokeWidth={Math.max(0.45, seg.width * 0.8)}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="glass-crack-line"
                style={{ animationDelay: `${Math.round(seg.startAt * 180) + 10}ms` }}
              />
            ))}
        </g>

        <circle cx={plan.originX} cy={plan.originY} r="1.5" fill="#FFFFFF" className="glass-crack-glint" />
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
        addedAnchor: false,
        plan: null,
        canvasWidth: 1,
        canvasHeight: 1,
        subOffsetX: 0,
        subOffsetY: 0,
        borderRadiusPx: 0,
        startedAt: 0,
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
        const alive = renderLocalFracture(
          slot.ctx,
          slot.plan,
          slot.canvasWidth,
          slot.canvasHeight,
          slot.subOffsetX,
          slot.subOffsetY,
          slot.borderRadiusPx,
          nowMs - slot.startedAt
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
      if (prefersReducedMotion()) return;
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

      slot.host = host;
      slot.addedAnchor = addedAnchor;
      slot.plan = plan;
      slot.canvasWidth = cssW;
      slot.canvasHeight = cssH;
      slot.subOffsetX = subOffsetX;
      slot.subOffsetY = subOffsetY;
      slot.borderRadiusPx = borderRadiusPx;
      slot.startedAt = nowPerf;
      slot.canvas.setAttribute('data-glass-style', plan.style);
      slot.canvas.setAttribute('data-glass-zone', plan.zone);

      host.appendChild(slot.canvas);
      activeSlots.push(slot);

      soundEngine.playCrystalTinkle();
      // Frame-0 synchronous paint: zero delay before the initial fracture appears!
      renderLocalFracture(
        slot.ctx,
        plan,
        cssW,
        cssH,
        subOffsetX,
        subOffsetY,
        borderRadiusPx,
        0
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

    document.addEventListener('touchstart', handleTouchStart, { passive: true, capture: true });
    document.addEventListener('pointermove', handlePointerMove, { passive: true, capture: true });
    document.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });

    return () => {
      document.removeEventListener('touchstart', handleTouchStart, { capture: true });
      document.removeEventListener('pointermove', handlePointerMove, { capture: true });
      document.removeEventListener('pointerdown', handlePointerDown, { capture: true });
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      while (activeSlots.length > 0) {
        const slot = activeSlots.pop();
        if (slot) releaseSlot(slot);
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
