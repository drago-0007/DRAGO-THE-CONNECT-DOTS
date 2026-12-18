export interface GridMetrics {
  displayCols: number;
  displayRows: number;
  rotated: boolean;
  originX: number;
  originY: number;
  step: number;
  dotHitRadius: number;
  lineWidth: number;
  dotRadius: number;
}

export interface DisplayDot {
  dr: number;
  dc: number;
}

export interface CanonicalEdge {
  type: 'h' | 'v';
  index: number;
}

/**
 * Calculates maximum-size board layout metrics for a container, automatically
 * rotating rectangular boards (10x5 or 20x10) into vertical orientation on portrait screens
 * so the playable grid fills the available viewport without distortion.
 */
export function computeGridMetrics(
  canonicalCols: number,
  canonicalRows: number,
  containerWidth: number,
  containerHeight: number
): GridMetrics {
  const safeW = Math.max(120, containerWidth);
  const safeH = Math.max(120, containerHeight);

  // Rotate rectangular boards on portrait viewports to maximize dot spacing and touch area
  const rotated = canonicalCols > canonicalRows && safeH > safeW * 1.05;
  const displayCols = rotated ? canonicalRows : canonicalCols;
  const displayRows = rotated ? canonicalCols : canonicalRows;

  // Compact edge padding scaled to screen & grid density
  const padX = Math.max(18, Math.min(34, safeW * 0.045));
  const padY = Math.max(18, Math.min(34, safeH * 0.045));

  const availW = Math.max(60, safeW - padX * 2);
  const availH = Math.max(60, safeH - padY * 2);

  const step = Math.min(availW / (displayCols - 1), availH / (displayRows - 1));
  const boardW = step * (displayCols - 1);
  const boardH = step * (displayRows - 1);

  const originX = (safeW - boardW) / 2;
  const originY = (safeH - boardH) / 2;

  const dotRadius = Math.max(3.2, Math.min(7.5, step * 0.145));
  const lineWidth = Math.max(2.4, Math.min(5.6, step * 0.125));
  // Generous touch target calibrated to dot spacing, capped below half step to avoid overlap
  const dotHitRadius = Math.min(step * 0.46, Math.max(16, step * 0.42));

  return {
    displayCols,
    displayRows,
    rotated,
    originX,
    originY,
    step,
    dotHitRadius,
    lineWidth,
    dotRadius,
  };
}

export function displayDotToCanvasPoint(
  dot: DisplayDot,
  metrics: GridMetrics
): { x: number; y: number } {
  return {
    x: metrics.originX + dot.dc * metrics.step,
    y: metrics.originY + dot.dr * metrics.step,
  };
}

/**
 * Converts two orthogonal adjacent display dots into a canonical server edge index.
 * Returns null if the dots are diagonal, identical, out of bounds, or non-adjacent.
 */
export function displayDotsToCanonicalEdge(
  a: DisplayDot,
  b: DisplayDot,
  canonicalCols: number,
  canonicalRows: number,
  rotated: boolean
): CanonicalEdge | null {
  const dr = b.dr - a.dr;
  const dc = b.dc - a.dc;
  if (Math.abs(dr) + Math.abs(dc) !== 1) return null;

  // Map display coordinates back to canonical (r, c)
  const r1 = rotated ? a.dc : a.dr;
  const c1 = rotated ? a.dr : a.dc;
  const r2 = rotated ? b.dc : b.dr;
  const c2 = rotated ? b.dr : b.dc;

  if (
    r1 < 0 ||
    r1 >= canonicalRows ||
    r2 < 0 ||
    r2 >= canonicalRows ||
    c1 < 0 ||
    c1 >= canonicalCols ||
    c2 < 0 ||
    c2 >= canonicalCols
  ) {
    return null;
  }

  const cdr = r2 - r1;
  const cdc = c2 - c1;
  if (Math.abs(cdr) + Math.abs(cdc) !== 1) return null;

  const boxCols = canonicalCols - 1;
  if (cdr === 0) {
    return {
      type: 'h',
      index: r1 * boxCols + Math.min(c1, c2),
    };
  }
  return {
    type: 'v',
    index: Math.min(r1, r2) * canonicalCols + c1,
  };
}

