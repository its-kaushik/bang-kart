import type { Scene, WebGLRenderer } from 'three';
import { InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Object3D, Quaternion, ShaderMaterial, SphereGeometry, Color, Vector3 } from 'three';
import { BAT, FLAMETHROWER, GRENADE, HORN, LANDMINE, ROCKET, ticks } from '../../shared/combat/config';
import { isLegal } from '../../shared/combat/airstrike';
import { fighterById } from '../../shared/combat/damage';
import { predictGrenade } from '../../shared/combat/projectiles';
import { createHit, sweepCover } from '../../shared/combat/sweep';
import type { CombatEvent, CombatInput, Fighter, World } from '../../shared/combat/types';
import { WEAPONS } from '../../shared/combat/weapons';
import { flameAngle } from '../../shared/combat/weapons/flamethrower';
import type { KartState } from '../../shared/kart';
import { BELLSHOT_BAY, inTide } from '../../shared/arenas/bellshot/layout';
import { groundBelow, slopeAt } from '../../shared/relief';
import type { Look } from '../../shared/net/looks';
import { clamp, damp, lerp } from '../../shared/math';
import { BOOST, SIM } from '../../shared/tuning';
import { AirFx } from '../air/airFx';
import { FlightFx } from '../air/flightFx';
import { FlightWatch } from '../air/flightWatch';
import { NearMisses } from '../air/nearMiss';
import { readNews, type FlightNews } from '../air/news';
import { landingSpot, LAND_RING } from '../air/landingSpot';
import { LandingMark } from '../air/landingMark';
import { Airs, landingForce } from '../air/view';
import { readBoost } from '../boost/view';
import type { Graphics } from '../cel';
import type { ChaseCamera } from '../chaseCamera';
import { DriftFx } from '../drift/driftFx';
import { SpeedLines } from '../drift/speedLines';
import { Drifts } from '../drift/view';
import { HeatFx, rattleOf } from '../heat/heatFx';
import { readHeat, type HeatView } from '../heat/view';
import { MemeShow } from '../meme/show';
import { readMeme, readMemeNews } from '../meme/view';
import { BoostPads } from '../pads/pads';
import { readPads } from '../pads/view';
import { AimControl, type AimKeys } from '../tricks/aim';
import { TrickShow, type TrickScene } from '../tricks/show';
import { aimRules, readTrickNews, readTricks } from '../tricks/view';
import { BrawlShow, type BrawlScene } from '../brawl/show';
import { readBrawl, readBrawlNews } from '../brawl/view';
import { looseMarks } from '../../shared/combat/airstrike';
import { readHustle, readHustleNews } from '../hustle/link';
import { HustleShow } from '../hustle/show';
import type { HustleScene } from '../hustle/view';
import { gravityAt } from '../../shared/combat/lift';
import { slamLanding, slamSpot } from '../../shared/combat/slam';
import { readUtha, readUthaNews } from '../utha/link';
import { UthaShow } from '../utha/show';
import { SLAM_FALL } from '../utha/view';
import { trade } from '../trade';
import { Company, Wardrobe } from '../decoys/company';
import { asLatch, asStrike, readDecoyNews, readDecoys, withFakeParcels, withFakeTows, type RulesWorld as DecoyWorld } from '../decoys/link';
import { DecoyShow } from '../decoys/show';
import { isDouble, type DecoyView } from '../decoys/view';
import { readStealth, readStealthNews } from '../stealth/link';
import { StealthShow } from '../stealth/show';
import { RamFx } from '../ram/ramFx';
import { severityOf, shakeOf } from '../ram/view';
import { FlairKit, isElimination, isTrail, KEEPS, type Show, type Trail } from '../flair';
import { layFlat } from '../geometry';
import { KartView } from '../kartView';
import { Blaze } from './blaze';
import { Crates } from './crates';
import { FighterView } from './fighterView';
import { CombatFx, PALETTE } from './fx';
import type { CombatHud } from './hud';
import { MINE_IDLE, MINE_LIT, WeaponModels } from './models';
import { ReachMarker, Shockwaves } from './sector';
import { CameraShake } from './shake';

export interface Livery { paint: number; accent: number }

const MUZZLE = 1;
const LEVEL = new Quaternion();
const BAT_ZONE = { reach: BAT.reach, halfAngle: BAT.halfArc };
const HORN_ZONE = { reach: HORN.range, halfAngle: HORN.halfAngle };
const ARC_DOTS = 12;
const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

/** Reuses models for things that come and go, matched to simulation ids. */
class Pool<T> {
  private free: T[] = [];
  readonly used = new Map<number, T>();
  constructor(private make: () => T, private show: (item: T, on: boolean) => void, warm: number) {
    for (let i = 0; i < warm; i++) this.add();
  }
  private add() {
    const item = this.make();
    this.show(item, false);
    this.free.push(item);
  }
  sync(items: readonly { id: number }[]) {
    for (const [id, item] of this.used) {
      if (items.some((i) => i.id === id)) continue;
      this.show(item, false);
      this.used.delete(id);
      this.free.push(item);
    }
    for (const { id } of items) {
      if (this.used.has(id)) continue;
      if (!this.free.length) this.add();
      const item = this.free.pop()!;
      this.show(item, true);
      this.used.set(id, item);
    }
  }
}

/** Draws the combat world and turns its events into effects. Never changes the simulation. */
export class CombatView {
  readonly fx: CombatFx;
  private shake = new CameraShake();
  private calm = matchMedia('(prefers-reduced-motion: reduce)');
  private views = new Map<number, FighterView>();
  private previous = new Map<number, KartState>();
  private shown = new Map<number, KartState>();
  private inputs: ReadonlyMap<number, CombatInput> = new Map();
  private crates: Crates;
  private rockets: Pool<Mesh>;
  private grenades: Pool<Mesh>;
  private mines: Pool<ReturnType<WeaponModels['mine']>>;
  private waves: Shockwaves;
  private zone = new ReachMarker();
  private blaze: Blaze;
  private aim: Mesh<PlaneGeometry, ShaderMaterial>;
  private dots: InstancedMesh;
  private arc = Array.from({ length: ARC_DOTS }, () => ({ x: 0, y: 0, z: 0 }));
  private matrix = new Matrix4();
  private nose = new Vector3();
  private hit = createHit();
  private time = 0;
  /** Slope under each kart, eased so it tips over a crest instead of snapping. */
  private leans = new Map<number, number>();
  private floor = (x: number, y: number, z: number) => groundBelow(this.world.arena, x, y, z);
  private models: WeaponModels;
  /** Views of karts that have left, kept by colour for whoever comes next. */
  private spare = new Map<number, FighterView>();
  private colours = new Map<number, number>();
  /** Online corrections: how far from the simulation a kart is drawn. */
  offset: (id: number) => { x: number; y: number; z: number; yaw: number } | undefined = () => undefined;

