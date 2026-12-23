import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createGlassCrack,
  GLASS_CRACK_DURATION_MS,
  GLASS_CRACK_PATTERNS,
  GLASS_CRACK_TIMING_MS,
  GlassCrackLayer,
  GlobalGlassCrackOverlay,
  MAX_SIMULTANEOUS_GLASS_CRACKS,
} from '../src/components/GlassCrackOverlay.tsx';
import {
  ALL_GLASS_FRACTURE_STYLES,
  classifyGlassImpact,
  generateGlassFracturePlan,
} from '../src/utils/glassFractureEngine.ts';
import { SoundEngine } from '../src/utils/sound.ts';

describe('Scroll-Locked Procedural 10-Style Glass Fracture System', () => {
  it('implements all 10 distinct fracture archetypes with bounded, transparent geometry', () => {
    expect(ALL_GLASS_FRACTURE_STYLES).toHaveLength(10);
    const signatures = new Set<string>();

    ALL_GLASS_FRACTURE_STYLES.forEach((style, idx) => {
      const localX = style === 'corner-impact' ? 12 : style === 'asymmetric-edge' ? 10 : 140;
      const localY = style === 'corner-impact' ? 12 : 100;
      const plan = generateGlassFracturePlan({
        localX,
        localY,
        width: 280,
        height: 200,
        seed: (idx + 1) * 313,
        forceStyle: style,
      });

      expect(plan.style).toBe(style);
      expect(plan.segments.length).toBeGreaterThanOrEqual(5);
      expect(plan.caustics.length).toBeGreaterThanOrEqual(2);
      signatures.add(plan.signature);

      if (style === 'multi-origin') {
        expect(plan.extraOrigins.length).toBeGreaterThanOrEqual(1);
        expect(plan.segments.some((s) => s.kind === 'bridge')).toBe(true);
      }
      if (style === 'layered-crystal') {
        expect(plan.segments.some((s) => s.kind === 'inner-layer')).toBe(true);
      }

      // Strictly clipped inside surface bounds and completes full spread by 650ms
      const spreadLimit = GLASS_CRACK_TIMING_MS.spreadEnd / GLASS_CRACK_TIMING_MS.total + 0.005;
      for (const seg of plan.segments) {
        expect(seg.endAt).toBeLessThanOrEqual(spreadLimit);
        expect(seg.width).toBeGreaterThanOrEqual(0.55);
        for (const p of seg.points) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(280);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(200);
        }
      }

      // Strictly translucent facets (real background stays >= 86% clear, zero black/gray opaque patches)
      for (const facet of plan.facets) {
        expect(facet.alpha).toBeGreaterThan(0);
        expect(facet.alpha).toBeLessThanOrEqual(0.14);
      }
    });

    expect(signatures.size).toBe(10);
  });

  it('never repeats the previous fracture style on consecutive touches when avoidStyle is set', () => {
    let prevStyle = null;
    const seenStyles = new Set<string>();
    for (let i = 1; i <= 16; i++) {
      const plan = generateGlassFracturePlan({
        localX: 150,
        localY: 110,
        width: 300,
        height: 220,
        seed: i * 191 + 7,
        avoidStyle: prevStyle,
      });
      if (prevStyle !== null) {
        expect(plan.style).not.toBe(prevStyle);
      }
      prevStyle = plan.style;
      seenStyles.add(plan.style);
    }
    expect(seenStyles.size).toBeGreaterThanOrEqual(4);
  });

  it('classifies center, edge, and corner impacts and biases edge/corner cracks inward', () => {
    expect(classifyGlassImpact(150, 100, 300, 200).zone).toBe('center');
    expect(classifyGlassImpact(12, 100, 300, 200).zone).toBe('edge');
    expect(classifyGlassImpact(288, 12, 300, 200).zone).toBe('corner');

    const edgePlan = generateGlassFracturePlan({
      localX: 8,
      localY: 120,
      width: 300,
      height: 240,
      seed: 444,
      forceStyle: 'asymmetric-edge',
    });
    const inward = edgePlan.segments
      .filter((s) => s.kind === 'primary')
      .filter((s) => s.points[s.points.length - 1].x > edgePlan.originX + 18);
    expect(inward.length).toBeGreaterThanOrEqual(4);

    const cornerPlan = generateGlassFracturePlan({
      localX: 10,
      localY: 10,
      width: 300,
      height: 240,
      seed: 555,
      forceStyle: 'corner-impact',
    });
    const cornerPrimaries = cornerPlan.segments.filter((s) => s.kind === 'primary');
    for (const seg of cornerPrimaries) {
      const end = seg.points[seg.points.length - 1];
      expect(end.x).toBeGreaterThan(cornerPlan.originX);
      expect(end.y).toBeGreaterThan(cornerPlan.originY);
    }
  });

  it('scales cleanly across compact cells, mobile cards, and wide game boards', () => {
    const sizes = [
      { w: 44, h: 44, x: 22, y: 22 },
      { w: 320, h: 160, x: 160, y: 80 },
      { w: 720, h: 540, x: 360, y: 270 },
    ];
    for (const s of sizes) {
      const plan = generateGlassFracturePlan({
        localX: s.x,
        localY: s.y,
        width: s.w,
        height: s.h,
        seed: s.w + s.h,
      });
      expect(plan.segments.length).toBeGreaterThanOrEqual(5);
      for (const seg of plan.segments) {
        for (const p of seg.points) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(s.w);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(s.h);
        }
      }
    }
  });

  it('follows the 1.5-2s natural timing phases, caps pooled slots, and mounts zero idle DOM overhead', () => {
    expect(GLASS_CRACK_TIMING_MS.impactEnd).toBe(150);
    expect(GLASS_CRACK_TIMING_MS.spreadEnd).toBe(650);
    expect(GLASS_CRACK_TIMING_MS.holdEnd).toBe(1200);
    expect(GLASS_CRACK_DURATION_MS).toBeGreaterThanOrEqual(1500);
    expect(GLASS_CRACK_DURATION_MS).toBeLessThanOrEqual(2000);
    expect(MAX_SIMULTANEOUS_GLASS_CRACKS).toBeGreaterThanOrEqual(4);
    expect(MAX_SIMULTANEOUS_GLASS_CRACKS).toBeLessThanOrEqual(6);
    // Element-attached pool mounts zero persistent full-screen DOM elements when idle
    expect(renderToStaticMarkup(createElement(GlobalGlassCrackOverlay, { enabled: false }))).toBe('');
    expect(renderToStaticMarkup(createElement(GlobalGlassCrackOverlay, { enabled: true }))).toBe('');
  });

  it('preserves standalone GlassCrackLayer SVG preview with zero opaque dark fills', () => {
    const rect = { left: 100, top: 200, width: 180, height: 120 };
    const crack = createGlassCrack(160, 240, rect, 5);
    expect(crack.x).toBe(60);
    expect(crack.y).toBe(40);
    expect(crack.plan).toBeDefined();
    expect(GLASS_CRACK_PATTERNS).toHaveLength(3);

    expect(renderToStaticMarkup(createElement(GlassCrackLayer, { crack: null }))).toBe('');
    const html = renderToStaticMarkup(createElement(GlassCrackLayer, { crack }));
    expect(html).toContain('data-glass-crack="active"');
    expect(html).toContain('data-glass-style=');
    expect(html).toContain('data-glass-zone=');
    expect(html).toContain('pointer-events-none');
    expect(html).not.toContain('feGaussianBlur');
    expect(html).not.toMatch(/fill="#000|fill="black|fill="#1E242B/i);
  });

  it('registers crystal_tinkle with cooldown anti-spam protection', () => {
    let now = 1000;
    const engine = new SoundEngine({ nowMs: () => now, isHidden: () => false });
    expect(engine.getRegisteredCues()).toContain('crystal_tinkle');
    engine.unlock();
    expect(engine.canPlay('crystal_tinkle')).toBe(true);
    (engine as unknown as { lastPlayedAt: Map<string, number> }).lastPlayedAt.set('crystal_tinkle', now);
    now += 100;
    expect(engine.canPlay('crystal_tinkle')).toBe(false);
    now += 250;
    expect(engine.canPlay('crystal_tinkle')).toBe(true);
  });
});
