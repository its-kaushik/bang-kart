import './practiceTools.css';
import { Mesh, PlaneGeometry, Object3D, ShaderMaterial } from 'three';
import { LANDMINE, type WeaponId } from '../../shared/combat/config';
import { endDrill, orderDummy, parkMine, startDrill, TELEGRAPH, type Course, type Dummy } from '../../shared/combat/practice';
import { createHit, exposed, sweepCover } from '../../shared/combat/sweep';
import { floorAt } from '../../shared/relief';
import type { Fighter, World } from '../../shared/combat/types';
import { ITEM_IDS, WEAPONS } from '../../shared/combat/weapons';
import { equip } from '../../shared/combat/world';
import { SIM } from '../../shared/tuning';
import type { Cue, Cues } from './cues';

interface Setup {
  scene: Object3D;
  world: World;
  player: Fighter;
  dummies: Dummy[];
  cues: Cues;
  /** The dummies and drills of the map in use. */
  course(): Course;
  /** True while a menu has the keyboard. */
  busy(): boolean;
  /** Fighters were moved outside a tick, so every view must catch up. */
  moved(): void;
}

const AUTO_EVERY = 3.6;

/** Item picker, drills, shots fired at the player, and captions for spoken lines. */
export class PracticeTools {
  /** Recent cues, for tests. */
  readonly heard: Cue[] = [];
  private panel = document.createElement('section');
  private warning = document.createElement('div');
  private captions = document.createElement('div');
  private items = new Map<WeaponId, HTMLButtonElement>();
  private autoButton?: HTMLButtonElement;
  private auto = false;
  private wait = 0;
  private note = '';
  private noteLeft = 0;
  private keys = new Map<string, () => void>();
  private line: Mesh<PlaneGeometry, ShaderMaterial>;

