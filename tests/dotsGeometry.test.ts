import { describe, expect, it } from 'vitest';
import {
  canonicalEdgeToDisplayDots,
  computeGridMetrics,
  displayDotsToCanonicalEdge,
  displayDotToCanvasPoint,
  findTouchedDot,
  resolvePatternLockTarget,
} from '../src/utils/dotsGeometry.ts';

describe('Dots and Boxes Fullscreen Geometry & Pattern-Lock Touch Calibration', () => {
  it('auto-rotates 50 and 200 dot rectangular boards on portrait phones without distortion', () => {
    // Portrait phone stage (e.g. 380x720)
    const m50Portrait = computeGridMetrics(10, 5, 380, 720);
    expect(m50Portrait.rotated).toBe(true);
    expect(m50Portrait.displayCols).toBe(5);
    expect(m50Portrait.displayRows).toBe(10);
    expect(m50Portrait.step).toBeGreaterThan(60);

    const m200Portrait = computeGridMetrics(20, 10, 380, 720);
    expect(m200Portrait.rotated).toBe(true);
    expect(m200Portrait.displayCols).toBe(10);
    expect(m200Portrait.displayRows).toBe(20);
    // Board fits completely inside container
    const boardW = (m200Portrait.displayCols - 1) * m200Portrait.step;
    const boardH = (m200Portrait.displayRows - 1) * m200Portrait.step;
    expect(boardW).toBeLessThan(380);
    expect(boardH).toBeLessThan(720);

    // Landscape phone stage (e.g. 600x360) stays unrotated
    const m200Landscape = computeGridMetrics(20, 10, 600, 360);
    expect(m200Landscape.rotated).toBe(false);
    expect(m200Landscape.displayCols).toBe(20);
    expect(m200Landscape.displayRows).toBe(10);
  });

  it('round-trips canonical edges cleanly in both rotated portrait and normal landscape modes', () => {
    for (const rotated of [false, true]) {
      const cols = 10;
      const rows = 5;
      // Check every horizontal edge
      for (let idx = 0; idx < rows * (cols - 1); idx++) {
        const [d1, d2] = canonicalEdgeToDisplayDots('h', idx, cols, rotated);
        const mapped = displayDotsToCanonicalEdge(d1, d2, cols, rows, rotated);
        expect(mapped).toEqual({ type: 'h', index: idx });
      }
      // Check every vertical edge
      for (let idx = 0; idx < (rows - 1) * cols; idx++) {
        const [d1, d2] = canonicalEdgeToDisplayDots('v', idx, cols, rotated);
        const mapped = displayDotsToCanonicalEdge(d1, d2, cols, rows, rotated);
        expect(mapped).toEqual({ type: 'v', index: idx });
      }
    }
  });

  it('calibrates pattern-lock touch start, fast cardinal swipe, and rejects diagonals/non-adjacent', () => {
    const metrics = computeGridMetrics(10, 10, 400, 400);
    const startDot = { dr: 3, dc: 3 };
    const startPt = displayDotToCanvasPoint(startDot, metrics);

    // Touch slightly offset from dot center still captures startDot
    const touched = findTouchedDot(startPt.x + 6, startPt.y - 5, metrics);
    expect(touched).toEqual(startDot);

    // Fast horizontal swipe past adjacent dot snaps cleanly to dc + 1 (not dc + 2!)
    const fastRight = resolvePatternLockTarget(
      startDot,
      startPt.x + metrics.step * 1.75,
      startPt.y + 4,
      metrics,
      () => true
    );
    expect(fastRight).toEqual({ dr: 3, dc: 4 });

    // Fast vertical swipe up snaps cleanly to dr - 1
    const fastUp = resolvePatternLockTarget(
      startDot,
      startPt.x - 3,
      startPt.y - metrics.step * 1.4,
      metrics,
      () => true
    );
    expect(fastUp).toEqual({ dr: 2, dc: 3 });

    // Diagonal drag (~45deg) is strictly rejected
    const diagonal = resolvePatternLockTarget(
      startDot,
      startPt.x + metrics.step,
      startPt.y + metrics.step,
      metrics,
      () => true
    );
    expect(diagonal).toBeNull();

    // Already claimed edge is rejected
    const claimed = resolvePatternLockTarget(
      startDot,
      startPt.x + metrics.step,
      startPt.y,
      metrics,
      () => false
    );
    expect(claimed).toBeNull();

    // Non-adjacent / diagonal dot endpoints rejected by canonical converter
    expect(
      displayDotsToCanonicalEdge({ dr: 0, dc: 0 }, { dr: 1, dc: 1 }, 10, 10, false)
    ).toBeNull();
    expect(
      displayDotsToCanonicalEdge({ dr: 0, dc: 0 }, { dr: 0, dc: 2 }, 10, 10, false)
    ).toBeNull();
  });
});
