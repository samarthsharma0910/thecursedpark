import { isPhoneDevice } from '../ui/mobile';

const TOUCH_LOOK_SENSITIVITY = 2.15;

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
      this.stick.x = this.stick.z = 0;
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
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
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

    // Single left-thumb movement joystick (no second joystick — touch screen anywhere to look around).
    const padSize = 112;
    const knobSize = 46;
    const maxTravel = 34;

    const pad = document.createElement('div');
    pad.style.cssText =
      `position:absolute;left:calc(20px + env(safe-area-inset-left, 0px));` +
      `bottom:calc(18px + env(safe-area-inset-bottom, 0px));` +
      `width:${padSize}px;height:${padSize}px;border-radius:50%;` +
      'pointer-events:auto;touch-action:none;' +
      'border:2px solid rgba(235,229,219,0.28);background:rgba(8,10,12,0.38);' +
      'box-shadow:inset 0 0 18px rgba(0,0,0,0.45);transition:border-color 0.15s ease;';

    const knob = document.createElement('div');
    knob.style.cssText =
      `position:absolute;left:${(padSize - knobSize) / 2}px;top:${(padSize - knobSize) / 2}px;` +
      `width:${knobSize}px;height:${knobSize}px;border-radius:50%;` +
      'background:rgba(235,229,219,0.34);border:1.5px solid rgba(255,250,240,0.55);' +
      'box-shadow:0 2px 8px rgba(0,0,0,0.5);pointer-events:none;';
    pad.append(knob);
    ui.append(pad);

    let stickId = -1;
    const updateStick = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      const r = pad.getBoundingClientRect();
      let x = (e.clientX - (r.left + r.width / 2)) / maxTravel;
      let z = (e.clientY - (r.top + r.height / 2)) / maxTravel;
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
      knob.style.transform = `translate(${x * maxTravel}px,${z * maxTravel}px)`;
    };
    const endStick = (e: PointerEvent) => {
      if (e.pointerId !== stickId) return;
      stickId = -1;
      this.stick.x = 0;
      this.stick.z = 0;
      knob.style.transform = '';
      pad.style.borderColor = 'rgba(235,229,219,0.28)';
    };
    pad.addEventListener('pointerdown', e => {
      stop(e);
      if (stickId !== -1) return;
      stickId = e.pointerId;
      pad.style.borderColor = 'rgba(235,229,219,0.62)';
      try { pad.setPointerCapture(stickId); } catch { /* ignore */ }
      updateStick(e);
    });
    pad.addEventListener('pointermove', e => { stop(e); updateStick(e); });
    pad.addEventListener('pointerup', e => { stop(e); endStick(e); });
    pad.addEventListener('pointercancel', e => { stop(e); endStick(e); });

    // Ergonomic right-side thumb button cluster.
    const makeRoundBtn = (
      label: string,
      size: number,
      right: string,
      bottom: string,
      down: (el: HTMLElement) => void,
      up?: (el: HTMLElement) => void,
      accent = false,
    ) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText =
        `position:absolute;right:calc(${right} + env(safe-area-inset-right, 0px));` +
        `bottom:calc(${bottom} + env(safe-area-inset-bottom, 0px));` +
        `width:${size}px;height:${size}px;border-radius:50%;padding:0;` +
        'pointer-events:auto;touch-action:none;' +
        `border:${accent ? '2px solid rgba(232,198,106,0.65)' : '1.5px solid rgba(235,229,219,0.34)'};` +
        `background:${accent ? 'rgba(62,46,20,0.52)' : 'rgba(8,10,12,0.44)'};` +
        'color:#efe9de;font:600 10.5px "Segoe UI",system-ui,sans-serif;letter-spacing:0.06em;' +
        'display:grid;place-content:center;text-shadow:0 1px 3px #000;' +
        'box-shadow:0 3px 10px rgba(0,0,0,0.45);transition:transform 0.08s ease,background 0.12s ease,border-color 0.12s ease;';
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        stop(e);
        try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        b.style.transform = 'scale(0.92)';
        down(b);
      });
      const release = (e: PointerEvent) => {
        stop(e);
        b.style.transform = '';
        up?.(b);
      };
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      ui.append(b);
      return b;
    };

    const setActiveVisual = (el: HTMLElement, active: boolean) => {
      el.style.background = active ? 'rgba(205,168,84,0.48)' : 'rgba(8,10,12,0.44)';
      el.style.borderColor = active ? 'rgba(242,212,130,0.88)' : 'rgba(235,229,219,0.34)';
    };

    const pressKey = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));

    // Primary comfortable right-thumb arc: USE (biggest), RUN (hold), DUCK (toggle), TORCH.
    makeRoundBtn('USE', 62, '20px', '22px', () => { this.used = true; }, undefined, true);
    makeRoundBtn(
      'RUN',
      54,
      '96px',
      '20px',
      el => { this.keys.add('ShiftLeft'); setActiveVisual(el, true); },
      el => { this.keys.delete('ShiftLeft'); setActiveVisual(el, false); },
    );
    makeRoundBtn(
      'DUCK',
      50,
      '24px',
      '98px',
      el => {
        const nowCrouching = !this.keys.delete('KeyC');
        if (nowCrouching) this.keys.add('KeyC');
        setActiveVisual(el, nowCrouching);
      },
    );
    makeRoundBtn('LIGHT', 46, '92px', '88px', () => { this.torchToggle = true; });

    // Compact utility pills stacked neatly on the upper-right below the small phone map.
    const utilRow = document.createElement('div');
    utilRow.style.cssText =
      'position:absolute;right:calc(12px + env(safe-area-inset-right, 0px));' +
      'top:calc(132px + env(safe-area-inset-top, 0px));' +
      'display:flex;gap:6px;pointer-events:auto;';
    const makePill = (label: string, onTap: () => void) => {
      const p = document.createElement('button');
      p.type = 'button';
      p.textContent = label;
      p.style.cssText =
        'padding:6px 9px;border-radius:999px;touch-action:none;' +
        'border:1px solid rgba(235,229,219,0.28);background:rgba(10,12,14,0.52);' +
        'color:#eae3d6;font:600 9.5px "Segoe UI",system-ui,sans-serif;letter-spacing:0.08em;' +
        'text-shadow:0 1px 2px #000;';
      p.addEventListener('pointerdown', e => {
        e.preventDefault();
        stop(e);
        p.style.opacity = '0.65';
        onTap();
      });
      const restore = (e: PointerEvent) => { stop(e); p.style.opacity = '1'; };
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