  constructor(private s: Setup) {
    this.panel.id = 'practice';
    this.warning.id = 'practice-warning';
    this.captions.id = 'practice-cues';
    this.warning.hidden = true;
    const toggle = () => this.panel.classList.toggle('closed');
    this.panel.append(this.button('P', 'Practice', toggle));
    this.panel.classList.toggle('closed', innerHeight < 700 || innerWidth < 1000);

    const items = document.createElement('div');
    ITEM_IDS.forEach((id, i) => {
      const { name, power } = WEAPONS[id];
      // Number keys are handled with the rest of the development keys in main.ts.
      const b = this.button(String(i + 1), name, () => { if (s.player.alive) equip(s.player, id); }, false);
      if (power) b.className = 'special';
      this.items.set(id, b);
      items.append(b);
    });
    const actions = document.createElement('div');
    if (s.dummies.length >= 2) {
      actions.append(
        this.button('L', 'Firing lane', () => this.drill('lane')),
        this.button('J', 'Horn and cover', () => this.drill('cover')),
        this.button('K', 'Fire trail', () => this.drill('fire')),
        this.button('O', 'Usual dummies', () => { this.usual(); }),
        this.button('T', 'Rocket at me', () => this.shoot('rocket')),
        this.button('G', 'Grenade at me', () => this.shoot('grenade')),
        this.button('N', 'Mine ahead', () => this.mine()),
        this.button('C', 'Shield dummies', () => { for (const d of s.dummies) orderDummy(d, 'shield', null, 0); }),
        (this.autoButton = this.button('V', 'Repeat rocket', () => { this.auto = !this.auto; this.wait = 0; this.autoButton!.classList.toggle('on', this.auto); })),
      );
    }
    this.panel.append(items, actions);
    document.body.append(this.panel, this.warning, this.captions);

    addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || s.busy() || e.target instanceof HTMLInputElement) return;
      this.keys.get(e.code)?.();
    });
    s.cues.listen((cue) => this.hear(cue));

    // Danger strip along the floor that fills toward the player as the shot winds up.
    this.line = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { t: { value: 0 }, size: { value: 1 } },
      vertexShader: 'varying vec2 p; void main(){ p = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float t; uniform float size;
        void main() {
          float edge = step(.4, abs(p.x));
          float chevron = step(.5, fract(p.y * size * .5 + abs(p.x) * .8 - t * 3.));
          float a = edge > .5 ? .9 : p.y < t ? .35 + .35 * chevron : .12;
          gl_FragColor = vec4(1., .16, .08, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.line.position.y = 0.05;
    this.line.frustumCulled = false;
    this.line.visible = false;
    s.scene.add(this.line);
  }

  private button(key: string, label: string, act: () => void, bind = true) {
    const b = document.createElement('button');
    const cap = document.createElement('b');
    cap.textContent = key;
    b.append(cap, ` ${label}`);
    b.type = 'button';
    b.tabIndex = -1;
    // Never take focus, or Space would press the button instead of firing.
    b.onpointerdown = (e) => e.preventDefault();
    b.onclick = () => { if (!this.s.busy()) act(); };
    if (bind) this.keys.set(`Key${key}`, act);
    return b;
  }

  private stopAuto() {
    this.auto = false;
    this.autoButton?.classList.remove('on');
  }

  /** Every dummy back to its usual spot on this map. */
  usual() {
    const { world, player, dummies, course, moved } = this.s;
    endDrill(world, player, dummies, course().dummies);
    this.stopAuto();
    moved();
  }

  private say(text: string) {
    this.note = text;
    this.noteLeft = 2.2;
  }

  drill(name: keyof Course['drills']) {
    const { world, player, dummies } = this.s;
    // Keep the chosen item, freshly loaded.
    const { weapon } = player;
    startDrill(world, player, dummies, this.s.course().drills[name]);
    equip(player, weapon);
    this.stopAuto();
    this.s.moved();
  }

  shoot(kind: 'rocket' | 'grenade') {
    const { world, player, dummies } = this.s;
    const d = dummies[kind === 'rocket' ? 0 : 1];
    if (!player.alive || !d.fighter.alive || d.order) return;
    const { x, y, z } = d.fighter.kart;
    const away = Math.hypot(x - player.kart.x, z - player.kart.z);
    const far = kind === 'grenade' && (away < 9 || away > 19);
    if (far || !exposed(world.arena, x, y + 0.75, z, player)) this.say(`${d.fighter.name} has no clear ${kind === 'rocket' ? 'shot' : 'throw'}. Press L for the lane`);
    else orderDummy(d, kind, player);
  }

  mine() {
    const { world, player, dummies } = this.s;
    const { x, y, z, yaw } = player.kart;
    const at = { x: x + Math.sin(yaw) * 6, z: z + Math.cos(yaw) * 6 };
    const floor = floorAt(world.arena, at.x, y + 1.5, at.z);
    if (sweepCover(world.arena, x, y + (world.arena.relief ? 0.6 : 0.3), z, at.x - x, floor - y, at.z - z, 0.5, createHit())) return this.say('No room for a mine there');
    if (world.mines.length >= LANDMINE.maxPerKart) return this.say('Enough mines already');
    parkMine(world, dummies[0].fighter, at.x, at.z, floor);
  }

  /** Subtitle for each line that is spoken, also shown while voices are muted. */
  caption(text: string) {
    const el = document.createElement('span');
    el.className = 'voice';
    el.textContent = text;
    this.captions.replaceChildren(el);
    setTimeout(() => el.remove(), 2200);
  }

  private hear(cue: Cue) {
    this.heard.push(cue);
    if (this.heard.length > 60) this.heard.shift();
  }

  /** Call once per drawn frame. */
  frame(dt: number) {
    const { player, dummies } = this.s;
    for (const [id, b] of this.items) b.classList.toggle('on', player.weapon === id);
    if (this.auto && (this.wait -= dt) <= 0) {
      this.wait = AUTO_EVERY;
      this.shoot('rocket');
    }

    const d = dummies.find((o) => o.order?.at);
    this.line.visible = !!d;
    if (d?.order) {
      const { kart } = d.fighter;
      const length = Math.hypot(player.kart.x - kart.x, player.kart.z - kart.z);
      this.line.position.set(kart.x, kart.y + 0.05, kart.z);
      this.line.rotation.y = kart.yaw;
      this.line.scale.set(1.5, 1, length);
      this.line.material.uniforms.t.value = 1 - d.order.wait / (TELEGRAPH * SIM.tickRate);
      this.line.material.uniforms.size.value = length;
    }
    this.noteLeft -= dt;
    const text = d?.order ? `${d.fighter.name}: ${d.order.weapon} in ${(d.order.wait / SIM.tickRate).toFixed(1)}` : this.noteLeft > 0 ? this.note : '';
    this.warning.hidden = !text;
    this.warning.classList.toggle('info', !d);
    if (this.warning.textContent !== text) this.warning.textContent = text;
  }
}
