type Listener = (paused: boolean) => void;

/**
 * Shared lightweight animation lifecycle controller (zero per-frame React updates).
 * Coordinates page visibility (`visibilitychange`) and native Capacitor `appStateChange`
 * so decorative background layers, badges, and canvas loops pause together cleanly.
 */
class AnimationLifecycleController {
  private pageHidden = typeof document !== 'undefined' ? document.hidden : false;
  private appActive = true;
  private listeners = new Set<Listener>();
  private visibilityAttached = false;

  private readonly onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    const nextHidden = document.hidden;
    if (this.pageHidden === nextHidden) return;
    this.pageHidden = nextHidden;
    this.notify();
  };

  private ensureAttached() {
    if (this.visibilityAttached || typeof document === 'undefined') return;
    this.visibilityAttached = true;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private detachIfIdle() {
    if (!this.visibilityAttached || this.listeners.size > 0 || typeof document === 'undefined') {
      return;
    }
    this.visibilityAttached = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private notify() {
    const paused = this.isPaused();
    for (const cb of this.listeners) {
      cb(paused);
    }
  }

  public isPaused(): boolean {
    return this.pageHidden || !this.appActive;
  }

  public isPageHidden(): boolean {
    return this.pageHidden;
  }

  public setAppActive(active: boolean): void {
    if (this.appActive === active) return;
    this.appActive = active;
    this.notify();
  }

  public subscribe(listener: Listener): () => void {
    this.ensureAttached();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
      this.detachIfIdle();
    };
  }
}

export const animationController = new AnimationLifecycleController();

export function isAnimationSystemPaused(): boolean {
  return animationController.isPaused();
}

export function setAppLifecycleActive(active: boolean): void {
  animationController.setAppActive(active);
}

export function subscribeAnimationPaused(listener: Listener): () => void {
  return animationController.subscribe(listener);
}
