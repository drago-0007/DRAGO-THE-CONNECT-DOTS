import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let statusBarReady = false;
let activeBackListenerRemove: (() => Promise<void>) | null = null;
const WEB_GUARD_STATE_KEY = '__connectDotsExitGuard';

export async function initAndroidAppShell(options: {
  onHardwareBack: () => boolean;
}): Promise<() => void> {
  const isNative = Capacitor.isNativePlatform();
  const cleanups: Array<() => void> = [];
  let disposed = false;

  if (isNative) {
    try {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#FBF6EC' });
      statusBarReady = true;
    } catch {
      // StatusBar unavailable on non-native / web
    }

    try {
      await SplashScreen.hide({ fadeOutDuration: 260 });
    } catch {
      // SplashScreen already hidden
    }

    // Guarantee only ONE backButton listener is active at any time
    if (activeBackListenerRemove) {
      try {
        await activeBackListenerRemove();
      } catch {
        // Ignore stale listener removal errors
      }
      activeBackListenerRemove = null;
    }

    if (!disposed) {
      try {
        const handle = await CapApp.addListener('backButton', () => {
          const handledInApp = options.onHardwareBack();
          if (!handledInApp) {
            void exitNativeApp();
          }
        });
        if (disposed) {
          void handle.remove();
        } else {
          const removeFn = async () => {
            await handle.remove();
          };
          activeBackListenerRemove = removeFn;
          cleanups.push(() => {
            if (activeBackListenerRemove === removeFn) {
              activeBackListenerRemove = null;
            }
            void removeFn();
          });
        }
      } catch {
        // Back listener unavailable
      }
    }
  }

  return () => {
    disposed = true;
    for (const fn of cleanups) {
      fn();
    }
  };
}

/**
 * Safely closes the native Android application via Capacitor.
 * On web browsers this is a no-op (handled by web guard teardown).
 */
export async function exitNativeApp(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }
  try {
    await CapApp.exitApp();
    return true;
  } catch {
    return false;
  }
}

export interface WebBackGuardHandle {
  /** Removes the popstate listener without triggering another prompt. */
  dispose: () => void;
  /** Disarms the guard and lets the browser perform a real back navigation. */
  allowExit: () => void;
}

/**
 * Lightweight browser Back-button guard using a single History sentinel state.
 * Never adds entries during normal tab changes and never creates infinite back loops.
 */
export function enableWebBackGuard(onBack: () => void): WebBackGuardHandle {
  if (
    Capacitor.isNativePlatform() ||
    typeof window === 'undefined' ||
    typeof window.history === 'undefined'
  ) {
    return {
      dispose: () => {},
      allowExit: () => {},
    };
  }

  let active = true;
  let sentinelArmed = false;

  const armSentinel = () => {
    if (!active || sentinelArmed) return;
    try {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      if (currentState[WEB_GUARD_STATE_KEY] === true) {
        sentinelArmed = true;
        return;
      }
      window.history.pushState({ ...currentState, [WEB_GUARD_STATE_KEY]: true }, '');
      sentinelArmed = true;
    } catch {
      // Ignore History API errors inside restricted sandboxed iframes
    }
  };

  armSentinel();

  const onPopState = () => {
    if (!active) return;
    sentinelArmed = false;
    onBack();
    // Re-arm a single sentinel so repeated Back presses keep invoking onBack instead of leaving immediately
    if (active) {
      armSentinel();
    }
  };

  window.addEventListener('popstate', onPopState);

  const dispose = () => {
    if (!active) return;
    active = false;
    window.removeEventListener('popstate', onPopState);
  };

  const allowExit = () => {
    dispose();
    try {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : {};
      if (currentState[WEB_GUARD_STATE_KEY] === true && window.history.length > 1) {
        window.history.go(-1);
      }
    } catch {
      // Ignore restricted navigation inside iframes
    }
  };

  return { dispose, allowExit };
}

export async function setImmersiveGameplay(active: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (active) {
      await StatusBar.hide();
    } else {
      await StatusBar.show();
      if (!statusBarReady) {
        await StatusBar.setStyle({ style: Style.Light });
        await StatusBar.setBackgroundColor({ color: '#FBF6EC' });
        statusBarReady = true;
      }
    }
  } catch {
    // Ignore status bar toggle errors
  }
}

export async function setIntroStatusBar(active: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (active) {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#FBF6EC' });
    } else {
      await StatusBar.setStyle({ style: Style.Light });
      await StatusBar.setBackgroundColor({ color: '#FBF6EC' });
    }
  } catch {
    // Ignore status bar toggle errors
  }
}

export async function subscribeNetworkStatus(
  onChange: (connected: boolean) => void
): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  const handleOnline = () => onChange(true);
  const handleOffline = () => onChange(false);
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  cleanups.push(() => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  });

  if (Capacitor.isNativePlatform()) {
    try {
      const initial = await Network.getStatus();
      onChange(initial.connected);
      const handle = await Network.addListener('networkStatusChange', (status) => {
        onChange(status.connected);
      });
      cleanups.push(() => {
        void handle.remove();
      });
    } catch {
      onChange(navigator.onLine);
    }
  } else {
    onChange(navigator.onLine);
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}

export async function subscribeAppLifecycle(
  onActiveChange: (isActive: boolean) => void
): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  const handleVisibility = () => {
    onActiveChange(document.visibilityState !== 'hidden');
  };
  document.addEventListener('visibilitychange', handleVisibility);
  cleanups.push(() => {
    document.removeEventListener('visibilitychange', handleVisibility);
  });

  if (Capacitor.isNativePlatform()) {
    try {
      const handle = await CapApp.addListener('appStateChange', ({ isActive }) => {
        onActiveChange(isActive);
      });
      cleanups.push(() => {
        void handle.remove();
      });
    } catch {
      // Fallback to visibilitychange only
    }
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
}