  /** How hard a kart is boosting now, from 0 to 1. Trails, their sound and the camera follow it. */
  boost: (f: Fighter) => number = (f) => readBoost(f)?.power ?? 0;
  /** The state a kart's drift is read from. Online, a rival's is the server's last word rather than a guess past it. */
  driving: (f: Fighter) => KartState = (f) => f.kart;
  private drifts = new Drifts();
  private drift: DriftFx;
  private lines: SpeedLines;
  private pads: BoostPads;
  private rams: RamFx;
  private heat: HeatFx;
  private meme: MemeShow;
  private memeScene: TrickScene & BrawlScene & HustleScene;
  private tricks: TrickShow;
  private brawl: BrawlShow;
  private hustle: HustleShow;
  private utha: UthaShow;
  private stealth: StealthShow;
  private decoys: DecoyShow;
  /** The doubles, dressed up as fighters under negative numbers, so that every map here can hold them. */
  private company = new Company();
  private wardrobe: Wardrobe;
  /** Views of doubles that have just been knocked out for show. */
  private faked = new Map<number, FighterView>();
  private troupes: DecoyView = { troupes: [], pick: null, fakes: [] };
  /** The sounds of two bodies have to change drivers along with the pictures. */
  onTrade: (a: number, b: number) => void = () => undefined;
  private airs = new Airs();
  private air: AirFx;
  private mark: LandingMark;
  private flights = new Map<number, FlightWatch>();
  private flight: FlightFx;
  /** Where a flight will come down, while that is somewhere else than straight below. */
  private spot: LandingMark;
  /** Rockets already dodged, so that none is shown twice. */
  private dodged: string[] = [];
  private misses = new NearMisses();
  /** Trails and knockout effects for every kart here. */
  readonly flair: FlairKit;
  private trails = new Map<number, Trail>();
  /** The knockout effect of each kart, while it plays. */
  private shows = new Map<number, Show>();
  /** Effects whose shaders are built already. */
  private ready = new Set<string>();

