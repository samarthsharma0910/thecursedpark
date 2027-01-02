import { isPhoneDevice } from '../ui/mobile';

const TOUCH_LOOK_SENSITIVITY = 2.0;
const MAX_LOOK_DELTA = 75;

const ICONS = {
  run: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="15" cy="4.5" r="2"/><path d="M9 20l2-5 3 2v4M6 12l4-3 3 2 3-1 3 2M10 9l-2 4"/></svg>',
  use: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 11V4a1.5 1.5 0 0 1 3 0v7"/><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0"/><path d="M15 11V6a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4.3 12a1.5 1.5 0 0 1 2.4-1.8L9 13"/></svg>',
  duck: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v8"/><path d="M8 9l4 4 4-4"/><path d="M6 18h12"/></svg>',
  light: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l4 4-9 9H6v-4l9-9z"/><path d="M13 7l4 4"/><path d="M18 3l1-1M21 6l1-1"/></svg>',
};

export class Input {
  private keys = new Set<string>();
  lookX = 0; lookY = 0;
  private stick = { x: 0, z: 0 };
  private used = false;
  private torchToggle = false;
  private dropRequested = false;
  private started = false;
  private lockRequestFailed = false;
  private touch: boolean;
  private canvas: HTMLElement;
  private touchUi: HTMLElement | null = null;
  private lookEnabled = true;
  private resetTouchState: (() => void) | null = null;
  private syncRunBtn: ((active: boolean) => void) | null = null;

