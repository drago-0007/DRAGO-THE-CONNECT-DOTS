import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

let statusBarReady = false;

export async function initAndroidAppShell(options: {
  onHardwareBack: () => boolean;
}): Promise<() => void> {
  const isNative = Capacitor.isNativePlatform();
  const cleanups: Array<() => void> = [];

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

    try {
      const handle = await CapApp.addListener('backButton', () => {
        const handledInApp = options.onHardwareBack();
        if (!handledInApp) {
          CapApp.exitApp();
        }
      });
      cleanups.push(() => {
        void handle.remove();
      });
    } catch {
      // Back listener unavailable
    }
  }

  return () => {
    for (const fn of cleanups) {
      fn();
    }
  };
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
