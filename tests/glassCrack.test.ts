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
import {
  APPROVED_EXTERNAL_GLASS_TABS,
  APPROVED_GLASS_SURFACE_SELECTOR,
  EXCLUDED_GAME_IDS,
  GAMEPLAY_EXCLUSION_SELECTOR,
  GLASS_COMPONENT_PROFILES,
  resolveApprovedGlassSurface,
  resolveGlassComponentProfile,
  shouldEnableGlassCracks,
} from '../src/utils/glassSurfacePolicy.ts';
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
      expect(plan.thicknessPx).toBeGreaterThanOrEqual(0.9);
      expect(plan.thicknessPx).toBeLessThanOrEqual(1.65);
      expect(plan.maxRadius).toBeGreaterThanOrEqual(12);
      expect(plan.maxRadius).toBeLessThanOrEqual(68);
      expect(plan.impactCone.innerPoints.length).toBeGreaterThanOrEqual(7);
      expect(plan.impactCone.outerPoints.length).toBeGreaterThanOrEqual(7);
      expect(plan.impactCone.specks.length).toBeGreaterThanOrEqual(8);
      signatures.add(plan.signature);

      if (style === 'multi-origin') {
        expect(plan.extraOrigins.length).toBeGreaterThanOrEqual(1);
        expect(plan.segments.some((s) => s.kind === 'bridge')).toBe(true);
      }
      if (style === 'layered-crystal') {
        expect(plan.segments.some((s) => s.kind === 'inner-layer')).toBe(true);
      }

      // Strictly clipped inside surface bounds, tapered cleavage walls, and completes spread by 650ms
      const spreadLimit = GLASS_CRACK_TIMING_MS.spreadEnd / GLASS_CRACK_TIMING_MS.total + 0.005;
      for (const seg of plan.segments) {
        expect(seg.endAt).toBeLessThanOrEqual(spreadLimit);
        expect(seg.width).toBeGreaterThanOrEqual(0.28);
        expect(seg.width).toBeLessThanOrEqual(1.25);
        expect(Math.hypot(seg.cleavageNx, seg.cleavageNy)).toBeCloseTo(1, 2);
        if (seg.kind === 'primary' || seg.kind === 'fork' || seg.kind === 'tertiary') {
          expect(seg.taperStart).toBeGreaterThan(seg.taperEnd);
        }
        for (const p of seg.points) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(280);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(200);
        }
      }

      // Closed tilted shards with strictly translucent Fresnel alpha (zero black/gray opaque patches)
      expect(plan.facets.length).toBeGreaterThanOrEqual(2);
      for (const facet of plan.facets) {
        expect(facet.points.length).toBeGreaterThanOrEqual(3);
        expect(facet.alpha).toBeGreaterThan(0);
        expect(facet.alpha).toBeLessThanOrEqual(0.14);
        expect(facet.reflectivity).toBeGreaterThanOrEqual(0.08);
        expect(facet.reflectivity).toBeLessThanOrEqual(1);
        expect(Number.isFinite(facet.refractDx)).toBe(true);
        expect(Number.isFinite(facet.refractDy)).toBe(true);
        expect(facet.refractScale).toBeGreaterThan(0.98);
        expect(facet.refractScale).toBeLessThan(1.02);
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

  it('keeps micro-fractures localized and proportional across compact cells, mobile cards, and large boards', () => {
    const sizes = [
      { w: 44, h: 44, x: 22, y: 22 },
      { w: 160, h: 120, x: 80, y: 60 },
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
      // Even on very large surfaces, fracture stays fingertip-sized (no screen-spanning cracks)
      expect(plan.maxRadius).toBeLessThanOrEqual(68);
      for (const seg of plan.segments) {
        for (const p of seg.points) {
          expect(p.x).toBeGreaterThanOrEqual(0);
          expect(p.x).toBeLessThanOrEqual(s.w);
          expect(p.y).toBeGreaterThanOrEqual(0);
          expect(p.y).toBeLessThanOrEqual(s.h);
          expect(Math.hypot(p.x - plan.originX, p.y - plan.originY)).toBeLessThanOrEqual(plan.maxRadius + 2);
        }
      }
      // Impact cone stays compact (micro-spall center: max outerR 6.8 * 1.30 = 8.84 px)
      for (const p of plan.impactCone.outerPoints) {
        expect(Math.hypot(p.x - plan.originX, p.y - plan.originY)).toBeLessThanOrEqual(9);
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
    expect(html).not.toContain('glass-crack-ripple');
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

  it('strictly excludes all 8 games and fails closed outside approved external UI', () => {
    expect([...EXCLUDED_GAME_IDS].sort()).toEqual([
      '2048',
      'bingo',
      'dotsandboxes',
      'memory',
      'movies',
      'rps',
      'sixdigit',
      'tictactoe',
    ]);

    // Approved external tabs work only when outside active matches/overlays
    for (const tab of APPROVED_EXTERNAL_GLASS_TABS) {
      expect(
        shouldEnableGlassCracks({
          animationsEnabled: true,
          inActiveMatch: false,
          isDotsFullscreenActive: false,
          activeTab: tab,
          showIntro: false,
          appearanceOpen: false,
        })
      ).toBe(true);
    }

    // Active match, Dots fullscreen, intro, appearance, animations off, or unknown tab MUST disable
    expect(
      shouldEnableGlassCracks({ animationsEnabled: true, inActiveMatch: true, activeTab: 'dashboard' })
    ).toBe(false);
    expect(
      shouldEnableGlassCracks({
        animationsEnabled: true,
        inActiveMatch: false,
        isDotsFullscreenActive: true,
        activeTab: 'dashboard',
      })
    ).toBe(false);
    expect(
      shouldEnableGlassCracks({ animationsEnabled: false, inActiveMatch: false, activeTab: 'dashboard' })
    ).toBe(false);
    expect(
      shouldEnableGlassCracks({
        animationsEnabled: true,
        inActiveMatch: false,
        activeTab: 'dashboard',
        showIntro: true,
      })
    ).toBe(false);
    expect(
      shouldEnableGlassCracks({
        animationsEnabled: true,
        inActiveMatch: false,
        activeTab: 'dashboard',
        appearanceOpen: true,
      })
    ).toBe(false);
    expect(
      shouldEnableGlassCracks({ animationsEnabled: true, inActiveMatch: false, activeTab: 'unknown-screen' })
    ).toBe(false);
  });

  it('enforces DOM allowlist and lets gameplay exclusion override approved markers', () => {
    const origElement = globalThis.Element;
    const origHTMLElement = globalThis.HTMLElement;
    const origHTMLButtonElement = globalThis.HTMLButtonElement;

    class MockElement {
      attrs: Record<string, string>;
      excluded: boolean;
      approved: boolean;
      disabled = false;
      constructor(opts: { attrs?: Record<string, string>; excluded?: boolean; approved?: boolean; disabled?: boolean }) {
        this.attrs = opts.attrs ?? {};
        this.excluded = Boolean(opts.excluded);
        this.approved = Boolean(opts.approved);
        this.disabled = Boolean(opts.disabled);
      }
      getAttribute(name: string): string | null {
        return this.attrs[name] ?? null;
      }
      closest(selector: string): MockElement | null {
        if (selector === GAMEPLAY_EXCLUSION_SELECTOR) return this.excluded ? this : null;
        if (selector === APPROVED_GLASS_SURFACE_SELECTOR) return this.approved ? this : null;
        return null;
      }
    }
    class MockHTMLElement extends MockElement {}
    class MockHTMLButtonElement extends MockHTMLElement {}

    globalThis.Element = MockElement as unknown as typeof Element;
    globalThis.HTMLElement = MockHTMLElement as unknown as typeof HTMLElement;
    globalThis.HTMLButtonElement = MockHTMLButtonElement as unknown as typeof HTMLButtonElement;

    try {
      const approvedBtn = new MockHTMLButtonElement({ approved: true });
      const excludedEvenIfApproved = new MockHTMLButtonElement({ approved: true, excluded: true });
      const randomCard = new MockHTMLElement({ approved: false, excluded: false });
      const ignoredBtn = new MockHTMLButtonElement({
        approved: true,
        attrs: { 'data-glass-crack-ignore': 'true' },
      });
      const disabledBtn = new MockHTMLButtonElement({ approved: true, disabled: true });

      // Approved external surface passes only under external-ui context
      expect(resolveApprovedGlassSurface(approvedBtn as unknown as EventTarget, 'external-ui')).toBe(approvedBtn);
      // Fail-closed under gameplay, null, or missing context
      expect(resolveApprovedGlassSurface(approvedBtn as unknown as EventTarget, 'gameplay')).toBeNull();
      expect(resolveApprovedGlassSurface(approvedBtn as unknown as EventTarget, null)).toBeNull();
      expect(resolveApprovedGlassSurface(approvedBtn as unknown as EventTarget, undefined)).toBeNull();
      // Gameplay exclusion always wins even if an element claims data-glass-surface="approved"
      expect(resolveApprovedGlassSurface(excludedEvenIfApproved as unknown as EventTarget, 'external-ui')).toBeNull();
      // Unapproved generic elements are rejected
      expect(resolveApprovedGlassSurface(randomCard as unknown as EventTarget, 'external-ui')).toBeNull();
      // Explicitly ignored and disabled controls are rejected
      expect(resolveApprovedGlassSurface(ignoredBtn as unknown as EventTarget, 'external-ui')).toBeNull();
      expect(resolveApprovedGlassSurface(disabledBtn as unknown as EventTarget, 'external-ui')).toBeNull();
    } finally {
      globalThis.Element = origElement;
      globalThis.HTMLElement = origHTMLElement;
      globalThis.HTMLButtonElement = origHTMLButtonElement;
    }
  });

  it('resolves per-component external glass profiles within the 1.5–2.0s band', () => {
    const profileIds = Object.keys(GLASS_COMPONENT_PROFILES);
    expect(profileIds).toEqual(
      expect.arrayContaining([
        'nav-button',
        'game-card',
        'cta-button',
        'panel-card',
        'modal-button',
        'compact-control',
        'chip',
      ])
    );
    for (const p of Object.values(GLASS_COMPONENT_PROFILES)) {
      expect(p.durationMs).toBeGreaterThanOrEqual(1500);
      expect(p.durationMs).toBeLessThanOrEqual(2000);
      expect(p.reachScale).toBeGreaterThan(0.5);
      expect(p.reachScale).toBeLessThanOrEqual(1.1);
    }
    expect(resolveGlassComponentProfile('game-card', 100, 100).id).toBe('game-card');
    expect(resolveGlassComponentProfile('unknown', 34, 34).id).toBe('compact-control');
    expect(resolveGlassComponentProfile(null, 120, 44).id).toBe('nav-button');
    expect(resolveGlassComponentProfile(null, 260, 180).id).toBe('game-card');
  });
});
