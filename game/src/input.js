// Loch Frost Curling — mouse and keyboard input.
// Drag from the stone at the hack to aim: the arrow points where the
// stone will go and its length sets the power; release to throw. Q/E or
// the arrow keys pick in-turn / out-turn. While a stone slides, hold
// SPACE (or hold the mouse button) to sweep.

import { HACK, PHYSICS, clamp } from './config.js';
import { simulatePath } from './physics.js';

/**
 * Callbacks the game supplies:
 *   onAim(aim)      — aim = { angle, power, path } while dragging, or null
 *   onThrow(aim)    — release with a real drag: { angle, speed, spin }
 *   onSpin(dir)     — spin changed (+1 in-turn / -1 out-turn)
 *   onSweep(held)   — sweep key/button state while a stone slides
 */
export class Input {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.spin = 1;
    this.dragging = false;
    this.dragStart = null;
    this.dragNow = null;
    this.sweepHeld = false;
    this.spaceHeld = false;
    this.mouseHeld = false;

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointercancel', () => this.cancelDrag());
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => {
      this.spaceHeld = false;
      this.mouseHeld = false;
      this.pushSweep();
    });
  }

  /** Canvas coordinates of a pointer event (canvas is shown 1:1). */
  posOf(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.canvas.width,
      y: ((e.clientY - r.top) / r.height) * this.canvas.height,
    };
  }

  /** True when the game is waiting for the player's delivery. */
  get aiming() {
    return this.cb.isAiming ? this.cb.isAiming() : true;
  }

  onDown(e) {
    const p = this.posOf(e);
    this.mouseHeld = true;
    if (this.aiming) {
      // Start an aim drag only from near the stone at the hack.
      const d = Math.hypot(p.x - HACK.x, p.y - HACK.y);
      if (d < 60) {
        this.dragging = true;
        this.dragStart = { x: HACK.x, y: HACK.y };
        this.dragNow = p;
        this.updateAim();
        e.preventDefault();
        return;
      }
    }
    // Otherwise a press while a stone slides means sweep.
    this.pushSweep();
  }

  onMove(e) {
    if (!this.dragging) return;
    this.dragNow = this.posOf(e);
    this.updateAim();
  }

  onUp(e) {
    this.mouseHeld = false;
    this.pushSweep();
    if (!this.dragging) return;
    this.dragging = false;
    const aim = this.currentAim();
    this.cb.onAim(null);
    if (aim && aim.power > 0.04) {
      this.cb.onThrow(aim);
    }
  }

  cancelDrag() {
    this.dragging = false;
    this.cb.onAim(null);
  }

  /** Aim from the current drag: direction from hack toward the pointer. */
  currentAim() {
    if (!this.dragStart || !this.dragNow) return null;
    const dx = this.dragNow.x - this.dragStart.x;
    const dy = this.dragNow.y - this.dragStart.y;
    const len = Math.hypot(dx, dy);
    if (len < 6) return null;
    const power = clamp(len / PHYSICS.maxDrag, 0, 1);
    return {
      angle: Math.atan2(dy, dx),
      power,
      speed: power * PHYSICS.maxSpeed,
      spin: this.spin,
      path: simulatePath(HACK.x, HACK.y, Math.atan2(dy, dx), power * PHYSICS.maxSpeed, this.spin),
    };
  }

  updateAim() {
    const aim = this.currentAim();
    this.cb.onAim(aim);
  }

  onKey(e, down) {
    if (e.code === 'Space') {
      this.spaceHeld = down;
      this.pushSweep();
      if (down) e.preventDefault();
      return;
    }
    if (!down) return;
    if (e.code === 'KeyQ' || e.code === 'ArrowLeft') this.setSpin(1);
    if (e.code === 'KeyE' || e.code === 'ArrowRight') this.setSpin(-1);
  }

  setSpin(dir) {
    if (this.spin === dir) return;
    this.spin = dir;
    this.cb.onSpin(dir);
    if (this.dragging) this.updateAim();
  }

  pushSweep() {
    const held = this.spaceHeld || this.mouseHeld;
    if (held === this.sweepHeld) return;
    this.sweepHeld = held;
    this.cb.onSweep(held);
  }
}
