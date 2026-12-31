import type { AimNow, AimRules, Lane, Spot } from './view';

/** What aiming needs from the keyboard. */
export interface AimKeys {
  /** Arrow keys steer the kart. While false they are ours, and any that are down must be pressed afresh to steer again. */
  arrows: boolean;
  /** Lets go of Space until it is pressed afresh. */
  dropFire(): void;
  /** Space was let go on this spot. Goes out with the next tick, once. */
  order(x: number, z: number): void;
}
export type Dir = 'up' | 'down' | 'left' | 'right';
const ARROWS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };

export const RETICLE = {
  /** Metres per second with an arrow held: at first, then after `after` seconds. */
  slow: 20, fast: 58, after: .55,
  /** The mouse takes over once it has moved this many pixels. A knock on the desk is not an aim. */
  wake: 4,
  /** Space let go this soon after the view opened was a slow tap. Nobody can have seen the target yet, so it cancels. */
  settle: .15,
} as const;

/**
 * The hand on the target. Opens and closes with the rules' own aim, whatever ends it, and turns the mouse and the arrows into
 * a place on the map. Letting go of Space on a legal place is the only thing that sends an order.
 */
export class AimControl {
  /** Null while the view from above is closed. */
  at: { x: number; z: number } | null = null;
  now: AimNow | null = null;
  legal = false;
  private held = new Set<Dir>();
  private run = 0;
  /** Seconds the view has been open. */
  private age = 0;
  private from: { x: number; y: number } | null = null;
  private mouse = false;
  private stops = new AbortController();
  /** Cancelled here. The rules close it a tick later. */
  private quitting = false;

  /** `under` turns a point of the page into a place on the map. */
  constructor(private rules: AimRules, private keys: AimKeys, private under: (px: number, py: number) => { x: number; z: number }, private axes: () => { right: { x: number; z: number }; up: { x: number; z: number } }, page: Pick<Window, 'addEventListener'> = window) {
    // Before everyone else, so that Escape closes this and not the game, and arrows never reach the wheel.
    const options = { capture: true, signal: this.stops.signal };
    page.addEventListener('keydown', (e) => this.down(e), options);
    page.addEventListener('keyup', (e) => this.up(e), options);
    page.addEventListener('pointermove', (e) => this.move(e), options);
    page.addEventListener('blur', () => this.cancel(), options);
  }

  get open() { return this.at !== null; }
  /** Open, and not already on its way out. */
  get live() { return this.at !== null && !this.quitting; }

  private down(e: KeyboardEvent) {
    // Once it is on its way out, Escape opens the menu again.
    if (!this.live || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.cancel();
    } else if (e.code in ARROWS) {
      e.preventDefault();
      e.stopImmediatePropagation();
      // One that was steering as aiming opened only repeats, and has to be pressed again.
      if (!e.repeat) { this.held.add(ARROWS[e.code]); this.mouse = false; this.from = null; }
    }
  }
  private up(e: KeyboardEvent) {
    if (e.code in ARROWS) this.held.delete(ARROWS[e.code]);
    if (e.code !== 'Space' || !this.at || this.quitting) return;
    if (this.legal && this.age >= RETICLE.settle && this.rules.now()) this.keys.order(this.at.x, this.at.z);
    this.quitting = true;
  }
  private move(e: PointerEvent) {
    if (!this.at || this.quitting) return;
    this.from ??= { x: e.clientX, y: e.clientY };
    if (!this.mouse && Math.hypot(e.clientX - this.from.x, e.clientY - this.from.y) < RETICLE.wake) return;
    this.mouse = true;
    this.put(this.under(e.clientX, e.clientY));
  }
  private put(o: { x: number; z: number }) {
    this.at = this.rules.pull(o.x, o.z);
    this.legal = this.rules.legal(this.at.x, this.at.z);
  }

  /** Closes without a strike. The item stays. */
  cancel() {
    if (!this.at) return;
    this.quitting = true;
    this.keys.dropFire();
  }

  /** Once per drawn frame. Returns whether it has just opened or closed. */
  update(dt: number): 'opened' | 'closed' | null {
    const now = this.rules.now(), was = this.open;
    if (!now) {
      this.now = null;
      if (!was) return null;
      this.at = null;
      this.held.clear();
      this.quitting = this.mouse = false;
      this.keys.arrows = true;
      return 'closed';
    }
    this.now = now;
    if (!was) {
      this.quitting = this.mouse = false;
      this.from = null;
      this.run = this.age = 0;
      this.held.clear();
      this.keys.arrows = false;
      this.put(this.rules.start(now.yaw));
      return 'opened';
    }
    this.age += dt;
    const across = Number(this.held.has('right')) - Number(this.held.has('left')), along = Number(this.held.has('up')) - Number(this.held.has('down')), long = Math.hypot(across, along);
    this.run = long ? this.run + dt : 0;
    if (long && !this.quitting) {
      const { right, up } = this.axes(), go = (RETICLE.slow + (RETICLE.fast - RETICLE.slow) * Math.min(1, this.run / RETICLE.after)) * dt / long;
      this.put({ x: this.at!.x + (right.x * across + up.x * along) * go, z: this.at!.z + (right.z * across + up.z * along) * go });
    }
    return null;
  }

  /** The strike that letting go now would call. */
  plan(): { lane: Lane; spots: readonly Spot[] } | null {
    return this.at && this.now ? this.rules.plan(this.at.x, this.at.z, this.now.yaw) : null;
  }

  dispose() { this.stops.abort(); this.keys.arrows = true; }
}
