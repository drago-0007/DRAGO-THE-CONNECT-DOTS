import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DotsAndBoxesViewState,
  RoomViewState,
  UserSettings,
} from '../../../shared/types.ts';
import { DotBotFace } from '../DotBotFace.tsx';
import { soundEngine } from '../../utils/sound.ts';
import {
  canonicalEdgeToDisplayDots,
  computeGridMetrics,
  displayDotsToCanonicalEdge,
  displayDotToCanvasPoint,
  findTouchedDot,
  resolvePatternLockTarget,
  type DisplayDot,
} from '../../utils/dotsGeometry.ts';
import { VictorySketchCelebration } from '../PaperEffects.tsx';

interface DotsAndBoxesGameProps {
  room: RoomViewState;
  playerId: string;
  state: DotsAndBoxesViewState;
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onAction: (type: string, data?: Record<string, unknown>) => void;
  onRematch: () => void;
  onLeave: () => void;
}

interface StrokeAnimation {
  key: string;
  type: 'h' | 'v';
  index: number;
  seat: 0 | 1;
  startedAt: number;
}

interface BoxPopAnimation {
  boxIndex: number;
  seat: 0 | 1;
  startedAt: number;
}

function getPalette(theme: UserSettings['dotsPaperTheme']) {
  if (theme === 'obsidian') {
    return {
      paperBg: '#2A2E37',
      paperTint: '#232730',
      gridInk: 'rgba(255, 250, 240, 0.06)',
      dotFill: '#F7F0E1',
      dotRing: 'rgba(247, 240, 225, 0.28)',
      p1Stroke: '#7DD3FC',
      p1Box: 'rgba(125, 211, 252, 0.17)',
      p2Stroke: '#FDA4AF',
      p2Box: 'rgba(253, 164, 175, 0.17)',
      guideInk: 'rgba(247, 240, 225, 0.35)',
    };
  }
  return {
    paperBg: '#F7F0DF',
    paperTint: '#EFE4CC',
    gridInk: 'rgba(59, 130, 246, 0.11)',
    dotFill: '#1E242B',
    dotRing: 'rgba(30, 36, 43, 0.18)',
    p1Stroke: '#1D63B8',
    p1Box: 'rgba(29, 99, 184, 0.14)',
    p2Stroke: '#BE123C',
    p2Box: 'rgba(190, 18, 60, 0.13)',
    guideInk: 'rgba(30, 36, 43, 0.22)',
  };
}

function hashEdgeSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 10000;
}

function drawColoredPencilSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  progress: number,
  seed: number,
  thickness: number,
  highlight: boolean
) {
  const clamped = Math.max(0, Math.min(1, progress));
  const curX = x1 + (x2 - x1) * clamped;
  const curY = y1 + (y2 - y1) * clamped;

  const dx = curX - x1;
  const dy = curY - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const nx = -dy / len;
  const ny = dx / len;
  const midX = (x1 + curX) / 2;
  const midY = (y1 + curY) / 2;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (highlight) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = thickness + 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(curX, curY);
    ctx.stroke();
  }

  for (let p = 0; p < 3; p++) {
    const jitterA = (((seed + p * 37) % 19) - 9) * 0.14;
    const jitterB = (((seed + p * 71) % 17) - 8) * 0.15;
    ctx.strokeStyle = color;
    ctx.globalAlpha = p === 0 ? 0.88 : 0.42;
    ctx.lineWidth = Math.max(1.4, thickness - p * 0.8);
    ctx.beginPath();
    ctx.moveTo(x1 + nx * jitterA * 0.4, y1 + ny * jitterA * 0.4);
    ctx.quadraticCurveTo(
      midX + nx * jitterB,
      midY + ny * jitterB,
      curX + nx * jitterA * 0.35,
      curY + ny * jitterA * 0.35
    );
    ctx.stroke();
  }

  const grainSteps = Math.max(4, Math.floor(len / 5));
  ctx.fillStyle = color;
  for (let i = 0; i <= grainSteps; i++) {
    const t = i / grainSteps;
    const gx = x1 + dx * t + nx * ((((seed + i * 29) % 11) - 5) * 0.22);
    const gy = y1 + dy * t + ny * ((((seed + i * 43) % 11) - 5) * 0.22);
    ctx.globalAlpha = 0.18 + ((seed + i * 13) % 10) * 0.025;
    ctx.fillRect(gx - 0.6, gy - 0.6, 1.3, 1.3);
  }

  ctx.restore();
}

