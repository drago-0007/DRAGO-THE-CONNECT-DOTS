import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { FounderMatchCard } from '../src/components/FounderMatchCard.tsx';
import { FounderProfileCard } from '../src/components/FounderProfileCard.tsx';
import { DragoSocketClient } from '../src/utils/socketClient.ts';
import type { PublicFounderProfile, RoomPlayer } from '../shared/types.ts';

function makePlayer(overrides: Partial<RoomPlayer> = {}): RoomPlayer {
  return {
    id: 'plr-regular-1',
    name: 'RegularPlayer',
    avatarColor: '#1D63B8',
    seat: 0,
    connected: true,
    isBot: false,
    isFounder: false,
    ...overrides,
  };
}

describe('Master Audit Verification — Founder Identity, Cleanup, Diagnostics & Glass Exclusion', () => {
  it('renders FounderMatchCard strictly for server-verified isFounder players only', () => {
    const ordinaryHostHtml = renderToStaticMarkup(
      createElement(FounderMatchCard, {
        player: makePlayer({ seat: 0, name: 'OrdinaryHost', isFounder: false }),
        seatLabel: 'Player 1',
      })
    );
    expect(ordinaryHostHtml).toBe('');

    const spoofedNameHtml = renderToStaticMarkup(
      createElement(FounderMatchCard, {
        player: makePlayer({ seat: 0, name: 'DEMON CASTLE FOUNDER', isFounder: false }),
        seatLabel: 'Player 1',
      })
    );
    expect(spoofedNameHtml).toBe('');

    const verifiedFounderHtml = renderToStaticMarkup(
      createElement(FounderMatchCard, {
        player: makePlayer({
          id: 'usr-founder-verified',
          seat: 0,
          name: 'DRAGO',
          isFounder: true,
          founderBadge: '👑 DEMON CASTLE FOUNDER',
        }),
        seatLabel: 'Player 1',
      })
    );
    expect(verifiedFounderHtml).toContain('founder-castle-card');
    expect(verifiedFounderHtml).toContain('data-founder-match-card="true"');
    expect(verifiedFounderHtml).toContain('data-glass-crack-ignore="true"');
    expect(verifiedFounderHtml).toContain('DRAGO');
    expect(verifiedFounderHtml).toContain('DEMON CASTLE FOUNDER');
    expect(verifiedFounderHtml).toContain('Player 1');
  });

  it('renders obsidian-crimson FounderProfileCard without heavy blur-3xl layers', () => {
    const founder: PublicFounderProfile = {
      userId: 'usr-founder-public',
      displayName: 'DRAGO',
      avatarUrl: 'preset:dragon-crimson',
      avatarColor: '#7F1D1D',
      accountRole: 'founder',
      isFounder: true,
      founderBadge: '👑 DEMON CASTLE FOUNDER',
      founderAssignedAt: 1700000000000,
      brand: 'DEMON CASTLE',
      wins: 12,
      losses: 2,
      draws: 1,
      matchesPlayed: 15,
      instagramVisible: true,
      instagramUsername: '@itzzzz_me_drago_game_lover_7',
      instagramUrl: 'https://www.instagram.com/itzzzz_me_drago_game_lover_7/',
    };
    const html = renderToStaticMarkup(createElement(FounderProfileCard, { founder }));
    expect(html).toContain('founder-castle-card');
    expect(html).toContain('founder-castle-dragon');
    expect(html).toContain('DRAGO');
    expect(html).not.toContain('blur-3xl');
  });

  it('exposes secret-free diagnostics from DragoSocketClient', () => {
    const client = new DragoSocketClient();
    const diag = client.getDiagnostics();
    expect(Object.keys(diag).sort()).toEqual([
      'connected',
      'failures',
      'lastConnectedAt',
      'lastDisconnectReason',
      'lastError',
      'rttMs',
      'serverUrl',
      'socketId',
      'state',
      'transport',
    ]);
    expect(diag.connected).toBe(false);
    expect(diag.state).toBe('idle');
    expect(diag.failures).toBe(0);
    expect(diag.transport).toBeNull();
  });

  it('removes dead PaperDoodleBackdrop re-export stub and fixes misleading intro copy', () => {
    const stubPath = path.resolve(process.cwd(), 'src/components/PaperDoodleBackdrop.tsx');
    expect(fs.existsSync(stubPath)).toBe(false);

    const settingsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsView.tsx'), 'utf8');
    expect(settingsSrc).not.toContain('22.5s');
    expect(settingsSrc).toContain('4.8s');
  });

  it('keeps strict gameplay glass exclusion markers across all 8 games', () => {
    const gameFiles = [
      'Battle2048Game.tsx',
      'BingoGame.tsx',
      'DotsAndBoxesGame.tsx',
      'MemoryGame.tsx',
      'MovieBattleGame.tsx',
      'RpsGame.tsx',
      'SixDigitGame.tsx',
      'TicTacToeGame.tsx',
    ];
    for (const file of gameFiles) {
      const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/games', file), 'utf8');
      expect(src).toContain('data-gameplay-area="true"');
      expect(src).toContain('data-glass-crack-ignore="true"');
    }
  });

  it('keeps Founder palette obsidian-crimson on Android touch devices, removes glyph blur filters, and triggers crack sound before fracture math', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    // Android touch override must NOT turn .founder-badge into pale cream/yellow
    expect(css).not.toContain('rgba(254, 243, 199, 0.90)');
    expect(css).toContain('animation: page-turn-in 0.24s cubic-bezier(0.22, 1, 0.36, 1) backwards;');
    // .founder-badge base rule must not smear text-shadow over bg-clip-text
    const badgeBlock = css.match(/\.founder-badge\s*\{[^}]*\}/)?.[0] ?? '';
    expect(badgeBlock).toContain('#090507');
    expect(badgeBlock).not.toContain('text-shadow');
    // Counter ID uses sharp hollow perimeter black-fire trails (never the old blurry square spin)
    expect(css).not.toContain('counter-flame-spin');
    expect(css).toContain('bf-perimeter-travel');

    // Founder cards avoid CSS filter drop-shadow on titles and decode avatars eagerly
    const profileCardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FounderProfileCard.tsx'), 'utf8');
    const matchCardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FounderMatchCard.tsx'), 'utf8');
    expect(profileCardSrc).not.toContain('drop-shadow-[');
    expect(matchCardSrc).not.toContain('drop-shadow-[');
    expect(profileCardSrc).toContain('eager');
    expect(matchCardSrc).toContain('eager');

    // FounderProfileCard is rendered outside animate-paper-settle in ProfileView
    const profileViewSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ProfileView.tsx'), 'utf8');
    const settleStart = profileViewSrc.indexOf('<div className="space-y-6 animate-paper-settle">');
    const founderCardCall = profileViewSrc.indexOf('<FounderProfileCard founder={publicFounder}');
    expect(settleStart).toBeGreaterThan(-1);
    expect(founderCardCall).toBeGreaterThan(settleStart);
    expect(profileViewSrc.lastIndexOf('</div>', founderCardCall)).toBeGreaterThan(settleStart);

    // GlassCrackOverlay fires soundEngine.playGlassCrack() BEFORE generateGlassFracturePlan()
    const glassSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/GlassCrackOverlay.tsx'), 'utf8');
    const spawnIdx = glassSrc.indexOf('const spawnAt =');
    const playIdx = glassSrc.indexOf('soundEngine.playGlassCrack();', spawnIdx);
    const planIdx = glassSrc.indexOf('generateGlassFracturePlan({', spawnIdx);
    expect(playIdx).toBeGreaterThan(spawnIdx);
    expect(planIdx).toBeGreaterThan(playIdx);
  });
});
