import type { PerspectiveCamera } from 'three';
import type { FlairKit } from '../flair/kit';
import { DecoyFx } from './decoyFx';
import type { DecoyHud } from './hud';
import { SwapCamera } from './swapCamera';
import { ALONE, Hoaxes, OnceOnly, type DecoyNews, type DecoyScene, type DecoyView } from './view';

/** What the owner of the karts does when the player has just been taken in, and when they find out. */
export interface Hoaxer {
  /** Knock this double out for show, with everything that a real knockout has. */
  fake(key: number, at: { x: number; y: number; z: number }): void;
  /** Take that away again, before the confetti. */
  reveal(key: number): void;
}

/** Teen Guna Lagaan on screen, for one place to call. The karts themselves are drawn like any other: see company.ts. */
export class DecoyShow {
  private once = new OnceOnly();
  readonly fx: DecoyFx;
  readonly hoaxes = new Hoaxes();
  readonly glide = new SwapCamera();
  private now: DecoyView = ALONE;

  /** Doubles that the player popped, until it is known whether they are to be taken in. */
  private popped: { key: number; x: number; y: number; z: number }[] = [];

  constructor(kit: FlairKit, private hud: DecoyHud, private name: (id: number) => string, private hoaxer: Hoaxer) { this.fx = new DecoyFx(kit); }

  /** Something happened. `bodies` gives every body of a split, the real one among them. Returns false when it was shown before. */
  play(e: DecoyNews, scene: DecoyScene, bodies: (fighter: number) => { x: number; y: number; z: number; vx: number; vz: number }[]) {
    if (!this.once.first(e)) return false;
    const me = scene.me;
    this.fx.play(e, e.kind === 'split' ? bodies(e.fighter) : []);
    if (e.kind === 'mock' && e.by === me) {
      this.hoaxes.add(e);
      this.hoaxer.fake(e.key, e);
    } else if (e.kind === 'pop') { if (e.by === me) this.popped.push(e); else this.fx.confetti(e.x, e.y, e.z); }
    this.hud.play(e, me, this.name);
    return true;
  }

  /** The player really knocked somebody out. That comes first, so any doubt about the others ends now. */
  realKo() { this.hoaxes.hurry(); }

  /** Doubles that went with nobody to blame, because time was up. */
  left(at: { x: number; y: number; z: number }) { this.fx.vanish(at.x, at.y, at.z); }

  /** Once per drawn frame, after the karts are posed and before `kit.update`. Gives those that were just found out. */
  update(dt: number, now: DecoyView) {
    this.now = now;
    for (const e of this.popped.splice(0)) if (!this.hoaxes.has(e.key)) this.fx.confetti(e.x, e.y, e.z);
    const out = this.hoaxes.step(dt);
    for (const h of out) {
      this.hoaxer.reveal(h.key);
      this.fx.confetti(h.x, h.y, h.z);
      this.hud.scammed(this.name(h.fighter));
    }
    return out;
  }
  /** Once per drawn frame, after the chase camera has moved. */
  frame(dt: number, camera: PerspectiveCamera, scene: DecoyScene) {
    this.glide.apply(camera, dt);
    this.hud.update(this.now, scene.me, dt, this.hoaxes, camera, (key) => scene.last(key), innerWidth, innerHeight);
  }
  get stats() { return { troupes: this.now.troupes.length, doubles: this.now.troupes.reduce((n, t) => n + t.doubles.length, 0), hoaxes: this.hoaxes.now.length, gliding: this.glide.gliding }; }

  clear(camera?: PerspectiveCamera) {
    this.once.clear();
    this.hoaxes.clear();
    this.popped.length = 0;
    this.now = ALONE;
    this.fx.clear();
    this.hud.reset();
    if (camera) this.glide.cut(camera);
  }
}
