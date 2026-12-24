import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Move,
  Pause,
  Pencil,
  Play,
  QrCode,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  ZoomIn,
} from 'lucide-react';
import type {
  DotsAndBoxesViewState,
  DotsPlayerSeat,
  RoomViewState,
  UserSettings,
} from '../../../shared/types.ts';
import type { P2PConnectionState } from '../../utils/p2pTransport.ts';
import {
  DEFAULT_GAME_COLORS,
  hexToRgba,
  isDarkColor,
  sanitizeGameColors,
} from '../../utils/gameColors.ts';
import { DotBotFace } from '../DotBotFace.tsx';
import { FounderBadge } from '../FounderBadge.tsx';
import {
  BlackFirePhotoFrame,
  resolveFounderBorderTier,
} from '../BlackFireBorder.tsx';
import { soundEngine } from '../../utils/sound.ts';
import { isAnimationSystemPaused, subscribeAnimationPaused } from '../../utils/animationController.ts';
import {
  canonicalEdgeToDisplayDots,
  computeGridMetrics,
  displayDotsToCanonicalEdge,
  displayDotToCanvasPoint,
  findTouchedDot,
  resolvePatternLockTarget,
  type DisplayDot,
} from '../../utils/dotsGeometry.ts';
import {
  DefeatSketchEncouragement,
  DrawSketchCelebration,
  VictorySketchCelebration,
} from '../PaperEffects.tsx';

interface DotsP2PStatus {
  connectionState: P2PConnectionState;
  latencyMs: number | null;
  onOpenReconnect: () => void;
}

interface DotsAndBoxesGameProps {
  room: RoomViewState;
  playerId: string;
  state: DotsAndBoxesViewState;
  settings: UserSettings;
  p2pStatus?: DotsP2PStatus | null;
  onUpdateSettings: (next: UserSettings) => void;
  onAction: (type: string, data?: Record<string, unknown>) => void;
  onRematch: () => void;
  onLeave: () => void;
  onSwitchToOnline?: () => void;
  onSwitchToOffline?: () => void;
}

interface StrokeAnimation {
  key: string;
  type: 'h' | 'v';
  index: number;
  seat: DotsPlayerSeat;
  startedAt: number;
}

interface BoxPopAnimation {
  boxIndex: number;
  seat: DotsPlayerSeat;
  startedAt: number;
}

interface SparkleBurst {
  x: number;
  y: number;
  color: string;
  secondary: string;
  startedAt: number;
  isFounder: boolean;
}

interface SeatPalette {
  stroke: string;
  box: string;
  activeBg: string;
  activeBorder: string;
}