/**
 * Converts a canonical edge back into display dot endpoints for rendering.
 */
export function canonicalEdgeToDisplayDots(
  type: 'h' | 'v',
  index: number,
  canonicalCols: number,
  rotated: boolean
): [DisplayDot, DisplayDot] {
  const boxCols = canonicalCols - 1;
  let r1: number;
  let c1: number;
  let r2: number;
  let c2: number;

  if (type === 'h') {
    r1 = Math.floor(index / boxCols);
    c1 = index % boxCols;
    r2 = r1;
    c2 = c1 + 1;
  } else {
    r1 = Math.floor(index / canonicalCols);
    c1 = index % canonicalCols;
    r2 = r1 + 1;
    c2 = c1;
  }

  if (!rotated) {
    return [
      { dr: r1, dc: c1 },
      { dr: r2, dc: c2 },
    ];
  }
  return [
    { dr: c1, dc: r1 },
    { dr: c2, dc: r2 },
  ];
}

/**
 * Finds the nearest dot within calibrated touch radius for starting a pattern-lock drag.
 */
export function findTouchedDot(
  localX: number,
  localY: number,
  metrics: GridMetrics
): DisplayDot | null {
  const dc = Math.round((localX - metrics.originX) / metrics.step);
  const dr = Math.round((localY - metrics.originY) / metrics.step);
  if (dr < 0 || dr >= metrics.displayRows || dc < 0 || dc >= metrics.displayCols) {
    return null;
  }
  const center = displayDotToCanvasPoint({ dr, dc }, metrics);
  const dist = Math.hypot(localX - center.x, localY - center.y);
  return dist <= metrics.dotHitRadius ? { dr, dc } : null;
}

/**
 * Pattern-lock style directional resolver:
 * Given a starting dot and current pointer position, resolves whether the user is dragging
 * clearly toward a valid orthogonal adjacent dot with an unclaimed edge.
 *
 * - Handles fast finger overshoots along cardinal axes.
 * - Rejects diagonal drags (~45deg) and non-adjacent jumps cleanly.
 * - Prevents accidental selection of perpendicular nearby edges.
 */
export function resolvePatternLockTarget(
  startDot: DisplayDot,
  localX: number,
  localY: number,
  metrics: GridMetrics,
  isEdgeAvailable: (targetDot: DisplayDot) => boolean
): DisplayDot | null {
  const startPt = displayDotToCanvasPoint(startDot, metrics);
  const dx = localX - startPt.x;
  const dy = localY - startPt.y;
  const totalDist = Math.hypot(dx, dy);

  // Require meaningful movement away from start dot center before locking a target
  const minDrag = Math.max(8, metrics.step * 0.24);
  if (totalDist < minDrag) return null;

  const absX = Math.abs(dx);
  const absY = Math.abs(dy);

  // Reject diagonal gestures: dominant axis must clearly outweigh secondary axis
  const axisDominanceRatio = 1.45;
  if (absX >= absY) {
    if (absY > 0 && absX / absY < axisDominanceRatio) return null;
    // Reject excessive perpendicular drift even on fast long swipes
    if (absY > Math.max(24, metrics.step * 0.52)) return null;

    const candidate: DisplayDot = {
      dr: startDot.dr,
      dc: startDot.dc + (dx > 0 ? 1 : -1),
    };
    if (candidate.dc < 0 || candidate.dc >= metrics.displayCols) return null;
    return isEdgeAvailable(candidate) ? candidate : null;
  } else {
    if (absX > 0 && absY / absX < axisDominanceRatio) return null;
    if (absX > Math.max(24, metrics.step * 0.52)) return null;

    const candidate: DisplayDot = {
      dr: startDot.dr + (dy > 0 ? 1 : -1),
      dc: startDot.dc,
    };
    if (candidate.dr < 0 || candidate.dr >= metrics.displayRows) return null;
    return isEdgeAvailable(candidate) ? candidate : null;
  }
}