  constructor(canvas: HTMLElement, start: HTMLElement) {
    this.touch = isPhoneDevice();
    this.canvas = canvas;
    const movementKeys: Record<string, string> = {
      w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD',
    };
    window.addEventListener('keydown', e => {
      const code = e.code || movementKeys[e.key.toLowerCase()];
      if (code) this.keys.add(code);
      const keyCode = movementKeys[e.key.toLowerCase()];
      if (keyCode) this.keys.add(keyCode);
      if (e.code === 'KeyE' && !e.repeat) this.used = true;
      if (e.code === 'KeyF' && !e.repeat) this.torchToggle = true;
      if (e.code === 'KeyG' && !e.repeat) this.dropRequested = true;
    }, { capture: true });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      const keyCode = movementKeys[e.key.toLowerCase()];
      if (keyCode) this.keys.delete(keyCode);
    }, { capture: true });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.resetTouchState?.();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.keys.clear();
        this.resetTouchState?.();
      }
    });
    const lock = () => this.requestMouseLock();
    start.addEventListener('click', () => {
      this.started = true;
      start.style.display = 'none';
      lock();
      if (this.touch) this.createTouchUi(canvas);
    }, { once: true });
    canvas.addEventListener('click', lock);
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => {
      if (e.button === 2 && this.started) {
        e.preventDefault();
        this.used = true;
      }
    });
    document.addEventListener('pointerlockerror', () => { this.lockRequestFailed = true; });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement) { this.lookX += e.movementX; this.lookY += e.movementY; }
    });
    if (this.touch) this.bindTouchLook(canvas);
  }

  private bindTouchLook(canvas: HTMLElement): void {
    let lookPointerId = -1;
    let lastX = 0;
    let lastY = 0;

    const endLook = (e: PointerEvent) => {
      if (e.pointerId === lookPointerId) lookPointerId = -1;
    };

    const prevReset = this.resetTouchState;
    this.resetTouchState = () => {
      prevReset?.();
      lookPointerId = -1;
      this.lookX = 0;
      this.lookY = 0;
    };

    canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || !this.started || !this.lookEnabled) return;
      if (lookPointerId !== -1) return;
      lookPointerId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== lookPointerId) return;
      if (!this.lookEnabled) {
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }
      const dx = Math.max(-MAX_LOOK_DELTA, Math.min(MAX_LOOK_DELTA, e.clientX - lastX));
      const dy = Math.max(-MAX_LOOK_DELTA, Math.min(MAX_LOOK_DELTA, e.clientY - lastY));
      lastX = e.clientX;
      lastY = e.clientY;
      this.lookX += dx * TOUCH_LOOK_SENSITIVITY;
      this.lookY += dy * TOUCH_LOOK_SENSITIVITY;
    });
    canvas.addEventListener('pointerup', endLook);
    canvas.addEventListener('pointercancel', endLook);
  }

  setTouchUiVisible(visible: boolean): void {
    this.lookEnabled = visible;
    if (!visible) {
      this.stick.x = this.stick.z = 0;
      this.keys.delete('ShiftLeft');
      this.syncRunBtn?.(false);
      this.resetTouchState?.();
    }
    if (this.touchUi) {
      this.touchUi.style.display = visible ? 'block' : 'none';
    }
  }

  isTouchDevice(): boolean {
    return this.touch;
  }

  requestMouseLock(): void {
    if (this.touch || document.pointerLockElement) return;
    this.lockRequestFailed = false;
    try {
      const request = this.canvas.requestPointerLock();
      void request?.catch(() => { this.lockRequestFailed = true; });
    } catch {
      this.lockRequestFailed = true;
    }
  }

  requestMouseLockWithRetry(): void {
    this.requestMouseLock();
    window.setTimeout(() => {
      if (!document.pointerLockElement) this.requestMouseLock();
    }, 1300);
  }

  pointerHint(): string {
    return this.started && !this.touch && !document.pointerLockElement && this.lockRequestFailed
      ? 'Click to capture mouse' : '';
  }

  private createTouchUi(canvas: HTMLElement) {
    if (this.touchUi) return;

    const ui = document.createElement('div');
    ui.id = 'tcp-touch-ui';
    ui.style.cssText =
      'position:fixed;inset:0;z-index:7;pointer-events:none;' +
      'user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;';
    canvas.after(ui);
    this.touchUi = ui;

    const stop = (e: Event) => { e.stopPropagation(); };

    // Single left-thumb movement joystick (no second joystick — touch anywhere on screen to look around).
    const padSize = 114;
    const knobSize = 46;
    const maxTravel = 35;

    const pad = document.createElement('div');
    pad.style.cssText =
      'position:absolute;left:calc(20px + env(safe-area-inset-left, 0px));' +
      'bottom:calc(18px + env(safe-area-inset-bottom, 0px));' +
      `width:${padSize}px;height:${padSize}px;border-radius:50%;` +
      'pointer-events:auto;touch-action:none;' +
      'border:1.5px solid rgba(235,229,219,0.28);background:rgba(10,13,16,0.42);' +
      'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);' +
      'box-shadow:inset 0 0 22px rgba(0,0,0,0.48),0 4px 16px rgba(0,0,0,0.35);' +
      'transition:border-color 0.14s ease,background 0.14s ease;';

    // Subtle inner direction guide ring.
    const guide = document.createElement('div');
    guide.style.cssText =
      'position:absolute;inset:18px;border-radius:50%;' +
      'border:1px dashed rgba(235,229,219,0.14);pointer-events:none;';
    pad.append(guide);

    const knob = document.createElement('div');
    knob.style.cssText =
      `position:absolute;left:${(padSize - knobSize) / 2}px;top:${(padSize - knobSize) / 2}px;` +
      `width:${knobSize}px;height:${knobSize}px;border-radius:50%;` +
      'background:radial-gradient(circle at 35% 32%, rgba(255,250,242,0.52), rgba(210,202,190,0.24));' +
      'border:1.5px solid rgba(255,250,242,0.58);' +
      'box-shadow:0 3px 10px rgba(0,0,0,0.55);pointer-events:none;will-change:transform;';
    pad.append(knob);
    ui.append(pad);

    let stickId = -1;
    let padCenterX = 0;
    let padCenterY = 0;

    const resetStick = () => {
      stickId = -1;
      this.stick.x = 0;
      this.stick.z = 0;
      knob.style.transform = '';
      pad.style.borderColor = 'rgba(235,229,219,0.28)';
      pad.style.background = 'rgba(10,13,16,0.42)';
    };

    const prevReset = this.resetTouchState;
    this.resetTouchState = () => {
      prevReset?.();
      resetStick();
    };

    const updateStick = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      let x = (e.clientX - padCenterX) / maxTravel;
      let z = (e.clientY - padCenterY) / maxTravel;
      const len = Math.hypot(x, z);
      if (len > 1) { x /= len; z /= len; }
      const deadzone = 0.08;
      if (len < deadzone) {
        this.stick.x = 0;
        this.stick.z = 0;
      } else {
        this.stick.x = x;
        this.stick.z = z;
      }
      knob.style.transform = `translate3d(${x * maxTravel}px,${z * maxTravel}px,0)`;
    };
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      resetStick();
    };
    pad.addEventListener('pointerdown', e => {
      stop(e);
      if (stickId !== -1) return;
      const r = pad.getBoundingClientRect();
      padCenterX = r.left + r.width / 2;
      padCenterY = r.top + r.height / 2;
      stickId = e.pointerId;
      pad.style.borderColor = 'rgba(235,229,219,0.62)';
      pad.style.background = 'rgba(14,18,22,0.52)';
      try { pad.setPointerCapture(stickId); } catch { /* ignore */ }
      updateStick(e);
    });
    pad.addEventListener('pointermove', e => { stop(e); updateStick(e); });
    pad.addEventListener('pointerup', e => { stop(e); endStick(e); });
    pad.addEventListener('pointercancel', e => { stop(e); endStick(e); });

    const setActiveVisual = (el: HTMLElement, active: boolean, accent = false) => {
      if (active) {
        el.style.background = 'rgba(206,166,76,0.42)';
        el.style.borderColor = 'rgba(245,214,132,0.92)';
        el.style.color = '#fff8e8';
        el.style.boxShadow = '0 0 16px rgba(232,192,96,0.38),0 3px 10px rgba(0,0,0,0.45)';
      } else {
        el.style.background = accent ? 'rgba(54,40,18,0.56)' : 'rgba(10,13,16,0.46)';
        el.style.borderColor = accent ? 'rgba(232,198,106,0.68)' : 'rgba(235,229,219,0.32)';
        el.style.color = '#efe9de';
        el.style.boxShadow = '0 3px 12px rgba(0,0,0,0.45)';
      }
    };

    const makeRoundBtn = (
      iconSvg: string,
      label: string,
      size: number,
      posCss: string,
      down: (el: HTMLElement) => void,
      accent = false,
    ) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.innerHTML =
        `<span style="display:flex;align-items:center;justify-content:center;line-height:1;pointer-events:none">${iconSvg}</span>` +
        `<span style="font:600 8.5px 'Segoe UI',system-ui,sans-serif;letter-spacing:0.08em;margin-top:2px;pointer-events:none">${label}</span>`;
      b.style.cssText =
        `position:absolute;${posCss}` +
        `width:${size}px;height:${size}px;border-radius:50%;padding:0;` +
        'pointer-events:auto;touch-action:none;' +
        'display:flex;flex-direction:column;align-items:center;justify-content:center;' +
        'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);' +
        'text-shadow:0 1px 3px #000;' +
        'transition:transform 0.08s ease,background 0.14s ease,border-color 0.14s ease,box-shadow 0.14s ease;';
      setActiveVisual(b, false, accent);
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        stop(e);
        try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        b.style.transform = 'scale(0.91)';
        down(b);
      });
      const release = (e: PointerEvent) => {
        stop(e);
        b.style.transform = '';
      };
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      ui.append(b);
      return b;
    };

    const pressKey = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

    // RUN toggle directly ABOVE the left joystick (easy single left-thumb toggle — no impossible dual-hold!).
    const runBtn = makeRoundBtn(
      ICONS.run,
      'RUN',
      50,
      'left:calc(51px + env(safe-area-inset-left, 0px));bottom:calc(144px + env(safe-area-inset-bottom, 0px));',
      el => {
        const nowRunning = !this.keys.delete('ShiftLeft');
        if (nowRunning) this.keys.add('ShiftLeft');
        setActiveVisual(el, nowRunning);
      },
    );
    this.syncRunBtn = (active: boolean) => setActiveVisual(runBtn, active);

    // Ergonomic right-side thumb buttons: big USE, DUCK toggle, LIGHT toggle.
    let torchOnVisual = true;
    makeRoundBtn(
      ICONS.use,
      'USE',
      66,
      'right:calc(20px + env(safe-area-inset-right, 0px));bottom:calc(22px + env(safe-area-inset-bottom, 0px));',
      () => { this.used = true; },
      true,
    );
    makeRoundBtn(
      ICONS.duck,
      'DUCK',
      52,
      'right:calc(98px + env(safe-area-inset-right, 0px));bottom:calc(22px + env(safe-area-inset-bottom, 0px));',
      el => {
        const nowCrouching = !this.keys.delete('KeyC');
        if (nowCrouching) this.keys.add('KeyC');
        setActiveVisual(el, nowCrouching);
      },
    );
    const lightBtn = makeRoundBtn(
      ICONS.light,
      'LIGHT',
      48,
      'right:calc(28px + env(safe-area-inset-right, 0px));bottom:calc(100px + env(safe-area-inset-bottom, 0px));',
      el => {
        torchOnVisual = !torchOnVisual;
        this.torchToggle = true;
        setActiveVisual(el, torchOnVisual);
      },
    );
    setActiveVisual(lightBtn, torchOnVisual);

    // Clean frosted utility pill bar tucked neatly below the small phone mini-map.
    const utilRow = document.createElement('div');
    utilRow.style.cssText =
      'position:absolute;right:calc(12px + env(safe-area-inset-right, 0px));' +
      'top:calc(140px + env(safe-area-inset-top, 0px));' +
      'display:flex;gap:5px;pointer-events:auto;';
    const makePill = (label: string, onTap: () => void) => {
      const p = document.createElement('button');
      p.type = 'button';
      p.textContent = label;
      p.style.cssText =
        'padding:6px 10px;border-radius:999px;touch-action:none;' +
        'border:1px solid rgba(235,229,219,0.26);background:rgba(10,13,16,0.52);' +
        'backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);' +
        'color:#ede7dc;font:600 9px "Segoe UI",system-ui,sans-serif;letter-spacing:0.1em;' +
        'text-shadow:0 1px 2px #000;box-shadow:0 2px 8px rgba(0,0,0,0.4);' +
        'transition:transform 0.08s ease,background 0.12s ease;';
      p.addEventListener('pointerdown', e => {
        e.preventDefault();
        stop(e);
        p.style.transform = 'scale(0.93)';
        p.style.background = 'rgba(206,166,76,0.34)';
        onTap();
      });
      const restore = (e: PointerEvent) => {
        stop(e);
        p.style.transform = '';
        p.style.background = 'rgba(10,13,16,0.52)';
      };
      p.addEventListener('pointerup', restore);
      p.addEventListener('pointercancel', restore);
      utilRow.append(p);
    };
    makePill('DIARY', () => pressKey('KeyJ'));
    makePill('ITEM', () => pressKey('KeyQ'));
    makePill('DROP', () => { this.dropRequested = true; });
    ui.append(utilRow);
  }

  private k(...codes: string[]) { return codes.some(code => this.keys.has(code)) ? 1 : 0; }
  get moveX() { return this.k('KeyD', 'ArrowRight') - this.k('KeyA', 'ArrowLeft') + this.stick.x; }
  get moveZ() { return this.k('KeyS', 'ArrowDown') - this.k('KeyW', 'ArrowUp') + this.stick.z; }
  get run() { return this.keys.has('ShiftLeft'); }
  get crouch() { return this.keys.has('KeyC'); }
  takeUse() { const u = this.used; this.used = false; return u; }
  takeTorchToggle() { const toggle = this.torchToggle; this.torchToggle = false; return toggle; }
  takeDrop() { const drop = this.dropRequested; this.dropRequested = false; return drop; }
  heldKeys() { return [...this.keys].sort(); }
}
