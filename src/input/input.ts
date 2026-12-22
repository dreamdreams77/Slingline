import { clamp } from '../core/math';
import { save } from '../save/save';

export interface Controls { mx: number; my: number; jump: boolean; tether: boolean; tuck: number; open: number }
export type Command = 'pause' | 'recover' | 'restart';

/** Merges keyboard, mouse and touch into one control state. Knows nothing about the game. */
export class Input {
  touch = matchMedia('(pointer: coarse)').matches;
  active = false;
  onCommand: (c: Command) => void = () => {};
  onLook: (dx: number, dy: number) => void = () => {};
  onTouchMode: () => void = () => {};
  /** Set by the HUD so buttons can show what they do right now. */
  attached = false; airborne = false;
  private keys = new Set<string>(); private lmb = false; private rmb = false;
  private stick = { id: -1, x0: 0, y0: 0, x: 0, y: 0 }; private look = { id: -1, x: 0, y: 0 };
  private line = { id: -1, x: 0, y: 0, y0: 0, slide: 0 }; private held: Record<string, number> = {};
  private lastTouch = -1e9;

  constructor(private canvas: HTMLElement, private pad: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.repeat) { if (this.active && /^(Space|Arrow)/.test(e.code)) e.preventDefault(); return; }
      if (this.active) {
        if (e.code === 'Escape' || e.code === 'KeyP') this.onCommand('pause');
        if (e.code === 'KeyR') this.onCommand('recover');
        if (e.code === 'KeyT') this.onCommand('restart');
        if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
      }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.release(); if (this.active) this.onCommand('pause'); });
    canvas.addEventListener('mousedown', (e) => { if (!this.active) return; if (!document.pointerLockElement) this.lock(); if (e.button === 0) this.lmb = true; if (e.button === 2) this.rmb = true; });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.lmb = false; if (e.button === 2) this.rmb = false; });
    addEventListener('contextmenu', (e) => { if (this.active) e.preventDefault(); });
    addEventListener('mousemove', (e) => {
      if (!this.active || this.touch) return;
      // Without pointer lock (some embedded frames) plain movement still steers.
      const k = 0.0021 * save.data.settings.sensitivity, y = save.data.settings.invertY ? -1 : 1;
      this.onLook(clamp(e.movementX, -160, 160) * k, clamp(e.movementY, -160, 160) * k * y);
    });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.active && !this.touch) { this.release(); this.onCommand('pause'); } });
    addEventListener('touchstart', () => { this.lastTouch = performance.now(); if (!this.touch) { this.touch = true; this.onTouchMode(); } }, { passive: true });
    // Hybrid laptops: a genuine mouse press (not one synthesised from a tap) hands control back.
    addEventListener('mousedown', () => { if (this.touch && performance.now() - this.lastTouch > 1200) { this.touch = false; this.onTouchMode(); } }, true);
    this.bindTouch();
  }

  lock() {
    if (this.touch) return;
    try { const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* refused (embedded frame, or too soon after Esc): the next click tries again */ }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  release() { this.keys.clear(); this.lmb = this.rmb = false; this.held = {}; this.stick.id = this.look.id = this.line.id = -1; this.stick.x = this.stick.y = this.line.slide = 0; this.paint(); }

  private bindTouch() {
    const pad = this.pad, S = () => 0.0052 * save.data.settings.touchSensitivity;
    pad.addEventListener('touchstart', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        const b = (t.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
        if (b === 'line') Object.assign(this.line, { id: t.identifier, x: t.clientX, y: t.clientY, y0: t.clientY, slide: 0 });
        else if (b === 'pause' || b === 'recover') this.onCommand(b);
        else if (b) this.held[b] = t.identifier;
        else if (t.clientX < innerWidth * 0.42 && this.stick.id < 0) Object.assign(this.stick, { id: t.identifier, x0: t.clientX, y0: t.clientY, x: 0, y: 0 });
        else if (this.look.id < 0) Object.assign(this.look, { id: t.identifier, x: t.clientX, y: t.clientY });
      }
      this.paint();
    }, { passive: false });
    pad.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stick.id) {
          let dx = t.clientX - this.stick.x0, dy = t.clientY - this.stick.y0; const l = Math.hypot(dx, dy), R = 56;
          if (l > R) { this.stick.x0 += dx * (1 - R / l); this.stick.y0 += dy * (1 - R / l); dx *= R / l; dy *= R / l; }
          const full = l > R * 0.8 ? 1 / Math.min(1, l / R) : 1; // the last fifth of travel is already full tilt
          this.stick.x = (dx / R) * full; this.stick.y = (-dy / R) * full;
        } else if (t.identifier === this.look.id) {
          this.onLook((t.clientX - this.look.x) * S(), (t.clientY - this.look.y) * S() * (save.data.settings.invertY ? -1 : 1)); this.look.x = t.clientX; this.look.y = t.clientY;
        } else if (t.identifier === this.line.id) {
          // One thumb does it all: hold = line, slide up = reel, down = pay out, sideways = look.
          this.onLook((t.clientX - this.line.x) * S() * 0.85, 0); this.line.x = t.clientX; this.line.y = t.clientY;
          this.line.slide = clamp((this.line.y0 - t.clientY) / 46, -1, 1);
        }
      }
      this.paint();
    }, { passive: false });
    const end = (e: TouchEvent) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.stick.id) { this.stick.id = -1; this.stick.x = this.stick.y = 0; }
        if (t.identifier === this.look.id) this.look.id = -1;
        if (t.identifier === this.line.id) { this.line.id = -1; this.line.slide = 0; }
        for (const k in this.held) if (this.held[k] === t.identifier) delete this.held[k];
      }
      this.paint();
    };
    pad.addEventListener('touchend', end, { passive: false }); pad.addEventListener('touchcancel', end, { passive: false });
  }

  /** Reflect touch state on the on-screen controls. */
  private paint() {
    const p = this.pad, st = p.querySelector<HTMLElement>('.stick'), kn = p.querySelector<HTMLElement>('.knob');
    if (st && kn) { const on = this.stick.id >= 0; st.classList.toggle('on', on); if (on) { st.style.left = `${this.stick.x0}px`; st.style.top = `${this.stick.y0}px`; } else { st.style.left = st.style.top = ''; } kn.style.transform = `translate(${this.stick.x * 40}px, ${-this.stick.y * 40}px)`; }
    p.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => { const a = b.dataset.act!; b.classList.toggle('on', a === 'line' ? this.line.id >= 0 : a in this.held); if (a === 'line') b.style.setProperty('--slide', String(this.line.slide)); });
  }

  read(): Controls {
    const k = (...c: string[]) => c.some((x) => this.keys.has(x)), s = this.stick, slide = Math.abs(this.line.slide) > 0.3 ? this.line.slide : 0;
    return {
      mx: clamp((k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) + s.x, -1, 1),
      my: clamp((k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0) + s.y, -1, 1),
      jump: k('Space') || 'jump' in this.held,
      tether: this.lmb || this.line.id >= 0 || k('KeyF'),
      tuck: k('ShiftLeft', 'ShiftRight') || 'dive' in this.held ? 1 : Math.max(0, slide),
      open: this.rmb || k('KeyQ', 'ControlLeft') || 'brake' in this.held ? 1 : Math.max(0, -slide),
    };
  }
}