  constructor(
    private scene: Object3D, private graphics: Graphics, private world: World, private me: Fighter,
    private chase: ChaseCamera, private hud: CombatHud, private livery: (f: Fighter, index: number) => Livery,
  ) {
    const models = this.models = new WeaponModels(graphics);
    this.flair = new FlairKit(scene, graphics);
    this.drift = new DriftFx(scene, this.flair);
    // The bay, apart from the ship and the shallows.
    this.drift.sand = (x, y, z) => this.world.arena.map === BELLSHOT_BAY && y < 0.5 && !inTide(x, z);
    this.lines = new SpeedLines(scene);
    this.pads = new BoostPads(scene, this.flair, (x, y, z) => slopeAt(world.arena, x, y, z));
    this.rams = new RamFx(this.flair);
    this.heat = new HeatFx(this.flair);
    const name = (id: number) => fighterById(world, this.company.ownerOf(id) ?? id)?.name ?? 'someone';
    this.meme = new MemeShow(scene, this.flair, hud.meme, name);
    const here = (id: number) => (isDouble(id) || !!fighterById(world, id)?.alive) && this.views.has(id);
    this.memeScene = {
      get me() { return me.id; },
      kart: (id) => (here(id) && this.shown.get(id)) || null,
      mount: (id) => (here(id) ? this.views.get(id)!.kart.mount : null),
      slope: (x, y, z) => slopeAt(world.arena, x, y, z),
      // For marks from above: nobody hidden, and every double.
      everyone: () => this.actors.filter((f) => f.alive && !this.stealth.veils.has(f.id)).map((f) => f.id),
      body: (id) => (here(id) ? this.views.get(id)!.kart : null),
      flying: (id) => !!(this.company.find(id) ?? fighterById(world, id))?.kart.air,
      last: (id) => this.shown.get(id) ?? null,
    };
    this.tricks = new TrickShow(scene, this.flair, hud.tricks, name, () => world.arena, (x, z) => isLegal(world.arena, x, z), (x, y, z) => slopeAt(world.arena, x, y, z));
    this.brawl = new BrawlShow(scene, this.flair, hud.brawl, name, (x, y, z, n) => this.rumble(x, y, z, n));
    this.hustle = new HustleShow(scene, this.flair, hud.hustle, (x, y, z) => slopeAt(world.arena, x, y, z), (x, y, z, n) => this.rumble(x, y, z, n));
    this.utha = new UthaShow(scene, this.flair, hud.utha, name, () => world.arena, (x, y, z, n) => this.rumble(x, y, z, n));
    this.stealth = new StealthShow(scene, this.flair, hud.stealth, name, (x, y, z, n) => this.rumble(x, y, z, n));
    this.decoys = new DecoyShow(this.flair, hud.decoys, name, { fake: (key) => this.fake(key), reveal: (key) => this.unfake(key) });
    this.wardrobe = new Wardrobe((paint, accent) => new FighterView(scene, graphics, models, paint, accent, true));
    this.air = new AirFx(this.flair);
    this.mark = new LandingMark(scene);
    this.flight = new FlightFx(this.flair);
    this.spot = new LandingMark(scene);
    this.sync();
    this.crates = new Crates(scene, world.pickups, graphics);
    const mesh = (make: () => Mesh) => () => {
      const m = make();
      scene.add(m);
      return m;
    };
    const showMesh = (m: Mesh, on: boolean) => { m.visible = on; };
    this.rockets = new Pool(mesh(() => models.rocket()), showMesh, 4);
    this.grenades = new Pool(mesh(() => models.grenade()), showMesh, 6);
    this.mines = new Pool(() => {
      const m = models.mine();
      scene.add(m.root);
      return m;
    }, (m, on) => { m.root.visible = on; }, 6);

    this.fx = new CombatFx(scene);
    this.fx.puffs.floor = this.floor;
    this.fx.slope = (x, y, z) => slopeAt(world.arena, x, y, z);
    this.waves = new Shockwaves(scene);
    this.blaze = new Blaze(scene);
    scene.add(this.zone.mesh);
    this.aim = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      uniforms: { time: { value: 0 }, red: { value: new Color(0xff4a2a) }, inner: { value: GRENADE.blast.inner / GRENADE.blast.radius } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec2 p; uniform float time; uniform vec3 red; uniform float inner;
        void main() {
          float r = length(p);
          float dash = step(.35, fract(atan(p.y, p.x) * 24. / 6.2831853 + time * .8));
          float edge = step(.95, r) * step(r, 1.) * dash;
          float kill = step(inner - .035, r) * step(r, inner);
          float dot_ = step(r, .05);
          float a = max(max(edge, kill) * .95, max(dot_, step(r, inner) * .22));
          if (a < .01) discard;
          gl_FragColor = vec4(red, a);
          #include <colorspace_fragment>
        }`,
    }));
    this.aim.scale.setScalar(GRENADE.blast.radius);
    this.aim.visible = false;
    this.dots = new InstancedMesh(new SphereGeometry(0.085, 8, 6), new MeshBasicMaterial({ color: 0xffe9d8, toneMapped: false }), ARC_DOTS);
    this.dots.frustumCulled = false;
    this.dots.visible = false;
    scene.add(this.aim, this.dots);
  }

  /** Hands the keys over for aiming an airstrike. Call once. */
  steer(keys: AimKeys) {
    const { tricks } = this;
    tricks.aim = new AimControl(aimRules(this.world, () => this.me), keys, tricks.under, () => tricks.sky.axes);
  }

  /** Play stops for the player, or the line dropped: the camera goes back behind the kart, and nothing is being aimed. */
  putAway() { this.tricks.cut(this.chase.camera); }

  /** What is on screen of Control Uday and the airstrike, for tests. */
  get trickStats() { const { uday, strike, sky, aim } = this.tricks; return { ...uday.stats, ...strike.stats, above: sky.share, at: aim?.at ? { ...aim.at } : null }; }

  /** What is on screen of the tow and Maaro, for tests. */
  get brawlStats() { return this.brawl.stats; }

  /** What is on screen of Ruko Zara and Paisa Double, for tests. */
  get hustleStats() { return this.hustle.stats; }

  /** What is on screen of Utha Le Re Baba, for tests. */
  get uthaStats() { return this.utha.stats; }
  get uthaDangers() { return this.utha.fx.dangers; }

  /** What is on screen of Mr. India and Teen Guna Lagaan, for tests. */
  get stealthStats() { return this.stealth.stats; }
  get decoyStats() { return { ...this.decoys.stats, built: this.wardrobe.made }; }

  /** Where every kart and every double is drawn, and what it shows, for tests. Doubles have negative numbers. */
  /** Pieces of tyre mark on the ground, of every kart. For the tests. */
  get tyreMarks() { return this.drift.marks.size; }
  bodiesOn() { return this.actors.flatMap((f) => { const k = this.shown.get(f.id), m = this.company.mask(f.id); return k ? { id: f.id, x: k.x, y: k.y, z: k.z, v: Math.hypot(f.kart.vx, f.kart.vz), hp: m?.hp ?? f.hp, hidden: this.hides(f.id), veil: this.stealth.veils.of(f.id)?.look ?? null, wears: this.views.get(f.id)?.kart.look ?? null } : []; }); }

  /** Everyone who is drawn as a kart: the fighters, then the doubles. */
  private get actors(): readonly Fighter[] { return this.company.doubles.length ? [...this.world.fighters, ...this.company.doubles] : this.world.fighters; }
  /** The doubles as fighters under negative numbers, for the sounds. */
  get doubles(): readonly Fighter[] { return this.company.doubles; }
  /** The doubles that carry a name, for `MatchHud.tag`. */
  get tagged() { return this.company.doubles.map((f) => ({ key: f.id, fighter: this.company.ownerOf(f.id)!, kart: this.shown.get(f.id)! })); }
  /** Whether this kart is hidden from the player, for names, arrows and anything else that points at karts. */
  hides(id: number) { return this.stealth.veils.has(id); }

  /** Doubles that are gone, and still have a view. */
  private leaving: number[] = [];
  /** Brings the doubles in line with the world. Those that are gone keep their view until `dismiss`, for the news about them. */
  private muster() {
    this.troupes = readDecoys(this.world as DecoyWorld, this.me);
    const { came, gone, traded } = this.company.step(this.troupes, (id) => fighterById(this.world, id));
    for (const [a, b] of traded) {
      for (const map of [this.views, this.previous, this.shown, this.leans, this.trails, this.flights] as Map<number, unknown>[]) trade(map, a, b);
      for (const fx of [this.drift, this.drifts, this.rams, this.heat, this.air, this.airs, this.flight]) fx.trade(a, b);
      // The colour and the bar go with the driver.
      for (const id of [a, b]) this.views.get(id)!.showBar = !this.owned(id);
      this.onTrade(a, b);
      if (a !== this.me.id) continue;
      const k = this.me.kart, from = this.shown.get(b)!;
      this.decoys.glide.begin(this.chase.camera, this.calm.matches, Math.hypot(k.x - from.x, k.z - from.z));
      this.chase.snap(k);
    }
    for (const f of came) {
      const owner = this.company.ownerOf(f.id)!, like = this.views.get(owner);
      if (!like) continue;
      const view = this.wardrobe.take(like.paint, like.accent);
      view.kart.setLook(like.kart.look);
      view.respawn(f.kart);
      view.like(like);
      view.showBar = !this.owned(f.id);
      this.views.set(f.id, view);
      this.previous.set(f.id, { ...f.kart });
      this.shown.set(f.id, { ...f.kart });
      this.leans.set(f.id, this.slopeOf(f.kart));
    }
    this.leaving.push(...gone);
  }
  /** The player, or a double of theirs. */
  private owned(id: number) { return id === this.me.id || this.company.ownerOf(id) === this.me.id; }
  private dismiss(gone: readonly number[], seen: boolean) {
    for (const key of gone) {
      const view = this.views.get(key), at = this.shown.get(key);
      if (seen && at && !this.faked.has(key) && !this.world.events.some((e) => (e as { type: string }).type === 'doublePop' && (e as unknown as { double: number }).double === -key)) this.decoys.left(at);
      this.endFlair(key, this.faked.has(key));
      if (view && !this.faked.has(key)) this.wardrobe.give(view);
      for (const map of [this.views, this.previous, this.shown, this.leans]) map.delete(key);
    }
  }
  /** A double is knocked out for show, with everything that a real knockout has. */
  private fake(key: number) {
    const view = this.views.get(key), at = this.shown.get(key);
    if (!view || !at) return;
    this.faked.set(key, view);
    this.knock(key, view, at, at.vx * 0.5, at.vz * 0.5);
  }
  private unfake(key: number) {
    const view = this.faked.get(key);
    if (!view) return;
    this.faked.delete(key);
    this.shows.get(key)?.stop();
    this.shows.delete(key);
    this.wardrobe.give(view);
  }
  /** The wreck, the blast and the equipped effect of a knockout. */
  private knock(id: number, view: FighterView, k: KartState, vx: number, vz: number) {
    const { kart } = view;
    this.shows.get(id)?.stop();
    // Whatever stands on the ground stands on it upright, even for a kart hit in mid-flip.
    kart.level();
    const show = this.flair.eliminate(kart.flair.elimination, { x: k.x, y: this.floor(k.x, k.y, k.z), z: k.z, yaw: k.yaw, kart, own: id === this.me.id });
    if (show) this.shows.set(id, show);
    const keeps = show ? KEEPS[show.id] : { wreck: true, blast: true };
    view.destroy(k, vx, vz, keeps.wreck);
    if (keeps.blast) this.fx.explosion(k.x, k.y + 0.7, k.z, 5);
    this.rumble(k.x, k.y, k.z, 0.6);
  }
  private disband() {
    this.dismiss([...this.leaving.splice(0), ...this.company.clear()], false);
    for (const key of [...this.faked.keys()]) this.unfake(key);
    this.decoys.clear(this.chase.camera);
  }

  /** Matches the views to whoever is in the world now. */
  sync() {
    const { world, views } = this;
    for (const [id, view] of views) {
      if (isDouble(id) || world.fighters.some((f) => f.id === id)) continue;
      view.hide();
      this.endFlair(id);
      this.spare.set(this.colours.get(id)!, view);
      for (const map of [views, this.previous, this.shown, this.colours, this.leans]) map.delete(id);
    }
    world.fighters.forEach((f, i) => {
      if (views.has(f.id)) return;
      const { paint, accent } = this.livery(f, i);
      const view = this.spare.get(paint) ?? new FighterView(this.scene, this.graphics, this.models, paint, accent);
      this.spare.delete(paint);
      view.showBar = f !== this.me;
      views.set(f.id, view);
      this.colours.set(f.id, paint);
      this.previous.set(f.id, { ...f.kart });
      this.shown.set(f.id, { ...f.kart });
      view.respawn(f.kart);
    });
  }

  /** The world is on another map now. */
  remap() {
    this.crates.place(this.world.pickups);
    this.pads.clear();
    this.drift.clear();
    this.rams.clear();
    this.heat.clear();
    this.meme.clear();
    this.tricks.clear(this.chase.camera);
    this.brawl.clear(this.memeScene);
    this.hustle.clear();
    this.utha.clear();
    this.stealth.clear();
    this.disband();
    this.air.clear();
    this.airs.clear();
    this.mark.clear();
    this.leans.clear();
    this.grounded();
  }

  /** Forgets every flight. */
  private grounded() {
    this.flight.clear();
    this.flights.clear();
    this.spot.clear();
    this.dodged.length = 0;
    this.misses.clear();
  }

  /** The simulation moved a kart between ticks. Blending carries on from the new place. */
  shift(f: { id: number }, dx: number, dy: number, dz: number, dyaw: number) {
    // The server can have changed two of them round since the last tick. They have to trade before anything is moved.
    this.muster();
    const from = this.previous.get(f.id);
    if (!from) return;
    from.x += dx;
    from.y += dy;
    from.z += dz;
    from.yaw += dyaw;
  }

  /** Looks only: the simulation has no idea who is driving. */
  setLook(f: Fighter, look: Look) {
    this.views.get(f.id)?.kart.setLook(look);
    for (const d of this.company.of(f.id)) this.views.get(d.id)?.kart.setLook(look);
  }

  /** What the sounds need to know. Someone who has just left has nothing equipped. */
  flairOf(f: Fighter) {
    const kart = this.views.get(f.id)?.kart, drift = this.drifts.of(f.id), heat = this.heatOf(f);
    return { trail: kart?.flair.trail ?? 'none', elimination: kart?.flair.elimination ?? 'standard', boost: kart && f.alive ? clamp(this.boost(f) || 0, 0, 1) : 0, drift, heat, air: this.airs.of(f.id) };
  }

  private heatOf(f: Fighter): HeatView | null {
    return f.alive ? readHeat(this.driving(f)) : null;
  }

  /** Builds the shaders of these effects before play, so the first one does not stall. Building a new one ends any that are running. */
  prepare(renderer: WebGLRenderer, scene: Scene, looks: readonly Look[]) {
    const ids = [...new Set<string>(looks.flatMap((l) => [l.trail, l.elimination]))].filter((id) => id === 'none' || isTrail(id) || isElimination(id)).filter((id) => !this.ready.has(id));
    if (!ids.length) return;
    for (const id of ids) this.ready.add(id);
    this.shows.clear();
    this.meme.prepare(renderer, scene, this.chase.camera);
    this.tricks.prepare(renderer, scene, this.chase.camera);
    this.brawl.prepare(renderer, scene, this.chase.camera);
    this.hustle.prepare(renderer, scene, this.chase.camera);
    this.utha.prepare(renderer, scene, this.chase.camera);
    this.stealth.prepare(renderer, scene, this.chase.camera);
    this.flair.prepare(renderer, scene, this.chase.camera, ids, this.views.get(this.me.id)?.kart);
  }

  /** Takes a kart's trail off and ends its knockout effect, leaving nothing behind. */
  private endFlair(id: number, show = false) {
    this.trails.get(id)?.release();
    this.trails.delete(id);
    if (!show) {
      this.shows.get(id)?.stop();
      this.shows.delete(id);
    }
    this.stealth.drop(id);
    this.drift.drop(id);
    this.drifts.drop(id);
    this.rams.drop(id);
    this.heat.drop(id);
    this.meme.drop(id);
    this.air.drop(id);
    this.airs.drop(id);
    this.flight.drop(id);
    this.flights.delete(id);
  }

  /** The trail this kart should have, refitted after a change of look. */
  private trailOf(f: Fighter, { flair, bodyId }: KartView) {
    let trail = this.trails.get(f.id) ?? null;
    if (trail && trail.id !== flair.trail) {
      trail.release();
      this.trails.delete(f.id);
      trail = null;
    }
    // Without a trail, plain exhaust jets still show the thrust.
    if (!trail) this.trails.set(f.id, trail = this.flair.trail(flair.trail, bodyId) ?? this.flair.stock(bodyId));
    trail.setBody(bodyId);
    return trail;
  }

  lookOf(f: Fighter) {
    return this.views.get(f.id)!.kart.look;
  }

  styleOf(f: Fighter) {
    return this.views.get(f.id)!.kart.style;
  }

  driverOf(f: Fighter) {
    return this.views.get(f.id)!.kart.driverId;
  }

  bodyOf(f: Fighter) {
    return this.views.get(f.id)!.kart.bodyId;
  }

  has(f: Fighter) {
    return this.views.has(f.id);
  }

  shownKart(f: Fighter) {
    return this.shown.get(f.id)!;
  }

  /** Jumps to the simulation's positions with no blending. */
  snap(f: Fighter) {
    Object.assign(this.previous.get(f.id)!, f.kart);
    Object.assign(this.shown.get(f.id)!, f.kart);
    this.leans.set(f.id, this.slopeOf(f.kart));
  }

  private slopeOf(k: KartState) {
    return k.air > 0 ? 0 : slopeAt(this.world.arena, k.x, k.y, k.z);
  }

  /** Puts a kart back on screen at rest, undoing any wreckage. */
  settle(f: Fighter) {
    this.snap(f);
    const view = this.views.get(f.id)!;
    view.wreck.clear();
    this.endFlair(f.id);
    view.respawn(f.kart);
  }

  clear() {
    this.shows.clear();
    this.drift.clear();
    this.drifts.clear();
    this.rams.clear();
    this.heat.clear();
    this.meme.clear();
    this.tricks.clear(this.chase.camera);
    this.brawl.clear(this.memeScene);
    this.hustle.clear();
    this.utha.clear();
    this.stealth.clear();
    this.disband();
    this.air.clear();
    this.airs.clear();
    this.mark.clear();
    this.grounded();
    this.lines.clear();
    this.pads.clear();
    this.flair.clear();
    this.fx.clear();
    this.waves.clear();
    this.shake.clear();
    this.hud.reset();
  }

  /** Call right before each tick. */
  beforeTick() {
    for (const f of this.actors) if (this.previous.has(f.id)) Object.assign(this.previous.get(f.id)!, f.kart);
  }

  /** Call right after each tick. Effects start here, so their density never depends on frame rate. */
  afterTick(inputs: ReadonlyMap<number, CombatInput>) {
    this.inputs = inputs;
    // First, because a dodge may be confirmed on this very tick.
    this.misses.watch(this.world.projectiles, this.world.fighters);
    this.muster();
    for (const e of this.world.events) this.play(e);
    this.dismiss(this.leaving.splice(0), true);
    for (const p of this.shots) {
      if (p.kind !== 'rocket') continue;
      // A shot sent back faster than it was launched burns brighter.
      const look = 'launch' in p && Math.hypot(p.vx, p.vz) > p.launch * 1.05 ? PALETTE.flame : PALETTE.trail;
      this.fx.puffs.add(look, p.x - p.vx * 0.012, p.y, p.z - p.vz * 0.012, spread(0.5), 0.3 + Math.random() * 0.4, spread(0.5), 0.17, 0.42, 0.7, 0.5, 1.5);
    }
    for (const f of this.actors) {
      const view = this.views.get(f.id);
      if (!f.alive || !view) continue;
      if (f.contact.impact > 3) view.kart.hit(f.contact.impact);
      if (f.flaming) this.flames(f);
      if (f.burn > 0) this.burning(f);
      // Smoke would follow a hidden kart about. The bar and the smoke of a body go together.
      if (!this.stealth.veils.has(f.id)) this.ailing(f, this.company.mask(f.id)?.hp ?? f.hp);
    }
  }

  /** Real shots and those of the doubles, which look the same. */
  private get shots() { const { fakes } = this.troupes; return fakes.length ? [...this.world.projectiles, ...fakes] : this.world.projectiles; }

  /** World position of a point on the equipped weapon, `ahead` metres along the barrel. */
  private muzzle(k: KartState, ahead: number) {
    const { x, y, z } = KartView.MOUNT;
    const [s, c] = [Math.sin(k.yaw), Math.cos(k.yaw)];
    const dx = x * c + (z + ahead) * s;
    return { x: k.x + dx, y: k.y + y + 0.12 + dx * this.slopeOf(k), z: k.z - x * s + (z + ahead) * c };
  }

  private flames(f: Fighter) {
    const k = f.kart;
    const from = this.muzzle(k, 0.85);
    const life = 0.36;
    const angle = flameAngle(f);
    // More flames as the cone opens, so it never looks thin.
    const count = angle > (FLAMETHROWER.halfAngle + FLAMETHROWER.wideHalfAngle) / 2 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const yaw = k.yaw + spread(angle * 0.8);
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      sweepCover(this.world.arena, k.x, k.y + 0.75, k.z, s * FLAMETHROWER.range, 0, c * FLAMETHROWER.range, 0, this.hit);
      // Fire visibly stops at the same cover that stops the damage.
      const reach = Math.max(0.4, FLAMETHROWER.range * this.hit.t - 1);
      const speed = reach / life;
      this.fx.puffs.add(PALETTE.flame, from.x, from.y, from.z, s * speed + k.vx, spread(1.1) - 0.8, c * speed + k.vz,
        0.12, 0.42 + Math.random() * 0.34, life + Math.random() * 0.06, 5, 0.1);
    }
  }

  private burning(f: Fighter) {
    if ((this.world.tick + f.id) % 4) return;
    const k = f.kart;
    this.fx.puffs.add(PALETTE.flame, k.x + spread(0.7), k.y + 0.6 + Math.random() * 0.5, k.z + spread(0.7), k.vx * 0.8, 2.2, k.vz * 0.8, 0.16, 0.36, 0.34, 3, 1);
  }

  /** Smoke, then fire, as a kart nears destruction. */
  private ailing(f: Fighter, hp: number) {
    if (hp > 50) return;
    const every = hp <= 25 ? 4 : 9;
    if ((this.world.tick + f.id * 3) % every) return;
    const k = f.kart;
    const x = k.x - Math.sin(k.yaw) * 0.8;
    const z = k.z - Math.cos(k.yaw) * 0.8;
    this.fx.puffs.add(PALETTE.soot, x + spread(0.2), k.y + 1, z + spread(0.2), k.vx * 0.35, 1.8, k.vz * 0.35, 0.1, 0.27, 0.6, 1.4, 1.2);
    if (hp <= 25) this.fx.puffs.add(PALETTE.flame, x + spread(0.3), k.y + 0.9, z + spread(0.3), k.vx * 0.8, 1.6, k.vz * 0.8, 0.2, 0.1, 0.25, 2, 1);
  }

  /** Closer blasts shake more. Nothing beyond about 30 m does. */
  private rumble(x: number, y: number, z: number, strength: number) {
    const d = Math.hypot(x - this.me.kart.x, y - this.me.kart.y, z - this.me.kart.z);
    this.shake.add(strength * Math.max(0, 1 - d / 30));
  }

  private play(e: CombatEvent) {
    const { fx, me, world } = this;
    const view = (id: number) => this.views.get(id)!;
    const fighter = (id: number) => fighterById(world, id)!;
    // Someone may have left while their last events were on the way.
    const about = 'fighter' in e ? [e.fighter] : e.type === 'ram' ? [e.attacker, e.target] : 'target' in e ? [e.target] : e.type === 'bump' ? [e.a, e.b] : [];
    if (about.some((id) => !this.views.has(id as number))) return;
    const news = readNews(e);
    if (news) return this.flew(news);
    const meme = readMemeNews(e, world);
    if (meme) this.meme.play(meme, this.memeScene);
    const trick = readTrickNews(e, world);
    if (trick) this.tricks.play(trick, this.memeScene);
    const brawl = readBrawlNews(e, world);
    if (brawl) this.brawl.play(brawl, this.memeScene);
    const hustle = readHustleNews(e);
    if (hustle) this.hustle.play(hustle, this.memeScene);
    const utha = readUthaNews(e);
    if (utha) this.utha.play(utha, this.memeScene);
    const stealth = readStealthNews(e, (id) => fighterById(world, id)?.kart ?? null);
    if (stealth) this.stealth.play(stealth, this.memeScene);
    const decoy = readDecoyNews(e);
    if (decoy && this.decoys.play(decoy, this.memeScene, (id) => [fighter(id), ...this.company.of(id)].map((f) => f.kart))) {
      const latch = asLatch(decoy);
      if (latch) this.brawl.play(latch, this.memeScene);
      const strike = asStrike(decoy);
      if (strike) this.stealth.play(strike, this.memeScene);
      if (decoy.kind === 'hurt') this.views.get(decoy.key)?.damaged(decoy.amount);
      else if (decoy.kind === 'found') { this.crates.feign(decoy.x, decoy.z); fx.collect(decoy.x, this.floor(decoy.x, decoy.y, decoy.z), decoy.z); }
      else if (decoy.kind === 'shoot') {
        const k = this.company.find(decoy.key)?.kart;
        this.views.get(decoy.key)?.fired();
        if (k && decoy.weapon === 'rocket') this.launched(k);
      } else if (decoy.kind === 'dud' && !decoy.seen) { fx.explosion(decoy.x, decoy.y, decoy.z, WEAPON_BLAST[decoy.weapon]); this.rumble(decoy.x, decoy.y, decoy.z, 0.75); }
    }
    switch (e.type) {
      case 'pickup': {
        const k = fighter(e.fighter).kart;
        this.crates.collect(e.pickup, k.x, k.z);
        fx.collect(world.pickups[e.pickup].x, world.pickups[e.pickup].y, world.pickups[e.pickup].z);
        break;
      }
      case 'pickupReady': {
        const p = world.pickups[e.pickup];
        fx.ring(p.x, p.y, p.z, 1.8, 0xffe14a, 0xa678ff);
        break;
      }
      case 'padTaken': {
        const taker = fighter(e.fighter);
        const shown = this.pads.collect(e.pad, () => (taker.alive && this.shown.get(e.fighter)) || null);
        if (shown && taker === me) this.hud.refuelled(e.fuel / BOOST.tank, world.pads[e.pad].kind === 'large');
        break;
      }
      case 'fire': {
        const k = fighter(e.fighter).kart;
        view(e.fighter).fired();
        if (e.weapon === 'bat') view(e.fighter).swing();
        else if (e.weapon === 'horn') {
          this.waves.blast(k.x, k.y, k.z, k.yaw, this.slopeOf(k));
          const m = this.muzzle(k, 0.7);
          fx.muzzle(m.x, m.y, m.z, 1.3);
          view(e.fighter).kart.hit(7);
          this.rumble(k.x, k.y, k.z, 0.7);
        } else if (e.weapon === 'rocket') {
          this.launched(k);
          if (e.fighter === me.id) this.shake.add(0.3);
        } else if (e.weapon === 'shield') fx.ring(k.x, k.y, k.z, 3, 0xffffff, 0x4fd6ff);
        break;
      }
      case 'shot': {
        const k = fighter(e.fighter).kart;
        view(e.fighter).fired();
        const m = this.muzzle(k, MUZZLE);
        fx.muzzle(m.x, m.y, m.z, 0.6 + Math.random() * 0.2);
        fx.tracer(m.x, m.y, m.z, e.tx, e.ty, e.tz);
        if (e.hit !== 'none') fx.impact(e.tx, e.ty + 0.05, e.tz, e.hit === 'kart' ? 0.7 : 0.45);
        if (e.hit !== 'none') fx.sparks(e.tx, e.ty + 0.05, e.tz, 3, 5);
        if (e.fighter === me.id) this.shake.add(0.09);
        break;
      }
      case 'batHit': {
        view(e.fighter).struck(e.perfect);
        fx.impact(e.x, e.y, e.z, e.perfect ? 2.2 : 1.1, e.perfect ? 0xffc02e : 0xffffff);
        fx.sparks(e.x, e.y, e.z, e.perfect ? 18 : 7, e.perfect ? 12 : 7);
        if (e.perfect) fx.ring(e.x, this.floor(e.x, e.y, e.z), e.z, 4.5, 0xffffff, 0xffc02e, 0.4);
        if (e.fighter !== me.id) break;
        this.shake.add(e.perfect ? 0.6 : 0.3);
        if (e.perfect) this.hud.shout('SIXER!', 'six');
        else if (e.target !== 'kart') this.hud.shout(e.late > 0 ? 'Returned. A touch late' : 'Returned. A touch early', 'note');
        break;
      }
      case 'batMiss':
        if (e.fighter === me.id) this.hud.shout(e.early ? 'Missed! Too early' : 'Missed!', 'miss');
        break;
      case 'hornPush':
        fx.impact(e.x, e.y, e.z, e.target === 'kart' ? 0.9 : 0.6, 0xffe14a);
        if (e.target === 'kart') fx.sparks(e.x, e.y, e.z, 5, 6);
        break;
      case 'ignite': {
        const k = fighter(e.target).kart;
        fx.impact(k.x, k.y + 1, k.z, 1.4, 0xff8a24);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * 6.28;
          fx.puffs.add(PALETTE.flame, k.x, k.y + 0.6, k.z, Math.cos(a) * 3 + k.vx, 2.5, Math.sin(a) * 3 + k.vz, 0.2, 0.55, 0.36, 2, 3);
        }
        break;
      }
      case 'activate':
      case 'flameStart':
      case 'flameStop':
      case 'padReady':
      case 'driftBoost':
        // Heard, or drawn from the state itself.
        break;
      case 'bounce':
        if (e.speed > 3) fx.impact(e.x, e.y, e.z, 0.3, 0xffffff);
        break;
      case 'explosion':
        // The parcel and the airstrike have blasts of their own.
        if (e.weapon !== 'parcel' && e.weapon !== 'airstrike') {
          // With Maaro on, a direct hit is survived, and the next moment is the one to aim in.
          const k = me.kart, thin = !!me.absorb && Math.hypot(e.x - k.x, e.y - k.y, e.z - k.z) < 4.5;
          fx.explosion(e.x, e.y, e.z, e.radius, thin);
        }
        // Eight in a row would shake the way out off the screen.
        this.rumble(e.x, e.y, e.z, e.weapon === 'airstrike' ? 0.32 : 0.75);
        break;
      case 'mineExpired':
        for (let i = 0; i < 4; i++) fx.puffs.add(PALETTE.smoke, e.x, e.y + 0.3, e.z, spread(1), 1, spread(1), 0.1, 0.3, 0.5);
        break;
      case 'damage': {
        if (e.burn) {
          view(e.target).smoulder();
          if (e.target === me.id) this.hud.smoulder();
          break;
        }
        view(e.target).damaged(e.amount);
        if (e.target !== me.id) break;
        const [dx, dz] = [e.x - me.kart.x, e.z - me.kart.z];
        this.hud.damaged(e.amount, Math.hypot(dx, dz) > 0.3 ? Math.atan2(dx, dz) : null);
        this.shake.add(Math.min(0.5, e.amount / 60));
        break;
      }
      case 'blocked': {
        const f = fighter(e.target);
        if (f.shield > 0) view(e.target).blocked();
        // Continuous fire would otherwise spark on every tick.
        if (e.weapon === 'flamethrower' && world.tick % 8) break;
        const a = Math.atan2(e.x - f.kart.x, e.z - f.kart.z);
        fx.shieldHit(f.kart.x + Math.sin(a) * 1.7, f.kart.y + 1, f.kart.z + Math.cos(a) * 1.7);
        break;
      }
      case 'ko': {
        const f = fighter(e.target);
        view(e.target).veil = null;
        if (e.attacker === me.id && e.target !== me.id) this.decoys.realKo();
        this.knock(e.target, view(e.target), f.kart, e.vx, e.vz);
        const self = e.attacker === e.target;
        const weapon = WEAPONS[e.weapon].noun ?? WEAPONS[e.weapon].name;
        if (e.target === me.id) this.hud.knockedOut(self && e.weapon === 'paisa' ? 'You went bankrupt.' : self ? `Caught by your own ${weapon.toLowerCase()}.` : `${fighterById(world, e.attacker)?.name ?? 'Someone'} got you with ${/^[aeiou]/i.test(weapon) ? 'an' : 'a'} ${weapon.toLowerCase()}.`);
        else if (e.attacker === me.id) this.hud.say(`You knocked out ${f.name}`);
        break;
      }
      case 'respawn': {
        const f = fighter(e.fighter);
        this.snap(f);
        this.endFlair(e.fighter);
        view(e.fighter).respawn(f.kart);
        fx.ring(f.kart.x, f.kart.y, f.kart.z, 2.6, 0xffffff, 0x7fe9ff);
        if (f === me) {
          this.putAway();
          this.chase.snap(f.kart);
          this.shake.clear();
        }
        break;
      }
      case 'bump':
        if (e.speed > 3) {
          fx.sparks(e.x, e.y + 0.5, e.z, Math.min(8, Math.round(e.speed / 2)), 5);
          for (const id of [e.a, e.b]) view(id).kart.hit(e.speed);
        }
        break;
      case 'ram': {
        const mine = e.attacker === me.id || e.target === me.id, strength = severityOf(e);
        if (!this.rams.play(e, mine, fighter(e.attacker).kart)) break;
        view(e.target).kart.jolt(e.nx, e.nz, strength);
        view(e.attacker).kart.jolt(-e.nx, -e.nz, strength * (e.mutual ? 1 : 0.45));
        this.shake.add(shakeOf(e, me.id, Math.hypot(e.x - me.kart.x, e.z - me.kart.z)));
        break;
      }
      case 'boostReward':
        if (e.fighter === me.id) this.hud.rewarded(e.reason, e.fuel / BOOST.tank);
        break;
      case 'weaponEmpty':
        break;
    }
  }

  private launched(k: KartState) {
    const m = this.muzzle(k, MUZZLE), back = this.muzzle(k, -0.7);
    this.fx.muzzle(m.x, m.y, m.z, 1.1);
    for (let i = 0; i < 5; i++) {
      this.fx.puffs.add(PALETTE.smoke, back.x, back.y, back.z, -Math.sin(k.yaw) * 5 + spread(1.5), 0.5, -Math.cos(k.yaw) * 5 + spread(1.5), 0.12, 0.35, 0.4, 1, 4);
    }
  }

  /** Something the rules confirmed in the air. Everyone sees the cut of a dodge. Only its driver is told about the reward. */
  private flew(news: FlightNews) {
    if (news.kind === 'dodge') {
      const key = `${news.fighter} ${news.rocket}`;
      if (this.dodged.includes(key)) return;
      this.dodged.push(key);
      if (this.dodged.length > 16) this.dodged.shift();
      const at = this.shown.get(news.fighter)!;
      // Online the rocket may never have been seen close by. Then the cut lies along the kart.
      const miss = this.misses.of(news.rocket, news.fighter) ?? { x: at.x, y: Math.max(0.5, at.y - 0.3), z: at.z, dx: Math.sin(at.yaw), dz: Math.cos(at.yaw) };
      this.flight.dodge(news.fighter, miss, at, news.fighter === this.me.id);
      if (news.fighter === this.me.id) this.lines.burst(0x7fe9ff);
    }
    if (news.fighter === this.me.id) this.hud.flew(news);
  }

  /** Blends every kart and projectile between ticks. `alpha` runs from 0 to 1. */
  update(alpha: number, dt: number) {
    this.time += dt;
    const { world, time } = this;
    this.flair.calm = this.calm.matches;
    this.stealth.hide(dt, readStealth(world, this.me.id), this.me.id);
    for (const f of this.actors) {
      const from = this.previous.get(f.id);
      if (!from) continue;
      const shown = this.shown.get(f.id)!;
      for (const key of Object.keys(shown) as (keyof KartState)[]) shown[key] = lerp(from[key], f.kart[key], alpha);
      // The rules number the doubles from 1 up, like everything else.
      const o = this.offset(Math.abs(f.id));
      if (o) {
        shown.x += o.x;
        shown.y += o.y;
        shown.z += o.z;
        shown.yaw += o.yaw;
      }
      const view = this.views.get(f.id)!;
      view.kart.calm = this.calm.matches;
      const heat = this.heatOf(f);
      // Thrust in the air hums through the kart, far below the shaking of an overboost.
      view.kart.rattle = Math.max(rattleOf(heat), f.alive && f.kart.air && this.driving(f).boosting ? 0.24 : 0);
      const was = this.leans.get(f.id) ?? 0;
      const slope = was + (this.slopeOf(shown) - was) * damp(14, dt);
      this.leans.set(f.id, slope);
      const ground = this.floor(shown.x, shown.y, shown.z), rules = this.driving(f);
      // On the road there is nothing under the wheels but the road, whatever a correction is doing to the height.
      const { view: air, cue } = this.airs.update(dt, f.id, rules, rules.air ? shown.y - ground : 0, slopeAt(world.arena, shown.x, shown.y, shown.z), f.alive, from, alpha);
      view.kart.air = air;
      view.gilding = this.meme.chappals.gilding(f.id);
      view.veil = this.stealth.veils.of(f.id);
      view.mask = this.company.mask(f.id);
      if (cue) {
        view.kart.airCue(cue);
        if (cue.kind === 'land' && f === this.me) {
          this.chase.land(cue.fall);
          // A slam has a shake of its own.
          if (cue.fall <= SLAM_FALL) this.shake.add(0.32 * landingForce(cue.fall) ** 2);
        }
      }
      view.update(f, shown, this.inputOf(f), dt, time, { floor: this.floor, slope });
      let watch = this.flights.get(f.id);
      if (!watch) this.flights.set(f.id, watch = new FlightWatch());
      const flying = watch.step(dt, air), power = f.alive ? this.boost(f) || 0 : 0;
      if (f === this.me) for (const c of flying) if (c.kind === 'trick') this.hud.tried(c.trick, c.times);
      const drift = this.drifts.update(f.id, this.driving(f), f.alive);
      const { spin: pose, flair: { trail } } = view.kart, aloft = air?.up ? air.flight : null;
      this.trailOf(f, view.kart).update(dt, shown, clamp(power, 0, 1), aloft ? { above: air!.above, rise: air!.rise, turn: pose.turn, shift: pose.shift, held: pose.held, push: aloft.push } : null);
      if (!f.alive) continue;
      this.drift.update(dt, f.id, shown, view.kart.bodyId, drift, f === this.me, slope);
      this.rams.update(dt, f.id, shown, view.kart.bodyId, f === this.me, slope);
      this.heat.update(dt, f.id, shown, view.kart.bodyId, heat, f === this.me, slope);
      this.air.update(dt, f.id, shown, view.kart.bodyId, air, cue, pose, f === this.me);
      this.flight.update(dt, f.id, shown, view.kart.bodyId, trail, air, flying, pose, watch.spin, f === this.me);
    }
    const mine = this.drifts.of(this.me.id);
    this.chase.boost = this.flairOf(this.me).boost;
    this.chase.burst = mine?.firing ? mine.burst : 0;
    const flight = this.airs.of(this.me.id);
    this.chase.flipping = !!flight?.flip;
    const at = this.shown.get(this.me.id)!, aloft = flight?.up ? flight.flight ?? null : null;
    this.chase.flight = aloft && { thrust: aloft.thrust > 0, level: this.nose.set(0, 0, 1).applyQuaternion(aloft.attitude).z, tipped: aloft.attitude.angleTo(LEVEL), above: flight!.above };
    // Under thrust nobody can say where it ends, so there is only the ring straight below.
    // The caster has a mark of its own for the slam. Everyone else who is held up comes down later, so further on.
    const utha = readUtha(world, this.me.id, () => slamSpot(world.arena, this.me.kart), (id) => slamLanding(world, world.lifts.find((l) => l.id === id)!)), casting = utha.lifts.some((l) => l.fighter === this.me.id);
    const land = aloft && !aloft.thrust && !casting ? landingSpot(at, flight!.above, this.floor, gravityAt(world, this.me, world.tick + 1)) : null;
    this.mark.update(dt, at, land ? null : flight, world.arena);
    this.spot.update(dt, land ?? at, land && { ...flight!, above: LAND_RING, slope: slopeAt(world.arena, land.x, land.y - LAND_RING, land.z) }, world.arena);
    this.lines.update(dt, mine, this.flair.calm, aloft?.thrust ?? 0);
    this.pads.update(readPads(world), dt, this.chase.camera.position);
    const back = (1 - alpha) * SIM.dt;
    this.meme.update(dt, withFakeParcels(readMeme(world), world as DecoyWorld), back, this.memeScene);
    this.tricks.update(dt, readTricks(world, this.me), back, this.memeScene);
    this.brawl.update(dt, withFakeTows(readBrawl(world, this.me), world as DecoyWorld), back, this.memeScene);
    this.hustle.update(dt, readHustle(world, looseMarks(world)), this.memeScene);
    this.utha.update(dt, utha, this.memeScene);
    this.stealth.update(dt, this.memeScene);
    this.decoys.update(dt, this.troupes);
    this.flair.update(dt, this.chase.camera.position);
    this.drift.frame(dt);
    this.rams.frame(dt);
    this.crates.update(world.pickups, dt, time);

    const { shots } = this;
    this.rockets.sync(shots.filter((p) => p.kind === 'rocket'));
    this.grenades.sync(shots.filter((p) => p.kind === 'grenade'));
    for (const p of shots) {
      if (p.kind !== 'rocket' && p.kind !== 'grenade') continue;
      const mesh = (p.kind === 'rocket' ? this.rockets : this.grenades).used.get(p.id)!;
      mesh.position.set(p.x - p.vx * back, p.y - p.vy * back, p.z - p.vz * back);
      if (p.kind === 'rocket') {
        mesh.rotation.set(0, Math.atan2(p.vx, p.vz), time * 9, 'YXZ');
      } else {
        const speed = Math.hypot(p.vx, p.vz);
        mesh.rotation.set(mesh.rotation.x + speed * dt * 0.9, Math.atan2(p.vx, p.vz), 0, 'YXZ');
        // Throbs faster as the fuse burns down.
        const t = p.age / ticks(GRENADE.fuse);
        mesh.scale.setScalar(1 + 0.18 * t * Math.max(0, Math.sin(time * (14 + 30 * t))));
      }
    }
    this.mines.sync(world.mines);
    for (const m of world.mines) {
      const { root, light } = this.mines.used.get(m.id)!;
      const armed = m.age >= ticks(LANDMINE.armTime);
      const t = Math.min(1, m.age / 9);
      root.position.set(m.x - m.vx * back, m.y + (1 - t) * 0.6, m.z - m.vz * back);
      const left = ticks(LANDMINE.life) - m.age;
      const lit = armed && Math.floor(m.age / (left < 120 ? 5 : 16)) % 2 === 0;
      layFlat(root, 0, slopeAt(world.arena, m.x, m.y, m.z));
      light.material = lit ? MINE_LIT : MINE_IDLE;
      light.scale.setScalar(lit ? 1.35 : 1);
    }
    this.aimGrenade();
    this.markReach();
    this.blaze.update(world.fires, time);
    this.waves.update(dt);
    this.fx.update(dt);
    // Last, once everything has been turned towards the camera, and before the chase camera moves on.
    this.decoys.glide.release(this.chase.camera);
    this.tricks.release(this.chase.camera);
  }

  /** The keys a kart is steered by. A double brings its own. */
  inputOf(f: Fighter): CombatInput {
    if (!isDouble(f.id)) return this.inputs.get(f.id) ?? IDLE;
    for (const t of this.troupes.troupes) for (const d of t.doubles) if (d.key === f.id) return { ...IDLE, ...d.input };
    return IDLE;
  }

  /** Floor marking for what the bat or horn in hand can reach. */
  private markReach() {
    const f = this.me;
    const spec = f.weapon === 'bat' ? BAT_ZONE : f.weapon === 'horn' ? HORN_ZONE : null;
    this.zone.mesh.visible = f.alive && spec !== null;
    if (spec) this.zone.place(this.shown.get(f.id)!, spec.reach, spec.halfAngle, this.leans.get(f.id) ?? 0);
  }

  private aimGrenade() {
    const f = this.me;
    const on = f.alive && f.weapon === 'grenade';
    this.aim.visible = this.dots.visible = on;
    if (!on) return;
    const shown = this.shown.get(f.id)!;
    const end = predictGrenade(this.world.arena, { ...f, kart: shown }, this.arc);
    this.aim.position.set(end.x, this.floor(end.x, end.y, end.z) + 0.04, end.z);
    layFlat(this.aim, 0, slopeAt(this.world.arena, end.x, end.y, end.z));
    this.aim.material.uniforms.time.value = this.time;
    this.arc.forEach((p, i) => this.dots.setMatrixAt(i, this.matrix.makeTranslation(p.x, p.y, p.z)));
    this.dots.instanceMatrix.needsUpdate = true;
  }

  /** Call after the chase camera has moved. */
  afterCamera(dt: number) {
    const { camera } = this.chase;
    this.decoys.frame(dt, camera, this.memeScene);
    this.stealth.frame(dt, this.memeScene);
    const e = camera.matrixWorld.elements;
    this.shake.apply(camera, dt);
    this.tricks.frame(dt, camera, this.memeScene);
    this.brawl.frame(dt, this.me.id);
    this.hustle.frame(dt, this.me.id);
    this.utha.frame(dt, this.memeScene, Math.atan2(-e[8], -e[10]));
    this.meme.frame(dt, readMeme(this.world), camera, this.me.id, this.me.alive);
    this.hud.update(this.me, Math.atan2(-e[8], -e[10]), dt, this.drifts.of(this.me.id), this.heatOf(this.me), !!this.inputs.get(this.me.id)?.boost, this.airs.of(this.me.id));
  }
}

const WEAPON_BLAST = { rocket: ROCKET.blast.radius, grenade: GRENADE.blast.radius } as const;
const IDLE: CombatInput = { throttle: false, brake: false, steer: 0, handbrake: false, fire: false };
