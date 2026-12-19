import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GAME_CATALOG } from '../shared/types.ts';
import {
  FLOATING_INSTAGRAM_URL,
  FLOATING_INSTAGRAM_USERNAME,
  FloatingInstagramBadge,
  LivingNotebookBackground,
} from '../src/components/LivingNotebookBackground.tsx';
import { GameIllustration } from '../src/components/PaperIllustrations.tsx';

describe('Full-Page Living Paper Background, Branding & Game Card Animations', () => {
  it('renders continuous full-page living background, floating DRAGO, and clickable Instagram badge', () => {
    const activeHtml = renderToStaticMarkup(
      createElement(LivingNotebookBackground, { animationsEnabled: true, paused: false })
    );

    expect(activeHtml).toContain('living-notebook-bg');
    expect(activeHtml).toContain('fixed inset-0 z-0');
    expect(activeHtml).not.toContain('living-bg-paused');
    expect(activeHtml).toContain('living-waterfall-stream');
    expect(activeHtml).toContain('living-ripple');
    expect(activeHtml).toContain('living-butterfly-path');
    expect(activeHtml).toContain('living-butterfly-wings');
    expect(activeHtml).toContain('living-bird-glide');
    expect(activeHtml).toContain('living-plane-glide');
    expect(activeHtml).toContain('living-leaf-fall');
    expect(activeHtml).toContain('living-sparkle-twinkle');
    expect(activeHtml).toContain('DRAGO');

    const pausedHtml = renderToStaticMarkup(
      createElement(LivingNotebookBackground, { animationsEnabled: true, paused: true })
    );
    expect(pausedHtml).toContain('living-bg-paused');

    const disabledHtml = renderToStaticMarkup(
      createElement(LivingNotebookBackground, { animationsEnabled: false, paused: false })
    );
    expect(disabledHtml).toContain('living-bg-paused');

    const igHtml = renderToStaticMarkup(
      createElement(FloatingInstagramBadge, { animationsEnabled: true, paused: false })
    );
    expect(FLOATING_INSTAGRAM_USERNAME).toBe('itzzzz_me_drago_game_lover_7');
    expect(FLOATING_INSTAGRAM_URL).toBe('https://www.instagram.com/itzzzz_me_drago_game_lover_7/');
    expect(igHtml).toContain('href="https://www.instagram.com/itzzzz_me_drago_game_lover_7/"');
    expect(igHtml).toContain('@itzzzz_me_drago_game_lover_7');
    expect(igHtml).toContain('living-float-gentle');
  });

  it('renames Hollywood Movie Battle to Kollywood Movie Battle cleanly', () => {
    const movieGame = GAME_CATALOG.find((g) => g.id === 'movies');
    expect(movieGame?.title).toBe('Kollywood Movie Battle');
    expect(GAME_CATALOG.some((g) => /hollywood/i.test(g.title))).toBe(false);
  });

  it('renders all 8 game cards with clear glass SVG frames, clipped Secret Code digits, and animations', () => {
    expect(GAME_CATALOG).toHaveLength(8);

    const expectedClasses: Record<string, string> = {
      tictactoe: 'card-gentle-float',
      sixdigit: 'card-digit-wave',
      memory: 'card-flip-anim',
      '2048': 'card-merge-pop',
      rps: 'card-rps-gesture',
      dotsandboxes: 'card-sketch-stroke',
      movies: 'card-reel-spin',
      bingo: 'card-bingo-ball',
    };

    for (const game of GAME_CATALOG) {
      const svgMarkup = renderToStaticMarkup(createElement(GameIllustration, { type: game.id }));
      expect(svgMarkup).toContain('fill-opacity="0.03"');
      expect(svgMarkup).toContain(expectedClasses[game.id]);
      if (game.id === 'sixdigit') {
        expect(svgMarkup).toContain('sixdigit-box-clip');
      }
    }
  });
});
