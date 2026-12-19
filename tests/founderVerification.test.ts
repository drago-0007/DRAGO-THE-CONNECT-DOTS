import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PlayerProfile } from '../shared/types.ts';
import { ProfileView } from '../src/components/ProfileView.tsx';
import {
  authFetchJson,
  createInFlightGuard,
  validateAuthSessionPayload,
} from '../src/utils/authClient.ts';

function makeFounderProfile(): PlayerProfile {
  return {
    id: 'usr-founder-test',
    userId: 'usr-founder-test',
    name: 'DRAGO',
    displayName: 'DRAGO',
    avatarColor: '#6D28D9',
    avatarUrl: 'preset:crown-gold',
    accountRole: 'founder',
    isFounder: true,
    founderBadge: '👑 DEMON CASTLE FOUNDER',
    founderAssignedAt: Date.now(),
    wins: 0,
    losses: 0,
    draws: 0,
    matchesPlayed: 0,
    createdAt: Date.now(),
  };
}

describe('Founder Verification Client Resilience & All 8+ Scenarios', () => {
  it('1. succeeds on valid founder credentials and validates founder role + token', async () => {
    const account = makeFounderProfile();
    const res = await authFetchJson<{ token: string; account: PlayerProfile }>(
      '/api/auth/claim-founder',
      {
        method: 'POST',
        body: { email: 'rithishraj2432009@gmail.com', password: 'StrongPassword!1' },
        onlineOverride: true,
        nativeAndroidOverride: false,
        fetchFn: async () =>
          new Response(
            JSON.stringify({ token: 'valid.signed.session.token', account }),
            { status: 201, headers: { 'Content-Type': 'application/json' } }
          ),
      }
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const validated = validateAuthSessionPayload(res.data, { requireFounder: true });
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.account.isFounder).toBe(true);
      expect(validated.account.founderBadge).toBe('👑 DEMON CASTLE FOUNDER');
    }
  });

  it('2. returns clear error on incorrect credentials (401/403) without exposing passwords', async () => {
    const res = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      body: { email: 'wrong@example.com', password: 'SuperSecretPassword!99' },
      onlineOverride: true,
      nativeAndroidOverride: false,
      fetchFn: async () =>
        new Response(
          JSON.stringify({ error: 'Provided email is not authorized for founder verification.' }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(403);
      expect(res.error).toContain('not authorized');
      expect(res.error).not.toContain('SuperSecretPassword!99');
    }
  });

  it('3. detects offline network immediately without calling fetch', async () => {
    let called = false;
    const res = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      onlineOverride: false,
      nativeAndroidOverride: false,
      fetchFn: async () => {
        called = true;
        return new Response('{}', { status: 200 });
      },
    });
    expect(called).toBe(false);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.toLowerCase()).toContain('offline');
    }
  });

  it('4. handles network rejection and unavailable server (502/503 HTML response) cleanly', async () => {
    const networkErr = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      onlineOverride: true,
      nativeAndroidOverride: false,
      fetchFn: async () => {
        throw new TypeError('Failed to fetch');
      },
    });
    expect(networkErr.ok).toBe(false);
    if (!networkErr.ok) {
      expect(networkErr.error).toContain('Unable to reach');
    }

    const html502 = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      onlineOverride: true,
      nativeAndroidOverride: false,
      fetchFn: async () =>
        new Response('<html><body>502 Bad Gateway</body></html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        }),
    });
    expect(html502.ok).toBe(false);
    if (!html502.ok) {
      expect(html502.status).toBe(502);
      expect(html502.error).toContain('temporarily unavailable');
    }

    const html200 = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      onlineOverride: true,
      nativeAndroidOverride: false,
      fetchFn: async () =>
        new Response('<!doctype html><html><body>SPA fallback</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    });
    expect(html200.ok).toBe(false);
    if (!html200.ok) {
      expect(html200.error).toContain('unexpected response');
    }
  });

  it('5. aborts stalled requests after timeout and never stays permanently stuck', async () => {
    const start = Date.now();
    const res = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      timeoutMs: 80,
      onlineOverride: true,
      nativeAndroidOverride: false,
      fetchFn: (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    });
    const elapsed = Date.now() - start;

    expect(elapsed).toBeLessThan(1000);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.timedOut).toBe(true);
      expect(res.error.toLowerCase()).toContain('timed out');
    }
  });

  it('6. prevents duplicate concurrent requests via synchronous in-flight guard', () => {
    const guard = createInFlightGuard();
    expect(guard.isBusy()).toBe(false);
    expect(guard.tryAcquire()).toBe(true);
    expect(guard.isBusy()).toBe(true);
    // Repeated press while request is in flight is rejected
    expect(guard.tryAcquire()).toBe(false);
    guard.release();
    expect(guard.isBusy()).toBe(false);
    expect(guard.tryAcquire()).toBe(true);
    guard.release();
  });

  it('7. refuses to mark founder verified if payload lacks token or founder role', () => {
    expect(validateAuthSessionPayload(null, { requireFounder: true }).ok).toBe(false);
    expect(
      validateAuthSessionPayload({ token: '', account: makeFounderProfile() }, { requireFounder: true }).ok
    ).toBe(false);
    const nonFounder = { ...makeFounderProfile(), isFounder: false, accountRole: 'player' as const };
    expect(
      validateAuthSessionPayload(
        { token: 'valid.signed.session.token', account: nonFounder },
        { requireFounder: true }
      ).ok
    ).toBe(false);
  });

  it('fails immediately with honest message on native Android without configured backend URL', async () => {
    let called = false;
    const res = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      onlineOverride: true,
      nativeAndroidOverride: true,
      serverBaseUrlOverride: '',
      fetchFn: async () => {
        called = true;
        return new Response('{}', { status: 200 });
      },
    });
    expect(called).toBe(false);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('Android build');
    }
  });

  it('renders Verify Founder tab only when founder is unclaimed', () => {
    const guestProfile: PlayerProfile = {
      id: 'guest-1',
      userId: 'guest-1',
      name: 'Guest',
      avatarColor: '#1D63B8',
      isGuest: true,
      accountRole: 'player',
      isFounder: false,
      founderBadge: null,
      wins: 0,
      losses: 0,
      draws: 0,
      matchesPlayed: 0,
      createdAt: Date.now(),
    };

    const unclaimedHtml = renderToStaticMarkup(
      createElement(ProfileView, {
        profile: guestProfile,
        recentMatches: [],
        isAuthenticated: false,
        founderBootstrap: { founderClaimed: false, requiresClaimSecret: false },
        onUpdateName: () => {},
      })
    );
    expect(unclaimedHtml).toContain('Verify Founder');

    const claimedHtml = renderToStaticMarkup(
      createElement(ProfileView, {
        profile: guestProfile,
        recentMatches: [],
        isAuthenticated: false,
        founderBootstrap: { founderClaimed: true, requiresClaimSecret: false },
        onUpdateName: () => {},
      })
    );
    expect(claimedHtml).not.toContain('>Verify Founder<');
  });
});

