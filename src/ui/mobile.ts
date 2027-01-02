const MOBILE_CSS = `
#tcp-rotate-overlay{
  position:fixed;inset:0;z-index:50000;
  display:none;flex-direction:column;align-items:center;justify-content:center;
  gap:22px;padding:28px;text-align:center;
  background:#040608;color:#ede7dc;
  font-family:'Georgia','Times New Roman',serif;
  touch-action:none;user-select:none;-webkit-user-select:none;
}
#tcp-rotate-overlay.visible{display:flex;}
#tcp-rotate-overlay .rot-icon-wrap{
  width:84px;height:84px;
  display:flex;align-items:center;justify-content:center;
}
#tcp-rotate-overlay .rot-phone{
  width:38px;height:64px;
  border:2px solid rgba(237,231,220,.88);
  border-radius:8px;
  position:relative;
  box-shadow:0 0 22px rgba(237,231,220,.14);
  animation:tcpRotateHint 2.2s ease-in-out infinite;
}
#tcp-rotate-overlay .rot-phone::after{
  content:'';position:absolute;left:50%;bottom:6px;transform:translateX(-50%);
  width:10px;height:2px;border-radius:2px;background:rgba(237,231,220,.65);
}
#tcp-rotate-overlay .rot-phone::before{
  content:'';position:absolute;left:50%;top:6px;transform:translateX(-50%);
  width:6px;height:6px;border-radius:50%;background:rgba(237,231,220,.32);
}
#tcp-rotate-overlay .rot-title{
  margin:0;font-size:18px;font-weight:400;
  letter-spacing:.26em;text-indent:.26em;text-transform:uppercase;
  color:#ede7dc;
}
#tcp-rotate-overlay .rot-sub{
  margin:0;max-width:290px;
  font-family:'Segoe UI',system-ui,sans-serif;
  font-size:12.5px;line-height:1.5;letter-spacing:.06em;
  color:#9c968d;
}
@keyframes tcpRotateHint{
  0%,18%{transform:rotate(0deg)}
  48%,78%{transform:rotate(-90deg)}
  100%{transform:rotate(0deg)}
}
`;

/**
 * Detects phones/tablets with coarse touch input — returns false on laptops/desktops
 * (even if the browser window is resized narrow).
 */
export function isPhoneDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
    const mobileUa = /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(navigator.userAgent ?? '');
    if (coarse && (noHover || mobileUa)) return true;
    return coarse && (navigator.maxTouchPoints ?? 0) > 0 && Math.min(window.screen?.width ?? 9999, window.screen?.height ?? 9999) <= 900;
  } catch {
    return false;
  }
}

export function isPortrait(): boolean {
  if (typeof window === 'undefined') return false;
  const angle = window.screen?.orientation?.angle;
  if (typeof angle === 'number' && Math.abs(window.innerHeight - window.innerWidth) < 4) {
    return angle === 0 || angle === 180;
  }
  return window.innerHeight > window.innerWidth;
}

function ensureOverlay(): HTMLElement {
  if (!document.getElementById('tcp-mobile-style')) {
    const style = document.createElement('style');
    style.id = 'tcp-mobile-style';
    style.textContent = MOBILE_CSS;
    document.head.append(style);
  }
  let overlay = document.getElementById('tcp-rotate-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'tcp-rotate-overlay';
    overlay.innerHTML = `
      <div class="rot-icon-wrap" aria-hidden="true">
        <div class="rot-phone"></div>
      </div>
      <h2 class="rot-title">Rotate Your Phone</h2>
      <p class="rot-sub">Turn your phone to landscape mode to play The Cursed Park.</p>
    `;
    document.body.append(overlay);
  }
  return overlay;
}

/**
 * Best-effort request to lock orientation to landscape (works on Android Chrome fullscreen).
 * Silently ignored on browsers that restrict orientation locking (e.g. iOS Safari).
 */
export function tryLockLandscape(): void {
  try {
    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const lock = (screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    })?.lock;
    if (typeof lock === 'function') {
      void lock.call(screen.orientation, 'landscape').catch(() => {});
    }
    if (!document.fullscreenElement && typeof docEl.requestFullscreen === 'function') {
      // Only lock/fullscreen when allowed by a user gesture.
      void docEl.requestFullscreen().then(() => {
        if (typeof lock === 'function') void lock.call(screen.orientation, 'landscape').catch(() => {});
      }).catch(() => {});
    }
  } catch {
    // Ignore unsupported fullscreen/orientation APIs.
  }
}

/**
 * On phones, blocks the game from starting until the device is rotated to landscape,
 * and keeps guarding orientation if rotated back to portrait later.
 * On laptops/desktops, resolves immediately and adds zero DOM elements.
 */
export function waitForLandscape(): Promise<void> {
  if (!isPhoneDevice()) return Promise.resolve();

  document.body.classList.add('tcp-mobile');
  const overlay = ensureOverlay();

  const sync = (): boolean => {
    const portrait = isPortrait();
    overlay.classList.toggle('visible', portrait);
    return !portrait;
  };

  if (sync()) {
    const watch = () => { sync(); };
    window.addEventListener('resize', watch);
    window.addEventListener('orientationchange', watch);
    screen.orientation?.addEventListener?.('change', watch);
    return Promise.resolve();
  }

  return new Promise<void>(resolve => {
    let resolved = false;
    const onChange = () => {
      if (sync() && !resolved) {
        resolved = true;
        resolve();
      }
    };
    window.addEventListener('resize', onChange);
    window.addEventListener('orientationchange', onChange);
    screen.orientation?.addEventListener?.('change', onChange);
    // Fallback poll for mobile browsers that delay resize after rotation.
    const poll = window.setInterval(() => {
      if (sync() && !resolved) {
        resolved = true;
        window.clearInterval(poll);
        resolve();
      }
    }, 250);
  });
}
