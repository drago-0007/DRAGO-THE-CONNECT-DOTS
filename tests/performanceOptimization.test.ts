import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArticulatedDragon } from '../src/components/DragonSystem.tsx';
import { DragoTitleEmblem } from '../src/components/DragoTitleEmblem.tsx';
import { FantasyFxOverlay } from '../src/components/FantasyFxOverlay.tsx';
import { LivingNotebookBackground } from '../src/components/LivingNotebookBackground.tsx';
import { isAnimationSystemPaused, setAppLifecycleActive, subscribeAnimationPaused } from '../src/utils/animationController.ts';

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

describe('Live Graphics & Animation Performance Optimizations', () => {
  it('renders ArticulatedDragon without live SVG feGaussianBlur filters while keeping glowing eye halos', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(ArticulatedDragon, {
          quality,
          wingAngle: 12,
          eyeGlow: 1,
          breathIntensity: 0.6,
          jawOpen: 0.5,
          tailPhase: 1.2,
          flightPhase: 'awaken',
        })
      );
      expect(html).toContain('data-dragon-rig="articulated"');
      expect(html).not.toContain('feGaussianBlur');
      expect(html).not.toContain('<filter');
      if (quality !== 'low') {
        expect(html).toContain('fill-opacity="0.28"');
        expect(html).toContain('stroke-opacity="0.34"');
      }
    }
  });

  it('keeps every LivingNotebookBackground layer intact at high quality with zero particle box-shadow blurs', () => {
    const html = renderToStaticMarkup(
      React.createElement(LivingNotebookBackground, {
        animationsEnabled: true,
        paused: false,
        quality: 'high',
        skyTheme: 'sunset',
      })
    );

    // Zero per-frame box-shadow blurs on embers/fireflies
    expect(html).not.toContain('box-shadow');

    // Visual regression: every original decorative layer stays present
    expect(html).toContain('living-waterfall-stream');
    expect(html).toContain('dc-wf-clip-1');
    expect(html).toContain('dc-wf-clip-2');
    expect(html).toContain('dc-wf-clip-3');
    expect(html).toContain('fantasy-tree-sway');
    expect(html).toContain('dragon-soar-path');
    expect(html).toContain('living-drift-slow');
    expect(html).toContain('living-drift-reverse');
    expect(html).toContain('living-butterfly-path');
    expect(html).toContain('living-bird-glide');
    expect(html).toContain('living-plane-glide');
    expect(html).toContain('living-float-spin');
    expect(html).toContain('living-leaf-fall');
    expect(html).toContain('living-sparkle-twinkle');
    expect(html).toContain('fantasy-fog-drift');
    expect(html).toContain('DRAGO');

    // Exact high-quality particle counts preserved
    expect((html.match(/class="fantasy-ember /g) ?? []).length).toBe(10);
    expect((html.match(/class="fantasy-firefly /g) ?? []).length).toBe(12);
    expect((html.match(/class="fantasy-crystal-float /g) ?? []).length).toBe(5);
    expect((html.match(/class="living-leaf-fall /g) ?? []).length).toBe(8);
    expect((html.match(/class="living-sparkle-twinkle /g) ?? []).length).toBe(14);
    expect((html.match(/class="fantasy-fog-drift /g) ?? []).length).toBe(3);

    // Containment and radial-gradient halos applied
    expect(html).toContain('fx-layer-contain');
    expect(html).toContain('radial-gradient(circle, #FEF08A');
  });

  it('removes box-shadow blurs from DragoTitleEmblem and FantasyFxOverlay while keeping particle counts', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const emblemHtml = renderToStaticMarkup(
        React.createElement(DragoTitleEmblem, { quality, animationsEnabled: true })
      );
      expect(emblemHtml).not.toContain('box-shadow');
      expect(emblemHtml).toContain('dragon-wing-unfold');
      expect(emblemHtml).toContain('drago-eye-blink');
      const expectedEmbers = quality === 'high' ? 6 : quality === 'medium' ? 4 : 2;
      expect((emblemHtml.match(/class="fantasy-ember /g) ?? []).length).toBe(expectedEmbers);
    }

    const victoryHtml = renderToStaticMarkup(
      React.createElement(FantasyFxOverlay, {
        effect: 'victory-shower',
        quality: 'high',
        animationsEnabled: true,
      })
    );
    expect(victoryHtml).not.toContain('box-shadow');
    expect((victoryHtml.match(/class="fantasy-victory-burst /g) ?? []).length).toBe(18);
    expect(victoryHtml).toContain('fx-layer-contain');
  });

  it('avoids redundant WebView offscreen hardware FBO layer in Android MainActivity while keeping GPU acceleration', () => {
    const manifest = readWorkspaceFile('android/app/src/main/AndroidManifest.xml');
    const mainActivity = readWorkspaceFile('android/app/src/main/java/com/demoncastle/theconnectdots/MainActivity.java');

    expect(manifest).toContain('android:hardwareAccelerated="true"');
    expect(mainActivity).toContain('View.LAYER_TYPE_NONE');
    expect(mainActivity).not.toContain('View.LAYER_TYPE_HARDWARE');
    expect(mainActivity).toContain('View.OVER_SCROLL_NEVER');
    expect(mainActivity).toContain('setOffscreenPreRaster(true)');
  });

  it('keeps async image decoding enabled across avatars, intro artwork, and QR codes', () => {
    const files = [
      'src/components/CreatorIntro.tsx',
      'src/components/PlayerAvatar.tsx',
      'src/components/P2PConnectPanel.tsx',
      'src/components/ServerRoomsPanel.tsx',
    ];
    for (const rel of files) {
      const src = readWorkspaceFile(rel);
      const imgCount = (src.match(/<img\b/g) ?? []).length;
      const asyncCount = (
        src.match(/decoding="async"|decoding=\{eager \? 'sync' : 'async'\}/g) ?? []
      ).length;
      expect(imgCount).toBeGreaterThan(0);
      expect(asyncCount).toBe(imgCount);
    }
  });

  it('keeps CSS layer promotion bounded and eliminates continuous crystal drop-shadow filter', () => {
    const css = readWorkspaceFile('src/index.css');
    expect(css).toContain('.fx-layer-contain');
    const crystalBlock = css.match(/\.fantasy-crystal-float\s*\{[^}]*\}/)?.[0] ?? '';
    expect(crystalBlock).not.toContain('drop-shadow');
    expect(crystalBlock).not.toContain('will-change');
    expect(css).toContain('.living-waterfall-stream');
    expect(css).toContain('.card-sketch-stroke');

    // Guard against re-introducing permanent will-change bloat on small ambient sprites
    for (const cls of ['.fantasy-ember', '.fantasy-firefly', '.living-sparkle-twinkle', '.living-drift-slow']) {
      const match = css.match(new RegExp(`${cls.replace('.', '\\.')}\\s*\\{[^}]*\\}`));
      expect(match?.[0] ?? '').not.toContain('will-change');
    }
  });

  it('coordinates pause/resume cleanly via animationController and wires Dots & Boxes + GlassCrackOverlay', () => {
    const events: boolean[] = [];
    const unsubscribe = subscribeAnimationPaused((paused) => events.push(paused));
    try {
      setAppLifecycleActive(false);
      expect(isAnimationSystemPaused()).toBe(true);
      setAppLifecycleActive(true);
      expect(isAnimationSystemPaused()).toBe(false);
      expect(events).toEqual([true, false]);
    } finally {
      unsubscribe();
      setAppLifecycleActive(true);
    }

    expect(readWorkspaceFile('src/components/GlassCrackOverlay.tsx')).toContain('subscribeAnimationPaused');
    expect(readWorkspaceFile('src/components/games/DotsAndBoxesGame.tsx')).toContain('subscribeAnimationPaused');
  });

  it('preserves strict gameplay glass exclusion across all 8 game components', () => {
    const gameFiles = [
      'src/components/games/Battle2048Game.tsx',
      'src/components/games/BingoGame.tsx',
      'src/components/games/DotsAndBoxesGame.tsx',
      'src/components/games/MemoryGame.tsx',
      'src/components/games/MovieBattleGame.tsx',
      'src/components/games/RpsGame.tsx',
      'src/components/games/SixDigitGame.tsx',
      'src/components/games/TicTacToeGame.tsx',
    ];
    for (const rel of gameFiles) {
      const src = readWorkspaceFile(rel);
      expect(src).toContain('data-gameplay-area="true"');
      expect(src).toContain('data-glass-crack-ignore="true"');
    }
  });

  it('sustains repeated high-quality SSR renders with deterministic size (no accumulating allocations)', () => {
    const baseline = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(LivingNotebookBackground, { quality: 'high', animationsEnabled: true, skyTheme: 'day' }),
        React.createElement(ArticulatedDragon, { quality: 'high', wingAngle: 8, eyeGlow: 1 })
      )
    );
    for (let i = 0; i < 150; i++) {
      const next = renderToStaticMarkup(
        React.createElement(
          'div',
          null,
          React.createElement(LivingNotebookBackground, { quality: 'high', animationsEnabled: true, skyTheme: 'day' }),
          React.createElement(ArticulatedDragon, { quality: 'high', wingAngle: 8, eyeGlow: 1 })
        )
      );
      expect(next.length).toBe(baseline.length);
    }
  });
});