export function DotsAndBoxesGame({
  room,
  playerId,
  state,
  settings,
  onUpdateSettings,
  onAction,
  onRematch,
  onLeave,
}: DotsAndBoxesGameProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [stageSize, setStageSize] = useState({ width: 360, height: 480 });
  const [pauseOpen, setPauseOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const activeDragRef = useRef<{
    pointerId: number;
    anchor: DisplayDot;
    pointerX: number;
    pointerY: number;
    snapTarget: DisplayDot | null;
    invalidTip: boolean;
  } | null>(null);

  const strokeAnimsRef = useRef<Map<string, StrokeAnimation>>(new Map());
  const boxAnimsRef = useRef<Map<number, BoxPopAnimation>>(new Map());
  const prevEdgesRef = useRef<Set<string>>(new Set());
  const prevBoxesRef = useRef<Set<number>>(new Set());
  const wakeLoopRef = useRef<() => void>(() => {});

  const metrics = useMemo(
    () => computeGridMetrics(state.cols, state.rows, stageSize.width, stageSize.height),
    [state.cols, state.rows, stageSize.width, stageSize.height]
  );

  const p1 = room.players[0];
  const p2 = room.players[1];
  const mySeat: 0 | 1 = room.mySeat ?? (p1?.id === playerId ? 0 : 1);
  const isMyTurn = room.status === 'playing' && state.turnSeat === mySeat && !pauseOpen;
  const palette = useMemo(() => getPalette(settings.dotsPaperTheme), [settings.dotsPaperTheme]);

  useEffect(() => {
    document.documentElement.classList.add('game-fullscreen-lock');
    document.body.classList.add('game-fullscreen-lock');
    return () => {
      document.documentElement.classList.remove('game-fullscreen-lock');
      document.body.classList.remove('game-fullscreen-lock');
    };
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener('orientationchange', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  // Track newly added edges and boxes
  useEffect(() => {
    const now = performance.now();
    const nextEdges = new Set<string>();

    state.hEdges.forEach((seat, idx) => {
      if (seat !== null) {
        const key = `h:${idx}`;
        nextEdges.add(key);
        if (!prevEdgesRef.current.has(key)) {
          strokeAnimsRef.current.set(key, { key, type: 'h', index: idx, seat, startedAt: now });
          soundEngine.playPencilStroke();
        }
      }
    });

    state.vEdges.forEach((seat, idx) => {
      if (seat !== null) {
        const key = `v:${idx}`;
        nextEdges.add(key);
        if (!prevEdgesRef.current.has(key)) {
          strokeAnimsRef.current.set(key, { key, type: 'v', index: idx, seat, startedAt: now });
          soundEngine.playPencilStroke();
        }
      }
    });
    prevEdgesRef.current = nextEdges;

    const nextBoxes = new Set<number>();
    let claimedNew = false;
    state.boxes.forEach((seat, idx) => {
      if (seat !== null) {
        nextBoxes.add(idx);
        if (!prevBoxesRef.current.has(idx)) {
          boxAnimsRef.current.set(idx, { boxIndex: idx, seat, startedAt: now });
          claimedNew = true;
        }
      }
    });
    if (claimedNew) {
      soundEngine.playBoxClaim();
    }
    prevBoxesRef.current = nextBoxes;
    if (strokeAnimsRef.current.size > 0 || boxAnimsRef.current.size > 0) {
      wakeLoopRef.current();
    }
  }, [state.hEdges, state.vEdges, state.boxes]);

  // Cache static paper texture background
  useEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(stageSize.width * dpr));
    const h = Math.max(1, Math.floor(stageSize.height * dpr));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.fillStyle = palette.paperBg;
      ctx.fillRect(0, 0, stageSize.width, stageSize.height);

      ctx.fillStyle = palette.paperTint;
      for (let i = 0; i < 650; i++) {
        const fx = ((i * 7919) % 1000) * 0.001 * stageSize.width;
        const fy = ((i * 6271) % 1000) * 0.001 * stageSize.height;
        ctx.fillRect(fx, fy, 1.5, 1.5);
      }

      ctx.strokeStyle = palette.gridInk;
      ctx.lineWidth = 1;
      for (let y = metrics.originY % 26; y < stageSize.height; y += 26) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(stageSize.width, y);
        ctx.stroke();
      }
    }
    paperCanvasRef.current = off;
  }, [stageSize.width, stageSize.height, metrics.originY, palette]);

  // Rebuild static board layer
  const rebuildStaticLayer = useCallback(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(stageSize.width * dpr));
    const h = Math.max(1, Math.floor(stageSize.height * dpr));

    const off = staticCanvasRef.current || document.createElement('canvas');
    if (off.width !== w || off.height !== h) {
      off.width = w;
      off.height = h;
    }
    staticCanvasRef.current = off;

    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stageSize.width, stageSize.height);

    const boxCols = state.cols - 1;
    state.boxes.forEach((seat, idx) => {
      if (seat === null) return;
      const cr = Math.floor(idx / boxCols);
      const cc = idx % boxCols;
      const dr = metrics.rotated ? cc : cr;
      const dc = metrics.rotated ? cr : cc;

      const bx = metrics.originX + dc * metrics.step;
      const by = metrics.originY + dr * metrics.step;
      const fill = seat === 0 ? palette.p1Box : palette.p2Box;
      const strokeColor = seat === 0 ? palette.p1Stroke : palette.p2Stroke;

      ctx.fillStyle = fill;
      ctx.fillRect(bx + 2, by + 2, metrics.step - 4, metrics.step - 4);

      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx + 5, by + metrics.step - 5);
      ctx.lineTo(bx + metrics.step - 5, by + 5);
      if (metrics.step >= 26) {
        ctx.moveTo(bx + 5, by + metrics.step * 0.55);
        ctx.lineTo(bx + metrics.step * 0.55, by + 5);
        ctx.moveTo(bx + metrics.step * 0.45, by + metrics.step - 5);
        ctx.lineTo(bx + metrics.step - 5, by + metrics.step * 0.45);
      }
      ctx.stroke();
      ctx.restore();

      if (metrics.step >= 20) {
        ctx.save();
        ctx.fillStyle = strokeColor;
        ctx.globalAlpha = 0.85;
        ctx.font = `700 ${Math.max(10, Math.round(metrics.step * 0.36))}px "Patrick Hand", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(seat === 0 ? 'P1' : p2?.isBot ? 'AI' : 'P2', bx + metrics.step / 2, by + metrics.step / 2);
        ctx.restore();
      }
    });

    const drawSettledList = (type: 'h' | 'v', edges: Array<0 | 1 | null>) => {
      edges.forEach((seat, idx) => {
        if (seat === null) return;
        const key = `${type}:${idx}`;
        if (strokeAnimsRef.current.has(key)) return;
        const [d1, d2] = canonicalEdgeToDisplayDots(type, idx, state.cols, metrics.rotated);
        const pA = displayDotToCanvasPoint(d1, metrics);
        const pB = displayDotToCanvasPoint(d2, metrics);
        const color = seat === 0 ? palette.p1Stroke : palette.p2Stroke;
        const isLast = state.lastEdge?.type === type && state.lastEdge.index === idx;
        drawColoredPencilSegment(ctx, pA.x, pA.y, pB.x, pB.y, color, 1, hashEdgeSeed(key), metrics.lineWidth, isLast);
      });
    };

    drawSettledList('h', state.hEdges);
    drawSettledList('v', state.vEdges);

    for (let dr = 0; dr < metrics.displayRows; dr++) {
      for (let dc = 0; dc < metrics.displayCols; dc++) {
        const pt = displayDotToCanvasPoint({ dr, dc }, metrics);
        ctx.fillStyle = palette.dotRing;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, metrics.dotRadius + 1.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = palette.dotFill;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, metrics.dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [metrics, palette, p2?.isBot, stageSize.height, stageSize.width, state.boxes, state.cols, state.hEdges, state.lastEdge, state.vEdges]);

  useEffect(() => {
    rebuildStaticLayer();
  }, [rebuildStaticLayer]);

  const isDisplayEdgeAvailable = useCallback(
    (a: DisplayDot, b: DisplayDot) => {
      const canonical = displayDotsToCanonicalEdge(a, b, state.cols, state.rows, metrics.rotated);
      if (!canonical) return false;
      return canonical.type === 'h'
        ? state.hEdges[canonical.index] === null
        : state.vEdges[canonical.index] === null;
    },
    [metrics.rotated, state.cols, state.hEdges, state.rows, state.vEdges]
  );

  useEffect(() => {
    let rafId = 0;
    let disposed = false;

    const renderFrame = (now: number) => {
      rafId = 0;
      if (disposed) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(stageSize.width * dpr));
      const targetH = Math.max(1, Math.floor(stageSize.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, stageSize.width, stageSize.height);

      if (paperCanvasRef.current) {
        ctx.drawImage(paperCanvasRef.current, 0, 0, stageSize.width, stageSize.height);
      }
      if (staticCanvasRef.current) {
        ctx.drawImage(staticCanvasRef.current, 0, 0, stageSize.width, stageSize.height);
      }

      let hasActiveAnimations = false;
      let settledAnyStroke = false;

      for (const [key, anim] of strokeAnimsRef.current.entries()) {
        const elapsed = now - anim.startedAt;
        const duration = settings.animationsEnabled ? 210 : 1;
        const progress = Math.min(1, elapsed / duration);
        const [d1, d2] = canonicalEdgeToDisplayDots(anim.type, anim.index, state.cols, metrics.rotated);
        const pA = displayDotToCanvasPoint(d1, metrics);
        const pB = displayDotToCanvasPoint(d2, metrics);
        const color = anim.seat === 0 ? palette.p1Stroke : palette.p2Stroke;

        drawColoredPencilSegment(ctx, pA.x, pA.y, pB.x, pB.y, color, progress, hashEdgeSeed(key), metrics.lineWidth, true);

        if (progress >= 1) {
          strokeAnimsRef.current.delete(key);
          settledAnyStroke = true;
        } else {
          hasActiveAnimations = true;
        }
      }

      if (settledAnyStroke) {
        rebuildStaticLayer();
      }

      const boxCols = state.cols - 1;
      for (const [boxIdx, anim] of boxAnimsRef.current.entries()) {
        const elapsed = now - anim.startedAt;
        const duration = settings.animationsEnabled ? 320 : 1;
        const t = Math.min(1, elapsed / duration);
        const cr = Math.floor(boxIdx / boxCols);
        const cc = boxIdx % boxCols;
        const dr = metrics.rotated ? cc : cr;
        const dc = metrics.rotated ? cr : cc;
        const cx = metrics.originX + (dc + 0.5) * metrics.step;
        const cy = metrics.originY + (dr + 0.5) * metrics.step;
        const color = anim.seat === 0 ? palette.p1Stroke : palette.p2Stroke;

        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = (1 - t) * 0.65;
        ctx.lineWidth = 2;
        const r = metrics.step * (0.28 + t * 0.36);
        ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
        ctx.restore();

        if (t >= 1) {
          boxAnimsRef.current.delete(boxIdx);
        } else {
          hasActiveAnimations = true;
        }
      }

      const drag = activeDragRef.current;
      if (drag && isMyTurn) {
        hasActiveAnimations = true;
        const startPt = displayDotToCanvasPoint(drag.anchor, metrics);
        const myColor = mySeat === 1 ? palette.p2Stroke : palette.p1Stroke;

        const neighbors: DisplayDot[] = [
          { dr: drag.anchor.dr - 1, dc: drag.anchor.dc },
          { dr: drag.anchor.dr + 1, dc: drag.anchor.dc },
          { dr: drag.anchor.dr, dc: drag.anchor.dc - 1 },
          { dr: drag.anchor.dr, dc: drag.anchor.dc + 1 },
        ];
        for (const n of neighbors) {
          if (n.dr < 0 || n.dr >= metrics.displayRows || n.dc < 0 || n.dc >= metrics.displayCols) continue;
          if (!isDisplayEdgeAvailable(drag.anchor, n)) continue;
          const nPt = displayDotToCanvasPoint(n, metrics);
          const isTarget = drag.snapTarget && drag.snapTarget.dr === n.dr && drag.snapTarget.dc === n.dc;

          ctx.save();
          ctx.strokeStyle = isTarget ? myColor : palette.guideInk;
          ctx.lineWidth = isTarget ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.arc(nPt.x, nPt.y, isTarget ? metrics.dotRadius + 6 : metrics.dotRadius + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = myColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, metrics.dotRadius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (drag.snapTarget) {
          const endPt = displayDotToCanvasPoint(drag.snapTarget, metrics);
          drawColoredPencilSegment(ctx, startPt.x, startPt.y, endPt.x, endPt.y, myColor, 1, 1337, metrics.lineWidth + 0.6, true);
        } else {
          const vx = drag.pointerX - startPt.x;
          const vy = drag.pointerY - startPt.y;
          const dist = Math.hypot(vx, vy);
          if (dist > 4) {
            const clampedDist = Math.min(dist, metrics.step * 0.92);
            const tipX = startPt.x + (vx / dist) * clampedDist;
            const tipY = startPt.y + (vy / dist) * clampedDist;
            ctx.save();
            ctx.strokeStyle = drag.invalidTip ? '#BE123C' : palette.guideInk;
            ctx.lineWidth = 2.4;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(startPt.x, startPt.y);
            ctx.lineTo(tipX, tipY);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      if (hasActiveAnimations) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const wake = () => {
      if (!disposed && rafId === 0) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    wakeLoopRef.current = wake;
    wake();

    return () => {
      disposed = true;
      wakeLoopRef.current = () => {};
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [
    isDisplayEdgeAvailable,
    isMyTurn,
    metrics,
    mySeat,
    palette,
    rebuildStaticLayer,
    settings.animationsEnabled,
    stageSize.height,
    stageSize.width,
    state.cols,
  ]);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const evaluatePatternDrag = (x: number, y: number) => {
    const drag = activeDragRef.current;
    if (!drag) return;
    drag.pointerX = x;
    drag.pointerY = y;

    const target = resolvePatternLockTarget(drag.anchor, x, y, metrics, (cand) =>
      isDisplayEdgeAvailable(drag.anchor, cand)
    );
    drag.snapTarget = target;
    drag.invalidTip = !target && Math.hypot(x - displayDotToCanvasPoint(drag.anchor, metrics).x, y - displayDotToCanvasPoint(drag.anchor, metrics).y) > metrics.step * 0.3;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isMyTurn) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const { x, y } = getLocalCoords(e);
    const touchedDot = findTouchedDot(x, y, metrics);
    if (!touchedDot) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    activeDragRef.current = {
      pointerId: e.pointerId,
      anchor: touchedDot,
      pointerX: x,
      pointerY: y,
      snapTarget: null,
      invalidTip: false,
    };
    wakeLoopRef.current();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { x, y } = getLocalCoords(e);
    evaluatePatternDrag(x, y);
    wakeLoopRef.current();
  };

  const finishDrag = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!cancelled && isMyTurn) {
      const { x, y } = getLocalCoords(e);
      evaluatePatternDrag(x, y);
      if (drag.snapTarget) {
        const canonical = displayDotsToCanonicalEdge(
          drag.anchor,
          drag.snapTarget,
          state.cols,
          state.rows,
          metrics.rotated
        );
        if (canonical) {
          onAction('drawEdge', { edgeType: canonical.type, index: canonical.index });
        }
      }
    }
    activeDragRef.current = null;
    wakeLoopRef.current();
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const winnerName =
    state.winnerSeat === 0 ? p1?.name : state.winnerSeat === 1 ? p2?.name : null;

  const turnOwnerLabel =
    room.status === 'finished'
      ? state.isDraw || state.winnerSeat === null
        ? 'Draw'
        : state.winnerSeat === mySeat
          ? 'You Win!'
          : `${winnerName || 'Opponent'} Wins`
      : isMyTurn
        ? 'Your Turn'
        : `${state.turnSeat === 0 ? p1?.name : p2?.isBot ? 'DotBot' : p2?.name} Turn`;

  return (
    <div className="fixed inset-0 h-[100dvh] w-[100dvw] overflow-hidden bg-[#FBF6EC] text-[#1E242B] flex flex-col lg:flex-row select-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* Compact Top HUD on mobile / Left HUD panel on landscape desktop */}
      <aside className="shrink-0 bg-[#FFFDF9]/95 border-b-2 lg:border-b-0 lg:border-r-2 border-[#1E242B] px-3 py-2 lg:w-72 lg:p-4 flex flex-row lg:flex-col items-center lg:items-stretch justify-between gap-2 lg:gap-4 z-20">
        <div
          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border-2 transition-colors min-w-0 ${
            state.turnSeat === 0 && room.status === 'playing'
              ? 'bg-[#DBEAFE] border-[#1D63B8]'
              : 'bg-[#FBF6EC] border-[#1E242B]/35'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#1D63B8] shrink-0" />
          <span className="text-xs sm:text-sm font-bold truncate max-w-[82px] sm:max-w-[140px]">
            {p1?.name || 'Player 1'}
          </span>
          <span className="ml-auto font-display text-xl sm:text-2xl font-bold tabular-nums text-[#1D63B8]">
            {state.scores[0]}
          </span>
        </div>

        <div className="flex flex-col items-center lg:items-stretch text-center lg:text-left shrink-0">
          <div
            className={`px-3 py-1 rounded-lg border text-[11px] sm:text-xs font-bold uppercase tracking-wider ${
              isMyTurn
                ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                : 'bg-[#F1E8D5] border-[#1E242B]/35 text-[#4F5965]'
            }`}
          >
            {turnOwnerLabel}
          </div>
          <div className="hidden lg:flex items-center justify-between text-xs text-[#5B6472] mt-2 px-1">
            <span>{state.dotCount} Dots Sheet</span>
            <span className="font-mono font-bold">Code {room.code}</span>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border-2 transition-colors min-w-0 ${
            state.turnSeat === 1 && room.status === 'playing'
              ? 'bg-[#FCE7F3] border-[#BE123C]'
              : 'bg-[#FBF6EC] border-[#1E242B]/35'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#BE123C] shrink-0" />
          <span className="text-xs sm:text-sm font-bold truncate max-w-[82px] sm:max-w-[140px]">
            {p2?.name || 'Player 2'}
          </span>
          <span className="ml-auto font-display text-xl sm:text-2xl font-bold tabular-nums text-[#BE123C]">
            {state.scores[1]}
          </span>
        </div>

        {p2?.isBot && (
          <div className="hidden lg:block">
            <DotBotFace
              mood={state.botMood}
              difficulty={state.botDifficulty || room.options.botDifficulty || 'normal'}
              message={state.botMessage}
              compact
            />
          </div>
        )}

        <div className="flex items-center gap-1.5 lg:mt-auto shrink-0">
          <button
            type="button"
            onClick={() => setPauseOpen(true)}
            aria-label="Pause and settings"
            className="paper-btn p-2 lg:w-full lg:py-2.5 lg:px-3 bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#1E242B] flex items-center justify-center gap-2 cursor-pointer min-h-[40px] min-w-[40px]"
          >
            <Pause className="w-4 h-4" />
            <span className="hidden lg:inline text-xs font-bold">Pause &amp; Paper</span>
          </button>
        </div>
      </aside>

      {/* Maximum-Size Paper Game Stage */}
      <main
        ref={stageRef}
        className="relative flex-1 min-h-0 min-w-0 flex items-center justify-center overflow-hidden touch-none"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          style={{ width: stageSize.width, height: stageSize.height }}
          className="block touch-none select-none cursor-crosshair"
        />
      </main>

      {pauseOpen && (
        <div className="fixed inset-0 z-50 bg-[#1E242B]/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="paper-card w-full max-w-sm p-5 sm:p-6 space-y-4 animate-paper-settle">
            <div className="flex items-center justify-between border-b border-[#1E242B]/15 pb-3">
              <h2 className="font-display text-2xl font-bold text-[#1E242B]">Sketchpad Menu</h2>
              <button
                type="button"
                onClick={handleCopyCode}
                className="paper-btn px-2.5 py-1 bg-[#F7F0E1] text-xs font-mono font-bold text-[#1E242B] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-[#1E7F6B]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{room.code}</span>
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Paper Surface</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, dotsPaperTheme: 'cream' })}
                    className={`paper-btn px-2.5 py-1 text-xs cursor-pointer ${
                      settings.dotsPaperTheme === 'cream' ? 'bg-[#DBEAFE] border-[#1D63B8]' : 'bg-[#FFFDF9]'
                    }`}
                  >
                    Cream
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, dotsPaperTheme: 'obsidian' })}
                    className={`paper-btn px-2.5 py-1 text-xs cursor-pointer ${
                      settings.dotsPaperTheme === 'obsidian' ? 'bg-[#DBEAFE] border-[#1D63B8]' : 'bg-[#FFFDF9]'
                    }`}
                  >
                    Charcoal
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
                className="paper-btn w-full py-2.5 px-3 bg-[#F7F0E1] text-sm font-semibold flex items-center justify-between cursor-pointer"
              >
                <span>Sound &amp; Pencil Audio</span>
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-[#1D63B8]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[#5B6472]" />
                )}
              </button>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPauseOpen(false)}
                className="paper-btn w-full py-2.5 bg-[#1D63B8] text-[#FFFDF9] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Drawing</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPauseOpen(false);
                  onLeave();
                }}
                className="paper-btn w-full py-2.5 bg-[#FFFDF9] hover:bg-[#FCE7F3] text-[#BE123C] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Exit to Notebook Hub</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {room.status === 'finished' && !pauseOpen && (
        <div className="fixed inset-0 z-40 bg-[#1E242B]/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="paper-card bg-notebook-sheet w-full max-w-sm p-6 text-center space-y-4 animate-paper-settle">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FEF3C7] border-2 border-[#1E242B] flex items-center justify-center text-[#B4690E]">
              <Trophy className="w-7 h-7" />
            </div>
            {state.winnerSeat === mySeat && !state.isDraw && <VictorySketchCelebration />}
            <div>
              <h2 className="font-display text-3xl font-bold text-[#1E242B]">
                {state.isDraw || state.winnerSeat === null
                  ? 'Sketchbook Draw!'
                  : state.winnerSeat === mySeat
                    ? 'You Won!'
                    : `${winnerName || 'Opponent'} Wins!`}
              </h2>
              <p className="text-sm text-[#4F5965] mt-1 tabular-nums">
                Final Score: <strong className="text-[#1D63B8]">{state.scores[0]}</strong> –{' '}
                <strong className="text-[#BE123C]">{state.scores[1]}</strong>
              </p>
            </div>

            {p2?.isBot && (
              <DotBotFace
                mood={state.botMood}
                difficulty={state.botDifficulty || room.options.botDifficulty || 'normal'}
                message={state.botMessage}
                compact
              />
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onRematch}
                className="paper-btn flex-1 py-2.5 bg-[#1D63B8] text-[#FFFDF9] text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Rematch</span>
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="paper-btn px-4 py-2.5 bg-[#F7F0E1] text-[#1E242B] text-sm font-semibold cursor-pointer"
              >
                Hub
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