describe('Founder Verification Server Contract & Cross-Session Persistence', () => {
  const tempDbPath = path.join(
    os.tmpdir(),
    `connect_dots_verify_test_${crypto.randomUUID()}.sqlite`
  );
  let baseUrl = '';
  let closeServer: (() => Promise<void>) | null = null;

  beforeAll(async () => {
    process.env.SQLITE_DB_PATH = tempDbPath;
    const { createServerBundle } = await import('../server.ts');
    const bundle = await createServerBundle({ skipFrontend: true });
    await new Promise<void>((resolve) => {
      bundle.httpServer.listen(0, '127.0.0.1', () => {
        const addr = bundle.httpServer.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
    closeServer = () =>
      new Promise<void>((resolve) => {
        bundle.io.close(() => {
          bundle.httpServer.close(() => resolve());
        });
      });
  });

  afterAll(async () => {
    if (closeServer) {
      await closeServer();
    }
    for (const suffix of ['', '-wal', '-shm']) {
      const target = `${tempDbPath}${suffix}`;
      if (fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // Ignore temp cleanup error
        }
      }
    }
  });

  it('rejects oversized passwords (>128 chars), verifies founder once, and persists badge across new sign-ins', async () => {
    const oversized = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      serverBaseUrlOverride: baseUrl,
      onlineOverride: true,
      nativeAndroidOverride: false,
      body: {
        email: 'rithishraj2432009@gmail.com',
        password: 'A'.repeat(130),
        displayName: 'DRAGO',
      },
    });
    expect(oversized.ok).toBe(false);
    if (!oversized.ok) {
      expect(oversized.status).toBe(400);
    }

    const claimed = await authFetchJson<{ token: string; account: PlayerProfile }>(
      '/api/auth/claim-founder',
      {
        method: 'POST',
        serverBaseUrlOverride: baseUrl,
        onlineOverride: true,
        nativeAndroidOverride: false,
        body: {
          email: 'rithishraj2432009@gmail.com',
          password: 'VerifiedPassword!2026',
          displayName: 'DRAGO',
        },
      }
    );
    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    const validClaim = validateAuthSessionPayload(claimed.data, { requireFounder: true });
    expect(validClaim.ok).toBe(true);

    // Wrong password on login fails cleanly with 401
    const badLogin = await authFetchJson('/api/auth/login', {
      method: 'POST',
      serverBaseUrlOverride: baseUrl,
      onlineOverride: true,
      nativeAndroidOverride: false,
      body: {
        email: 'rithishraj2432009@gmail.com',
        password: 'WrongPassword!2026',
      },
    });
    expect(badLogin.ok).toBe(false);
    if (!badLogin.ok) {
      expect(badLogin.status).toBe(401);
    }

    // Fresh sign-in from a simulated second device restores permanent founder badge & userId
    const secondDeviceLogin = await authFetchJson<{ token: string; account: PlayerProfile }>(
      '/api/auth/login',
      {
        method: 'POST',
        serverBaseUrlOverride: baseUrl,
        onlineOverride: true,
        nativeAndroidOverride: false,
        body: {
          email: 'rithishraj2432009@gmail.com',
          password: 'VerifiedPassword!2026',
        },
      }
    );
    expect(secondDeviceLogin.ok).toBe(true);
    if (!secondDeviceLogin.ok) return;
    const validLogin = validateAuthSessionPayload(secondDeviceLogin.data, { requireFounder: true });
    expect(validLogin.ok).toBe(true);
    if (validLogin.ok && validClaim.ok) {
      expect(validLogin.account.userId).toBe(validClaim.account.userId);
      expect(validLogin.account.isFounder).toBe(true);
      expect(validLogin.account.founderBadge).toBe('👑 DEMON CASTLE FOUNDER');
    }

    // Duplicate claim returns 409 cleanly
    const dupClaim = await authFetchJson('/api/auth/claim-founder', {
      method: 'POST',
      serverBaseUrlOverride: baseUrl,
      onlineOverride: true,
      nativeAndroidOverride: false,
      body: {
        email: 'rithishraj2432009@gmail.com',
        password: 'AnotherPassword!2026',
        displayName: 'DRAGO',
      },
    });
    expect(dupClaim.ok).toBe(false);
    if (!dupClaim.ok) {
      expect(dupClaim.status).toBe(409);
    }
  });
});