function getPalette(theme: UserSettings['dotsPaperTheme'], rawColors?: UserSettings['gameColors']) {
  const c = sanitizeGameColors(rawColors ?? DEFAULT_GAME_COLORS);
  const usingDefaultBg = c.boardBackgroundColor.toUpperCase() === DEFAULT_GAME_COLORS.boardBackgroundColor.toUpperCase();
  const usingDefaultDot = c.dotColor.toUpperCase() === DEFAULT_GAME_COLORS.dotColor.toUpperCase();
  const useObsidianFallback = theme === 'obsidian' && usingDefaultBg;

  const paperBg = useObsidianFallback ? '#2A2E37' : c.boardBackgroundColor;
  const darkSurface = isDarkColor(paperBg);
  const paperTint = darkSurface ? 'rgba(255, 255, 255, 0.04)' : 'rgba(30, 36, 43, 0.035)';
  const dotFill = useObsidianFallback && usingDefaultDot ? '#F7F0E1' : c.dotColor;
  const dotRing = hexToRgba(dotFill, darkSurface ? 0.28 : 0.18);
  const p1Stroke = c.player1LineColor;
  const p2Stroke = c.player2LineColor;
  const p3Stroke = darkSurface ? '#6EE7B7' : '#059669';
  const p4Stroke = darkSurface ? '#FCD34D' : '#D97706';

  const seats: SeatPalette[] = [
    { stroke: p1Stroke, box: hexToRgba(p1Stroke, 0.16), activeBg: '', activeBorder: '' },
    { stroke: p2Stroke, box: hexToRgba(p2Stroke, 0.16), activeBg: '', activeBorder: '' },
    { stroke: p3Stroke, box: hexToRgba(p3Stroke, 0.16), activeBg: '', activeBorder: '' },
    { stroke: p4Stroke, box: hexToRgba(p4Stroke, 0.16), activeBg: '', activeBorder: '' },
  ];

  return {
    paperBg,
    paperTint,
    gridInk: hexToRgba(c.normalLineColor, darkSurface ? 0.18 : 0.16),
    dotFill,
    dotRing,
    seats,
    guideInk: hexToRgba(c.normalLineColor, darkSurface ? 0.55 : 0.45),
    selectedLineColor: c.selectedLineColor,
    completedBoxOutlineColor: c.completedBoxOutlineColor,
    boardBorderColor: c.boardBorderColor,
    winningColor: c.winningColor,
    darkSurface,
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
  p2pStatus = null,
  onUpdateSettings,
  onAction,
  onRematch,
  onLeave,
  onSwitchToOnline,
  onSwitchToOffline,
}: DotsAndBoxesGameProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paperCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [containerSize, setContainerSize] = useState({ width: 360, height: 480 });
  const [zoom, setZoom] = useState<1 | 1.5 | 2>(1);
  const [panMode, setPanMode] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      if (paperCanvasRef.current) {
        paperCanvasRef.current.width = 0;
        paperCanvasRef.current.height = 0;
        paperCanvasRef.current = null;
      }
      if (staticCanvasRef.current) {
        staticCanvasRef.current.width = 0;
        staticCanvasRef.current.height = 0;
        staticCanvasRef.current = null;
      }
    };
  }, []);

  const activeDragRef = useRef<{
    pointerId: number;
    anchor: DisplayDot;
    pointerX: number;
    pointerY: number;
    snapTarget: DisplayDot | null;
    invalidTip: boolean;
    cachedRect: DOMRect | null;
  } | null>(null);

  const strokeAnimsRef = useRef<Map<string, StrokeAnimation>>(new Map());
  const boxAnimsRef = useRef<Map<number, BoxPopAnimation>>(new Map());
  const sparkleBurstsRef = useRef<SparkleBurst[]>([]);
  const prevEdgesRef = useRef<Set<string>>(new Set());
  const prevBoxesRef = useRef<Set<number>>(new Set());
  const boardInitializedRef = useRef(false);
  const lastRoomCodeRef = useRef(room.code);
  const wakeLoopRef = useRef<() => void>(() => {});

  const stageSize = useMemo(
    () => ({
      width: Math.max(120, Math.round(containerSize.width * zoom)),
      height: Math.max(120, Math.round(containerSize.height * zoom)),
    }),
    [containerSize.height, containerSize.width, zoom]
  );

  // Cap backing-store DPR when zoomed so 200-300 dot boards stay smooth & memory-safe on mid-range Android phones
  const getEffectiveDpr = useCallback(() => {
    const raw = window.devicePixelRatio || 1;
    const zoomCap = zoom >= 2 ? 1.25 : zoom > 1 ? 1.5 : 2;
    return Math.min(raw, zoomCap);
  }, [zoom]);

  const metrics = useMemo(
    () => computeGridMetrics(state.cols, state.rows, stageSize.width, stageSize.height),
    [state.cols, state.rows, stageSize.width, stageSize.height]
  );

  const isLocalPassAndPlay = room.code === 'LOCAL' || room.code === 'OFFLINE';
  const isRobotMode = room.code === 'ROBOT';
  const isNonMultiplayer = isLocalPassAndPlay || isRobotMode;
  const players = room.players;
  const playerCount = players.length;
  const botCount = players.filter((p) => p.isBot).length;
  const hasBot = botCount > 0;
  const p1 = players[0];
  const ownSeat: DotsPlayerSeat = (room.mySeat ?? players.find((p) => p.id === playerId)?.seat ?? 0) as DotsPlayerSeat;
  const activeSeat: DotsPlayerSeat = (isLocalPassAndPlay ? state.turnSeat : ownSeat) as DotsPlayerSeat;
  const isMyTurn = room.status === 'playing' && (isLocalPassAndPlay || state.turnSeat === ownSeat) && !pauseOpen;
  const canDrawOnCanvas = isMyTurn && (!panMode || zoom === 1);
  const palette = useMemo(
    () => getPalette(settings.dotsPaperTheme, settings.gameColors),
    [settings.dotsPaperTheme, settings.gameColors]
  );
  const getSeatPalette = useCallback(
    (seat: DotsPlayerSeat) => palette.seats[seat % palette.seats.length] ?? palette.seats[0],
    [palette.seats]
  );
  const playersBySeat = useMemo(() => {
    const map = new Map<DotsPlayerSeat, (typeof players)[number]>();
    for (const pl of players) {
      map.set(pl.seat, pl);
    }
    return map;
  }, [players]);

  const getSeatBoxLabel = useCallback(
    (seat: DotsPlayerSeat) => {
      const p = playersBySeat.get(seat);
      if (p?.isBot) return botCount > 1 ? `B${seat}` : 'AI';
      return `P${seat + 1}`;
    },
    [botCount, playersBySeat]
  );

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
        setContainerSize({ width: rect.width, height: rect.height });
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
    const nextBoxes = new Set<number>();

    if (lastRoomCodeRef.current !== room.code) {
      lastRoomCodeRef.current = room.code;
      boardInitializedRef.current = false;
      prevEdgesRef.current = new Set();
      prevBoxesRef.current = new Set();
      strokeAnimsRef.current.clear();
      boxAnimsRef.current.clear();
    }

    const hadPriorEdges = prevEdgesRef.current.size > 0;
    const isFreshReset =
      boardInitializedRef.current &&
      hadPriorEdges &&
      state.hEdges.every((s) => s === null) &&
      state.vEdges.every((s) => s === null);

    if (!boardInitializedRef.current || isFreshReset) {
      state.hEdges.forEach((seat, idx) => {
        if (seat !== null) nextEdges.add(`h:${idx}`);
      });
      state.vEdges.forEach((seat, idx) => {
        if (seat !== null) nextEdges.add(`v:${idx}`);
      });
      state.boxes.forEach((seat, idx) => {
        if (seat !== null) nextBoxes.add(idx);
      });
      prevEdgesRef.current = nextEdges;
      prevBoxesRef.current = nextBoxes;
      boardInitializedRef.current = true;
      return;
    }

    let drewNewEdge = false;
    state.hEdges.forEach((seat, idx) => {
      if (seat !== null) {
        const key = `h:${idx}`;
        nextEdges.add(key);
        if (!prevEdgesRef.current.has(key)) {
          strokeAnimsRef.current.set(key, { key, type: 'h', index: idx, seat, startedAt: now });
          drewNewEdge = true;
        }
      }
    });

    state.vEdges.forEach((seat, idx) => {
      if (seat !== null) {
        const key = `v:${idx}`;
        nextEdges.add(key);
        if (!prevEdgesRef.current.has(key)) {
          strokeAnimsRef.current.set(key, { key, type: 'v', index: idx, seat, startedAt: now });
          drewNewEdge = true;
        }
      }
    });
    prevEdgesRef.current = nextEdges;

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
    prevBoxesRef.current = nextBoxes;

    if (drewNewEdge) {
      soundEngine.playPencilStroke();
    }
    if (claimedNew) {
      soundEngine.playBoxClaim();
    }
    if (strokeAnimsRef.current.size > 0 || boxAnimsRef.current.size > 0) {
      wakeLoopRef.current();
    }
  }, [room.code, state.hEdges, state.vEdges, state.boxes]);

  // Cache static paper texture background
  useEffect(() => {
    const dpr = getEffectiveDpr();
    const w = Math.max(1, Math.floor(stageSize.width * dpr));
    const h = Math.max(1, Math.floor(stageSize.height * dpr));

    const off = paperCanvasRef.current || document.createElement('canvas');
    if (off.width !== w || off.height !== h) {
      off.width = w;
      off.height = h;
    }
    const ctx = off.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  }, [getEffectiveDpr, stageSize.width, stageSize.height, metrics.originY, palette]);

  // Rebuild static board layer
  const rebuildStaticLayer = useCallback(() => {
    const dpr = getEffectiveDpr();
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

    const isFounderSeat = (seat: DotsPlayerSeat) => {
      const pl = playersBySeat.get(seat);
      return Boolean(
        pl?.isFounder &&
          pl.founderEffectsEnabled !== false &&
          settings.founderEffectsEnabled !== false
      );
    };
    const founderInk = palette.darkSurface ? '#F3ECEA' : '#0B0608';
    const founderCrimson = '#DC2626';

    const boxCols = state.cols - 1;
    const outlineWidth = Math.max(1.2, metrics.lineWidth * 0.42);
    const drawBoxLabel = metrics.step >= 18;
    const boxFontPx = Math.max(9, Math.round(metrics.step * 0.34));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    state.boxes.forEach((seat, idx) => {
      if (seat === null) return;
      const cr = Math.floor(idx / boxCols);
      const cc = idx % boxCols;
      const dr = metrics.rotated ? cc : cr;
      const dc = metrics.rotated ? cr : cc;

      const bx = metrics.originX + dc * metrics.step;
      const by = metrics.originY + dr * metrics.step;
      const seatPal = getSeatPalette(seat);
      const founderBox = isFounderSeat(seat);
      const fill = founderBox
        ? hexToRgba(founderInk, palette.darkSurface ? 0.22 : 0.14)
        : seatPal.box;
      const strokeColor = founderBox ? founderCrimson : seatPal.stroke;

      ctx.globalAlpha = 1;
      ctx.fillStyle = fill;
      ctx.fillRect(bx + 2, by + 2, metrics.step - 4, metrics.step - 4);

      ctx.strokeStyle = founderBox ? founderCrimson : palette.completedBoxOutlineColor;
      ctx.globalAlpha = founderBox ? 0.85 : 0.72;
      ctx.lineWidth = founderBox ? outlineWidth + 0.5 : outlineWidth;
      ctx.strokeRect(bx + 2.5, by + 2.5, metrics.step - 5, metrics.step - 5);

      ctx.strokeStyle = founderBox ? '#090507' : strokeColor;
      ctx.globalAlpha = founderBox ? 0.28 : 0.2;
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

      if (drawBoxLabel) {
        ctx.fillStyle = founderBox ? founderInk : strokeColor;
        ctx.globalAlpha = 0.94;
        ctx.font = `${founderBox ? 'italic ' : ''}700 ${boxFontPx}px "Patrick Hand", sans-serif`;
        ctx.fillText(getSeatBoxLabel(seat), bx + metrics.step / 2, by + metrics.step / 2);
      }
    });
    ctx.globalAlpha = 1;

    const drawSettledList = (type: 'h' | 'v', edges: Array<DotsPlayerSeat | null>) => {
      edges.forEach((seat, idx) => {
        if (seat === null) return;
        const key = `${type}:${idx}`;
        if (strokeAnimsRef.current.has(key)) return;
        const [d1, d2] = canonicalEdgeToDisplayDots(type, idx, state.cols, metrics.rotated);
        const pA = displayDotToCanvasPoint(d1, metrics);
        const pB = displayDotToCanvasPoint(d2, metrics);
        const isLast = state.lastEdge?.type === type && state.lastEdge.index === idx;
        const founderEdge = isFounderSeat(seat);
        const color = isLast
          ? founderEdge
            ? '#DC2626'
            : palette.selectedLineColor
          : founderEdge
            ? founderInk
            : getSeatPalette(seat).stroke;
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
  }, [getEffectiveDpr, getSeatBoxLabel, getSeatPalette, metrics, palette, playersBySeat, settings.founderEffectsEnabled, stageSize.height, stageSize.width, state.boxes, state.cols, state.hEdges, state.lastEdge, state.vEdges]);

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
      const dpr = getEffectiveDpr();
      const targetW = Math.max(1, Math.floor(stageSize.width * dpr));
      const targetH = Math.max(1, Math.floor(stageSize.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (paperCanvasRef.current) {
        ctx.drawImage(paperCanvasRef.current, 0, 0, stageSize.width, stageSize.height);
      } else {
        ctx.clearRect(0, 0, stageSize.width, stageSize.height);
      }
      if (staticCanvasRef.current) {
        ctx.drawImage(staticCanvasRef.current, 0, 0, stageSize.width, stageSize.height);
      }

      let hasActiveAnimations = false;
      let settledAnyStroke = false;

      for (const [key, anim] of strokeAnimsRef.current.entries()) {
        const elapsed = now - anim.startedAt;
        const duration = settings.animationsEnabled ? 280 : 1;
        const progress = Math.min(1, elapsed / duration);
        const [d1, d2] = canonicalEdgeToDisplayDots(anim.type, anim.index, state.cols, metrics.rotated);
        const pA = displayDotToCanvasPoint(d1, metrics);
        const pB = displayDotToCanvasPoint(d2, metrics);
        const animPlayer = playersBySeat.get(anim.seat);
        const isFounderStroke = Boolean(
          animPlayer?.isFounder &&
            animPlayer.founderEffectsEnabled !== false &&
            settings.founderEffectsEnabled !== false
        );
        const color = isFounderStroke
          ? palette.darkSurface
            ? '#F3ECEA'
            : '#0B0608'
          : getSeatPalette(anim.seat).stroke;

        // Sharp black-fire & controlled crimson ink sheath under verified Founder lines
        if (isFounderStroke && settings.animationsEnabled) {
          const curX = pA.x + (pB.x - pA.x) * progress;
          const curY = pA.y + (pB.y - pA.y) * progress;
          ctx.save();
          ctx.strokeStyle = '#090507';
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = metrics.lineWidth + 8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(curX, curY);
          ctx.stroke();

          ctx.strokeStyle = '#DC2626';
          ctx.globalAlpha = 0.56;
          ctx.lineWidth = metrics.lineWidth + 3.5;
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          ctx.lineTo(curX, curY);
          ctx.stroke();
          ctx.restore();
        }

        drawColoredPencilSegment(ctx, pA.x, pA.y, pB.x, pB.y, color, progress, hashEdgeSeed(key), metrics.lineWidth, true);

        // Animated coloured-pencil tip gliding from Dot A -> Dot B
        if (settings.animationsEnabled && progress > 0 && progress < 1) {
          const tipX = pA.x + (pB.x - pA.x) * progress;
          const tipY = pA.y + (pB.y - pA.y) * progress;
          ctx.save();
          // Trailing irregular obsidian/crimson flame wisps flowing from Dot A -> pencil tip
          for (let orb = 1; orb <= 3; orb++) {
            const tp = Math.max(0, progress - orb * 0.11);
            const ox = pA.x + (pB.x - pA.x) * tp;
            const oy = pA.y + (pB.y - pA.y) * tp;
            const sway = Math.sin(now * 0.018 + orb * 2.1) * (isFounderStroke ? 2.4 : 1.2);
            const sz = Math.max(1.5, (isFounderStroke ? 5.2 : 3.6) - orb * 0.9);
            ctx.fillStyle = isFounderStroke
              ? orb === 1
                ? '#DC2626'
                : '#090507'
              : palette.selectedLineColor;
            ctx.globalAlpha = (1 - orb * 0.24) * (isFounderStroke ? 0.80 : 0.55);
            ctx.beginPath();
            if (isFounderStroke) {
              ctx.moveTo(ox, oy + sz * 0.5);
              ctx.quadraticCurveTo(ox + sz * 0.8 + sway, oy - sz * 0.3, ox + sway * 1.4, oy - sz * 1.9);
              ctx.quadraticCurveTo(ox - sz * 0.7 + sway * 0.4, oy - sz * 0.35, ox, oy + sz * 0.5);
              ctx.closePath();
            } else {
              ctx.arc(ox, oy, sz, 0, Math.PI * 2);
            }
            ctx.fill();
          }
          ctx.translate(tipX, tipY);
          ctx.rotate(-Math.PI / 4);
          // Crisp ink contact flare at nib
          ctx.fillStyle = isFounderStroke ? '#DC2626' : color;
          ctx.globalAlpha = isFounderStroke ? 0.72 : 0.48;
          ctx.beginPath();
          ctx.arc(0, 0, isFounderStroke ? 7.0 : 5.4, 0, Math.PI * 2);
          ctx.fill();
          // Tiny angled coloured-pencil nib graphic
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(10, -3.5);
          ctx.lineTo(10, 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#F5DEB3';
          ctx.fillRect(10, -3.5, 4, 7);
          ctx.fillStyle = isFounderStroke ? '#991B1B' : '#1E242B';
          ctx.fillRect(14, -3.5, 7, 7);
          ctx.restore();
        }

        if (progress >= 1) {
          if (settings.animationsEnabled) {
            sparkleBurstsRef.current.push({
              x: pB.x,
              y: pB.y,
              color: isFounderStroke ? '#DC2626' : color,
              secondary: isFounderStroke ? '#0B0608' : palette.selectedLineColor,
              startedAt: now,
              isFounder: isFounderStroke,
            });
          }
          strokeAnimsRef.current.delete(key);
          settledAnyStroke = true;
        } else {
          hasActiveAnimations = true;
        }
      }

      // Render subtle organic flame-curl/sparkle finish bursts (compact in place to avoid GC churn)
      if (sparkleBurstsRef.current.length > 0) {
        const bursts = sparkleBurstsRef.current;
        let writeIdx = 0;
        for (let b = 0; b < bursts.length; b++) {
          const burst = bursts[b];
          const t = (now - burst.startedAt) / (burst.isFounder ? 580 : 320);
          if (t >= 1) continue;
          const count = burst.isFounder ? 9 : 7;
          const maxR = burst.isFounder ? 30 : 18;
          for (let i = 0; i < count; i++) {
            const jitter = Math.sin(i * 12.7 + burst.startedAt * 0.01) * (burst.isFounder ? 0.34 : 0.08);
            const angle = (Math.PI * 2 * i) / count + jitter + t * (burst.isFounder ? 0.65 : 0.3);
            const dist = maxR * (1 - Math.pow(1 - t, 2.3)) * (burst.isFounder ? 0.72 + (i % 3) * 0.2 : 1);
            const px = burst.x + Math.cos(angle) * dist;
            const py = burst.y + Math.sin(angle) * dist - (burst.isFounder ? t * 14 : 0);
            ctx.globalAlpha = (1 - t) * (burst.isFounder ? 0.90 : 0.65);
            ctx.fillStyle = i % 3 === 0 ? burst.color : burst.secondary;
            ctx.beginPath();
            if (burst.isFounder) {
              const s = (4.6 - (i % 3) * 0.9) * (1 - t * 0.55);
              ctx.moveTo(px, py + s * 0.6);
              ctx.quadraticCurveTo(px + s * 0.75, py - s * 0.4, px + Math.sin(i * 3.1) * s * 0.5, py - s * 1.9);
              ctx.quadraticCurveTo(px - s * 0.7, py - s * 0.45, px, py + s * 0.6);
              ctx.closePath();
            } else {
              ctx.arc(px, py, 1.9 * (1 - t * 0.45), 0, Math.PI * 2);
            }
            ctx.fill();
          }
          bursts[writeIdx++] = burst;
          hasActiveAnimations = true;
        }
        ctx.globalAlpha = 1;
        bursts.length = writeIdx;
      }

      if (settledAnyStroke) {
        rebuildStaticLayer();
      }

      const boxCols = state.cols - 1;
      for (const [boxIdx, anim] of boxAnimsRef.current.entries()) {
        const elapsed = now - anim.startedAt;
        const duration = settings.animationsEnabled ? 340 : 1;
        const t = Math.min(1, elapsed / duration);
        const easeOut = 1 - Math.pow(1 - t, 3);
        const cr = Math.floor(boxIdx / boxCols);
        const cc = boxIdx % boxCols;
        const dr = metrics.rotated ? cc : cr;
        const dc = metrics.rotated ? cr : cc;
        const cx = metrics.originX + (dc + 0.5) * metrics.step;
        const cy = metrics.originY + (dr + 0.5) * metrics.step;
        const seatPal = getSeatPalette(anim.seat);
        const boxOwner = playersBySeat.get(anim.seat);
        const isFounderBoxAnim = Boolean(
          boxOwner?.isFounder &&
            boxOwner.founderEffectsEnabled !== false &&
            settings.founderEffectsEnabled !== false
        );
        const boxFill = isFounderBoxAnim
          ? hexToRgba('#0B0608', palette.darkSurface ? 0.36 : 0.22)
          : seatPal.box;

        ctx.save();
        ctx.fillStyle = boxFill;
        ctx.globalAlpha = (1 - t * 0.4) * 0.9;
        const innerR = metrics.step * 0.44 * easeOut;
        ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

        ctx.strokeStyle = isFounderBoxAnim ? '#DC2626' : palette.completedBoxOutlineColor;
        ctx.globalAlpha = (1 - t) * (isFounderBoxAnim ? 0.95 : 0.82);
        ctx.lineWidth = isFounderBoxAnim ? 2.8 : 2.4;
        const r = metrics.step * (0.28 + easeOut * 0.36);
        ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);

        // Crisp black-fire corner flare when a verified Founder claims a box
        if (isFounderBoxAnim && settings.animationsEnabled) {
          const outerR = metrics.step * (0.36 + easeOut * 0.44);
          ctx.strokeStyle = '#090507';
          ctx.globalAlpha = (1 - t) * 0.72;
          ctx.lineWidth = 2;
          ctx.strokeRect(cx - outerR, cy - outerR, outerR * 2, outerR * 2);
        }
        ctx.restore();

        if (t >= 1) {
          boxAnimsRef.current.delete(boxIdx);
        } else {
          hasActiveAnimations = true;
        }
      }

      const drag = activeDragRef.current;
      if (drag && canDrawOnCanvas) {
        hasActiveAnimations = true;
        const startPt = displayDotToCanvasPoint(drag.anchor, metrics);
        const myColor = getSeatPalette(activeSeat).stroke;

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
          if (isTarget) {
            ctx.fillStyle = palette.selectedLineColor;
            ctx.globalAlpha = 0.22;
            ctx.beginPath();
            ctx.arc(nPt.x, nPt.y, metrics.dotRadius + 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
          ctx.strokeStyle = isTarget ? myColor : palette.guideInk;
          ctx.lineWidth = isTarget ? 2.6 : 1.5;
          ctx.beginPath();
          ctx.arc(nPt.x, nPt.y, isTarget ? metrics.dotRadius + 6 : metrics.dotRadius + 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.fillStyle = myColor;
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, metrics.dotRadius + 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = myColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(startPt.x, startPt.y, metrics.dotRadius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (drag.snapTarget) {
          const endPt = displayDotToCanvasPoint(drag.snapTarget, metrics);
          drawColoredPencilSegment(
            ctx,
            startPt.x,
            startPt.y,
            endPt.x,
            endPt.y,
            palette.selectedLineColor,
            1,
            1337,
            metrics.lineWidth + 0.8,
            true
          );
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

      if (hasActiveAnimations && !isAnimationSystemPaused()) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const wake = () => {
      if (disposed || rafId !== 0) return;
      if (isAnimationSystemPaused()) return;
      rafId = requestAnimationFrame(renderFrame);
    };

    const unsubscribePause = subscribeAnimationPaused((paused) => {
      if (paused) {
        if (rafId !== 0) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        wake();
      }
    });

    wakeLoopRef.current = wake;
    wake();

    return () => {
      disposed = true;
      unsubscribePause();
      wakeLoopRef.current = () => {};
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [
    activeSeat,
    canDrawOnCanvas,
    getEffectiveDpr,
    getSeatPalette,
    isDisplayEdgeAvailable,
    metrics,
    ownSeat,
    palette,
    playersBySeat,
    rebuildStaticLayer,
    settings.animationsEnabled,
    settings.founderEffectsEnabled,
    stageSize.height,
    stageSize.width,
    state.cols,
  ]);

  const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>, cachedRect?: DOMRect | null) => {
    const rect = cachedRect ?? e.currentTarget.getBoundingClientRect();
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
    if (!canDrawOnCanvas) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const cachedRect = e.currentTarget.getBoundingClientRect();
    const { x, y } = getLocalCoords(e, cachedRect);
    const touchedDot = findTouchedDot(x, y, metrics);
    if (!touchedDot) return;

    soundEngine.playDotSelect();
    e.currentTarget.setPointerCapture(e.pointerId);
    activeDragRef.current = {
      pointerId: e.pointerId,
      anchor: touchedDot,
      pointerX: x,
      pointerY: y,
      snapTarget: null,
      invalidTip: false,
      cachedRect,
    };
    wakeLoopRef.current();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { x, y } = getLocalCoords(e, drag.cachedRect);
    evaluatePatternDrag(x, y);
    wakeLoopRef.current();
  };

  const finishDrag = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    const drag = activeDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!cancelled && canDrawOnCanvas) {
      const { x, y } = getLocalCoords(e, drag.cachedRect);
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
          soundEngine.playLineEnergy();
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
      soundEngine.playConfirm();
      setCopiedCode(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const activePlayer = players.find((p) => p.seat === state.turnSeat);
  const winnerPlayer =
    state.winnerSeat !== null ? players.find((p) => p.seat === state.winnerSeat) ?? null : null;
  const tiedWinners =
    state.winners && state.winners.length > 1
      ? players.filter((p) => state.winners!.includes(p.seat))
      : [];

  const turnOwnerLabel =
    room.status === 'finished'
      ? state.isDraw || state.winnerSeat === null
        ? tiedWinners.length > 1
          ? `Tie (${tiedWinners.length})`
          : 'Draw'
        : !isLocalPassAndPlay && state.winnerSeat === ownSeat
          ? 'You Win!'
          : `${winnerPlayer?.name || 'Winner'} Wins`
      : isLocalPassAndPlay
        ? `${activePlayer?.name || `P${state.turnSeat + 1}`}'s Turn`
        : isMyTurn
          ? 'Your Turn'
          : `${activePlayer?.name || 'Opponent'} Turn`;

  const leaderboard = useMemo(
    () =>
      [...players].sort(
        (a, b) => (state.scores[b.seat] ?? 0) - (state.scores[a.seat] ?? 0)
      ),
    [players, state.scores]
  );
  const showZoomControls = state.dotCount >= 100;

  return (
    <div
      data-gameplay-area="true"
      data-glass-crack-ignore="true"
      data-game-id="dotsandboxes"
      className="fixed inset-0 h-[100dvh] w-[100dvw] overflow-hidden bg-[#FBF6EC] text-[#1E242B] flex flex-col lg:flex-row select-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      {/* Adaptive Top HUD on mobile / Left HUD panel on landscape desktop */}
      <aside className="shrink-0 bg-[#FFFDF9]/95 border-b-2 lg:border-b-0 lg:border-r-2 border-[#1E242B] px-2.5 sm:px-3 py-2 lg:w-72 lg:p-4 flex flex-col gap-2 lg:gap-3.5 z-20">
        {/* Top row on mobile: Turn badge + compact Zoom/Pause actions */}
        <div className="flex items-center justify-between gap-2">
          <div
            key={turnOwnerLabel}
            className={`px-2.5 py-1 rounded-lg border text-[11px] sm:text-xs font-bold uppercase tracking-wider animate-turn-pop truncate ${
              isMyTurn
                ? 'bg-[#ECFDF5] border-[#1E7F6B] text-[#1E7F6B]'
                : 'bg-[#F1E8D5] border-[#1E242B]/35 text-[#4F5965]'
            }`}
          >
            {turnOwnerLabel}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {p2pStatus && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  p2pStatus.onOpenReconnect();
                }}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-bold cursor-pointer min-h-[34px] shrink-0 ${
                  p2pStatus.connectionState === 'connected'
                    ? 'border-emerald-500/60 bg-emerald-500/18 text-emerald-950'
                    : 'border-amber-500/70 bg-amber-400/30 text-amber-950'
                }`}
                title="Direct P2P connection status / reconnect"
              >
                <QrCode className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {p2pStatus.connectionState === 'connected'
                    ? p2pStatus.latencyMs !== null
                      ? `${p2pStatus.latencyMs}ms`
                      : 'P2P'
                    : 'Retry'}
                </span>
              </button>
            )}
            {showZoomControls && (
              <div className="flex items-center rounded-lg border border-[#1E242B]/35 bg-[#FBF6EC] overflow-hidden text-[11px] font-bold">
                {([1, 1.5, 2] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => {
                      soundEngine.playOptionSelect();
                      setZoom(level);
                      if (level === 1) setPanMode(false);
                    }}
                    className={`px-2 py-1 cursor-pointer transition-colors ${
                      zoom === level
                        ? 'bg-[#1D63B8] text-[#FFFDF9]'
                        : 'text-[#4F5965] hover:bg-[#EFE4CC]'
                    }`}
                    title={level === 1 ? 'Fit full grid' : `Zoom ${level}x`}
                  >
                    {level === 1 ? 'Fit' : `${level}×`}
                  </button>
                ))}
              </div>
            )}

            {zoom > 1 && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playToggle(!panMode);
                  setPanMode((v) => !v);
                }}
                aria-label={panMode ? 'Switch to draw mode' : 'Switch to pan mode'}
                className={`paper-btn px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer min-h-[34px] ${
                  panMode ? 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]' : 'bg-[#DBEAFE] border-[#1D63B8] text-[#1D63B8]'
                }`}
              >
                {panMode ? <Move className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                <span>{panMode ? 'Pan' : 'Draw'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundEngine.playMenuOpen();
                setPauseOpen(true);
              }}
              aria-label="Pause and settings"
              className="lg:hidden paper-btn p-1.5 bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#1E242B] flex items-center justify-center cursor-pointer min-h-[34px] min-w-[34px]"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="hidden lg:flex items-center justify-between text-xs text-[#5B6472] px-1">
          <span>
            {state.dotCount} Dots · {playerCount}P
          </span>
          {!isNonMultiplayer ? (
            <span className="font-mono font-bold">Code {room.code}</span>
          ) : (
            <span className="font-semibold text-[#1E7F6B]">
              {isRobotMode ? 'Offline Robot' : 'Offline Pass & Play'}
            </span>
          )}
        </div>

        {/* Dynamic 2-4 Player Scoreboard */}
        <div
          className={
            playerCount > 2
              ? 'grid grid-cols-2 lg:grid-cols-1 gap-1.5 lg:gap-2'
              : 'grid grid-cols-2 lg:grid-cols-1 gap-2'
          }
        >
          {players.map((p) => {
            const seatPal = getSeatPalette(p.seat);
            const isActive = state.turnSeat === p.seat && room.status === 'playing';
            const score = state.scores[p.seat] ?? 0;
            const isFounderCard = Boolean(p.isFounder);
            return (
              <div
                key={p.id}
                data-founder-seat={isFounderCard ? 'true' : undefined}
                className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl border-2 transition-colors min-w-0 ${
                  isFounderCard ? 'founder-castle-card text-white' : ''
                } ${isFounderCard && isActive ? 'bf-active-seat' : ''}`}
                style={
                  isFounderCard
                    ? {
                        borderColor: isActive ? '#EF4444' : 'rgba(220, 38, 38, 0.58)',
                      }
                    : isActive
                      ? {
                          backgroundColor: hexToRgba(seatPal.stroke, 0.14),
                          borderColor: seatPal.stroke,
                        }
                      : {
                          backgroundColor: '#FBF6EC',
                          borderColor: 'rgba(30, 36, 43, 0.25)',
                        }
                }
              >
                {isFounderCard ? (
                  <BlackFirePhotoFrame
                    name={p.name}
                    avatarUrl={p.avatarUrl ?? 'preset:dragon-crimson'}
                    avatarColor={p.avatarColor || '#7F1D1D'}
                    isFounder
                    tier={resolveFounderBorderTier(p)}
                    size="xs"
                    animationsEnabled={settings.animationsEnabled}
                    eager
                  />
                ) : (
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seatPal.stroke }}
                  />
                )}
                <span
                  className={`relative z-10 text-[11px] sm:text-xs font-bold break-words ${
                    isFounderCard ? 'font-crest text-white' : ''
                  }`}
                >
                  {p.name}
                </span>
                {isFounderCard && <FounderBadge label={p.founderBadge} size="xs" compact />}
                <span
                  key={`p${p.seat}-score-${score}`}
                  className="relative z-10 ml-auto font-display text-lg sm:text-xl font-bold tabular-nums animate-score-bump shrink-0"
                  style={{ color: isFounderCard ? '#FCA5A5' : seatPal.stroke }}
                >
                  {score}
                </span>
              </div>
            );
          })}
        </div>

        {hasBot && (
          <div className="hidden lg:block">
            <DotBotFace
              mood={state.botMood}
              difficulty={state.botDifficulty || room.options.botDifficulty || 'normal'}
              message={state.botMessage}
              compact
            />
          </div>
        )}

        <div className="hidden lg:flex items-center gap-1.5 mt-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playMenuOpen();
              setPauseOpen(true);
            }}
            aria-label="Pause and settings"
            className="paper-btn w-full py-2.5 px-3 bg-[#FFFDF9] hover:bg-[#F7F0E1] text-[#1E242B] flex items-center justify-center gap-2 cursor-pointer min-h-[42px]"
          >
            <Pause className="w-4 h-4" />
            <span className="text-xs font-bold">Pause &amp; Paper</span>
          </button>
        </div>
      </aside>

      {/* Maximum-Size Paper Game Stage (scrollable when zoomed > 1x) */}
      <main
        ref={stageRef}
        className={`relative flex-1 min-h-0 min-w-0 ${
          zoom > 1 ? 'overflow-auto' : 'overflow-hidden flex items-center justify-center'
        }`}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          style={{
            width: stageSize.width,
            height: stageSize.height,
            boxShadow: `inset 0 0 0 3px ${hexToRgba(palette.boardBorderColor, 0.75)}`,
          }}
          className={`block select-none ${
            panMode && zoom > 1
              ? 'touch-pan-x touch-pan-y cursor-grab'
              : 'touch-none cursor-crosshair'
          }`}
        />
        {showZoomControls && zoom === 1 && state.dotCount >= 200 && (
          <div className="pointer-events-none absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-[#0B1220]/80 text-[#F1F5F9] text-[10px] font-semibold inline-flex items-center gap-1">
            <ZoomIn className="w-3 h-3" />
            <span>Use 1.5× / 2× to zoom in</span>
          </div>
        )}
      </main>

      {pauseOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/82 backdrop-blur-[6px] flex items-center justify-center p-4">
          <div
            style={{ backgroundColor: 'rgba(11, 18, 32, 0.96)' }}
            className="w-full max-w-sm rounded-2xl border border-slate-700/80 shadow-2xl p-5 sm:p-6 space-y-4 text-slate-100 animate-paper-settle"
          >
            <div className="flex items-center justify-between border-b border-slate-700/70 pb-3 gap-2">
              <div>
                <h2 className="font-display text-2xl font-bold text-white">Sketchpad Menu</h2>
                <p className="text-[11px] text-slate-400">
                  {state.dotCount} Dots · {playerCount} Players
                </p>
              </div>
              {!isNonMultiplayer && (
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-mono font-bold text-slate-100 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{room.code}</span>
                </button>
              )}
            </div>

            <div className="space-y-3">
              {isNonMultiplayer && onSwitchToOnline && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setPauseOpen(false);
                    onSwitchToOnline();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-400/50 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Play Multiplayer</span>
                </button>
              )}
              {!isNonMultiplayer && onSwitchToOffline && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setPauseOpen(false);
                    onSwitchToOffline();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/50 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <WifiOff className="w-4 h-4" />
                  <span>Switch to Offline Mode</span>
                </button>
              )}

              <div className="flex items-center justify-between text-sm font-semibold text-slate-200">
                <span>Paper Surface</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playOptionSelect();
                      onUpdateSettings({ ...settings, dotsPaperTheme: 'cream' });
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      settings.dotsPaperTheme === 'cream'
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    Cream
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playOptionSelect();
                      onUpdateSettings({ ...settings, dotsPaperTheme: 'obsidian' });
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                      settings.dotsPaperTheme === 'obsidian'
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    Charcoal
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextEnabled = !settings.soundEnabled;
                  const next = { ...settings, soundEnabled: nextEnabled };
                  soundEngine.updateSettings(next);
                  soundEngine.playToggle(nextEnabled);
                  onUpdateSettings(next);
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-slate-100 flex items-center justify-between cursor-pointer transition-colors"
              >
                <span>Sound &amp; Pencil Audio</span>
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-sky-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
              </button>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playMenuClose();
                  setPauseOpen(false);
                }}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-400/50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors min-h-[44px]"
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
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-rose-950/80 border border-rose-500/40 text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Exit to Notebook Hub</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {room.status === 'finished' && !pauseOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/82 backdrop-blur-[6px] flex items-center justify-center p-4">
          <div
            style={{ backgroundColor: 'rgba(11, 18, 32, 0.96)' }}
            className="w-full max-w-sm rounded-2xl border border-slate-700/80 shadow-2xl p-6 text-center space-y-4 text-slate-100 animate-paper-settle"
          >
            <div
              className="w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center"
              style={{
                backgroundColor: hexToRgba(palette.winningColor, 0.2),
                borderColor: palette.winningColor,
                color: palette.winningColor,
              }}
            >
              <Trophy className="w-7 h-7" />
            </div>
            {state.isDraw || state.winnerSeat === null ? (
              <DrawSketchCelebration className="w-32 h-16 mx-auto" />
            ) : !isLocalPassAndPlay && state.winnerSeat === ownSeat ? (
              <VictorySketchCelebration className="w-32 h-16 mx-auto" />
            ) : isLocalPassAndPlay ? (
              <VictorySketchCelebration className="w-32 h-16 mx-auto" />
            ) : (
              <DefeatSketchEncouragement className="w-32 h-16 mx-auto" />
            )}
            <div>
              <h2 className="font-display text-3xl font-bold text-white">
                {state.isDraw || state.winnerSeat === null
                  ? tiedWinners.length > 1
                    ? 'Multi-Way Tie!'
                    : 'Sketchbook Draw!'
                  : !isLocalPassAndPlay && state.winnerSeat === ownSeat
                    ? 'You Won!'
                    : `${winnerPlayer?.name || 'Winner'} Wins!`}
              </h2>
              {winnerPlayer?.isFounder && (
                <div className="mt-1.5 flex justify-center">
                  <FounderBadge size="xs" />
                </div>
              )}
            </div>

            <div className="space-y-1.5 text-left">
              {leaderboard.map((p, idx) => {
                const seatPal = getSeatPalette(p.seat);
                const isWinner =
                  state.winnerSeat === p.seat || (state.winners?.includes(p.seat) ?? false);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-sm ${
                      isWinner
                        ? 'bg-slate-800/95 border-amber-400/60 text-white'
                        : 'bg-slate-900/90 border-slate-700/70 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-mono font-bold text-slate-400 w-4">
                        #{idx + 1}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seatPal.stroke }}
                      />
                      <span className="font-semibold break-words">{p.name}</span>
                      {p.isFounder && <FounderBadge label={p.founderBadge} size="xs" compact />}
                    </div>
                    <span className="font-display text-xl font-bold tabular-nums shrink-0" style={{ color: seatPal.stroke }}>
                      {state.scores[p.seat] ?? 0}
                    </span>
                  </div>
                );
              })}
            </div>

            {hasBot && (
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
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-400/50 text-white text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Rematch</span>
              </button>
              <button
                type="button"
                onClick={onLeave}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-sm font-semibold cursor-pointer min-h-[44px]"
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
