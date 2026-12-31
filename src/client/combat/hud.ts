import './hud.css';
import { COMBAT, type WeaponId } from '../../shared/combat/config';
import type { Fighter } from '../../shared/combat/types';
import { AirGauge } from '../air/gauge';
import type { FlightNews } from '../air/news';
import { Stunts } from '../air/stunts';
import type { AirView, Flip } from '../air/view';
import { BoostMeter } from '../boost/meter';
import { Rewards, type RewardReason } from '../boost/rewards';
import { readBoost, type ReadBoost } from '../boost/view';
import { DriftGauge } from '../drift/gauge';
import type { DriftView } from '../drift/view';
import { HeatGauge } from '../heat/gauge';
import { readQuick, type HeatView } from '../heat/view';
import { MemeHud } from '../meme/hud';
import { readHeld } from '../meme/view';
import { BrawlHud } from '../brawl/hud';
import type { BrawlWeapon } from '../brawl/view';
import { HustleHud } from '../hustle/hud';
import { onOffer } from '../hustle/link';
import type { HustleWeapon } from '../hustle/view';
import { TrickHud } from '../tricks/hud';
import { UthaHud } from '../utha/hud';
import type { UthaWeapon } from '../utha/view';
import { StealthHud } from '../stealth/hud';
import type { StealthWeapon } from '../stealth/view';
import { DecoyHud } from '../decoys/hud';
import type { DecoyWeapon } from '../decoys/view';
import { WEAPONS } from '../../shared/combat/weapons';
import { SIM } from '../../shared/tuning';
import { ICONS, NO_ICON } from './icons';

const HIT_TIME = 0.9;

/** Items that stay in the slot after their last round, until they are over. */
const LASTING = new Set<string>(['tow', 'maaro', 'ruko', 'paisa', 'utha', 'stealth', 'decoys'] satisfies (BrawlWeapon | HustleWeapon | UthaWeapon | StealthWeapon | DecoyWeapon)[]);

/** Temporary combat HUD. Reads the simulation and only touches the page when something changed. */
export class CombatHud {
  private root = document.getElementById('hud')!;
  private seen = new Map<string, string>();
  private hits: { el: HTMLElement; bearing: number; left: number }[];
  private nextHit = 0;
  private edge = 0;
  private feedLeft = 0;
  private cause = '';
  private shoutLeft = 0;
  private meter = new BoostMeter();
  private gauge = new DriftGauge();
  private rewards = new Rewards();
  private heat = new HeatGauge();
  private air = new AirGauge();
  private stunts = new Stunts();
  /** Everything about the chappal and the parcel. */
  readonly meme = new MemeHud();
  /** Reversed steering, aiming from above, and bombs overhead. */
  readonly tricks = new TrickHud();
  /** Both ends of the tow cable, and the bank of damage. */
  readonly brawl = new BrawlHud();
  /** The queue of caught shots, the gamble, and the copies left of a weapon. */
  readonly hustle = new HustleHud();
  /** The lift: the caster's prompt, what the lifted have to do, and the way out of a slam. */
  readonly utha = new UthaHud();
  /** The hidden driver's clock and prompt, and the heart that anyone near one sees. */
  readonly stealth = new StealthHud();
  /** Which double to swap with, and the mock knockout for whoever falls for one. */
  readonly decoys = new DecoyHud();
  /** Where the boost meter gets its numbers. Tests and previews may replace it. */
  boost: ReadBoost = readBoost;
  /** Whether low health is speeding up your fuel. Tests and previews may replace it too. */
  quick = readQuick;

  constructor() {
    this.root.innerHTML = `
      <div class="edge"></div><div class="hits"><i></i><i></i><i></i><i></i></div>
      <div class="kos card">KOs <b></b></div>
      <div class="feed card" role="status"></div>
      <div class="shout" role="status"></div>
      <div class="down card" hidden><p></p><b></b></div>
      <div class="gear">
        <div class="weapon card"><div class="icon"></div><div><div class="name"></div><div class="count"></div><div class="fuel"><i></i></div></div></div>
        <div class="health card"><div class="track"><i class="lost"></i><i class="now"></i></div><b></b></div>
      </div>`;
    this.find('.gear').append(this.meter.root);
    this.meter.root.append(this.rewards.root);
    this.gauge.root.append(this.heat.root, this.air.root);
    // Its rim goes behind everything there is to read.
    this.root.prepend(this.stealth.heart);
    this.root.append(this.decoys.over, this.gauge.root, this.stunts.root, this.meme.root, this.tricks.root, this.brawl.root);
    // Under the tow's cards: a kart can be on a cable and have a queue of its own.
    this.find('.brawl .cards').append(this.stealth.root, this.decoys.root, this.utha.root, this.hustle.root);
    this.find('.weapon').append(this.hustle.badge);
    this.find('.count').after(this.meme.pips);
    this.hits = [...this.root.querySelectorAll<HTMLElement>('.hits i')].map((el) => ({ el, bearing: 0, left: 0 }));
    this.root.hidden = false;
  }

  private find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
  private changed(key: string, value: string) {
    if (this.seen.get(key) === value) return false;
    this.seen.set(key, value);
    return true;
  }
  private replay(el: HTMLElement, name: string) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  /** `bearing` is the world direction toward whatever dealt the damage, or null when it was right on top. */
  damaged(amount: number, bearing: number | null) {
    this.edge = Math.min(1, this.edge + 0.15 + amount / 90);
    if (bearing === null) return;
    // Continuous damage from one side refreshes its marker instead of using them all.
    const near = this.hits.find((h) => h.left > 0 && Math.abs(Math.atan2(Math.sin(h.bearing - bearing), Math.cos(h.bearing - bearing))) < 0.35);
    const h = near ?? this.hits[this.nextHit++ % this.hits.length];
    h.bearing = bearing;
    h.left = HIT_TIME;
  }

  say(text: string) {
    this.find('.feed').textContent = text;
    this.feedLeft = 1.8;
  }

  /** Big, brief feedback above the kart. */
  shout(text: string, look: 'six' | 'note' | 'miss') {
    const el = this.find('.shout');
    el.textContent = text;
    el.className = `shout ${look}`;
    this.replay(el, 'on');
    this.shoutLeft = look === 'six' ? 1.1 : 0.9;
  }

  /** You took a boost pad. `share` is what it really added to the tank, from 0 to 1. */
  refuelled(share: number, full: boolean) {
    this.gauge.gained(share, full);
  }

  /** You earned fuel. `share` is what it really added to the tank, from 0 to 1. */
  rewarded(reason: RewardReason, share: number) {
    this.rewards.add(reason, share);
    if (share > 0) this.meter.surge();
  }

  /** You turned right over in the air. Whether it pays is not known yet. */
  tried(trick: Flip, times: number) {
    this.stunts.tried(trick, times);
  }

  /** The rules paid for something you did in the air. */
  flew(news: FlightNews) {
    this.stunts.confirmed(news);
    if (news.fuel > 0) this.meter.surge();
  }

  /** Lingering burn: a steady low glow rather than a hit. */
  smoulder() {
    this.edge = Math.max(this.edge, 0.3);
  }

  knockedOut(cause: string) {
    this.cause = cause;
  }

  reset() {
    this.edge = this.feedLeft = this.shoutLeft = 0;
    for (const h of this.hits) h.left = 0;
    this.gauge.reset();
    this.rewards.reset();
    this.heat.reset();
    this.air.reset();
    this.stunts.reset();
    this.meter.reset();
    this.meme.reset();
    this.tricks.reset();
    this.brawl.reset();
    this.hustle.reset();
    this.utha.reset();
    this.stealth.reset();
    this.decoys.reset();
  }

  /** `trying` is whether you hold the boost key, so that a locked boost can say why nothing happens. */
  update(f: Fighter, cameraYaw: number, dt: number, drift: DriftView | null = null, heat: HeatView | null = null, trying = false, air: AirView | null = null) {
    if (this.changed('kos', String(f.kos))) {
      this.find('.kos b').textContent = String(f.kos);
      if (f.kos) this.replay(this.find('.kos'), 'bump');
    }
    const hp = Math.ceil(f.hp);
    if (this.changed('hp', String(hp))) {
      const box = this.find('.health');
      box.querySelector('b')!.textContent = String(hp);
      for (const i of box.querySelectorAll<HTMLElement>('i')) i.style.transform = `scaleX(${f.hp / COMBAT.maxHp})`;
      box.classList.toggle('mid', hp <= 60 && hp > 30);
      box.classList.toggle('low', hp <= 30);
    }
    this.weapon(f.weapon, f.ammo, onOffer(f));
    const chappal = readHeld(f);
    this.meme.held(chappal);
    // Its catches say more than "1 / 1".
    if (this.changed('pips', String(!!chappal))) this.find('.count').hidden = !!chappal;
    const boost = this.boost(f);
    if (!f.alive) drift = heat = null;
    this.meter.update(boost && !f.alive ? { ...boost, power: 0, spent: false } : boost, drift, dt, heat, f.alive && this.quick(f));
    this.heat.update(heat, dt, trying, boost ?? undefined);
    this.rewards.update(dt);
    this.gauge.update(drift, dt);
    this.air.update(f.alive ? air : null, dt, boost);
    this.stunts.update(dt);
    const burning = f.alive && f.burn > 0;
    if (this.changed('burn', String(burning))) this.find('.health').classList.toggle('burning', burning);

    const wait = f.alive ? '' : String(Math.ceil(f.respawn / SIM.tickRate));
    if (this.changed('down', wait + this.cause)) {
      const down = this.find('.down');
      down.hidden = f.alive;
      const ready = wait === '0';
      down.classList.toggle('ready', ready);
      down.querySelector('p')!.textContent = ready ? this.cause : `${this.cause} Back in`;
      if (ready) down.querySelector('b')!.innerHTML = 'Press <kbd>Space</kbd> to respawn';
      else down.querySelector('b')!.textContent = wait;
    }

    for (const h of this.hits) {
      h.left = Math.max(0, h.left - dt);
      const opacity = Math.min(1, h.left / (HIT_TIME * 0.5)).toFixed(2);
      if (h.left <= 0 && h.el.style.opacity === '0') continue;
      h.el.style.opacity = h.left > 0 ? opacity : '0';
      // World yaw grows to the left, screen rotation to the right.
      h.el.style.transform = `rotate(${(cameraYaw - h.bearing).toFixed(3)}rad)`;
    }
    this.edge = Math.max(0, this.edge - dt * 1.8);
    const edge = (this.edge * 0.6).toFixed(2);
    if (this.changed('edge', edge)) this.find('.edge').style.opacity = edge;
    this.shoutLeft -= dt;
    if (this.shoutLeft <= 0) this.find('.shout').classList.remove('on');
    this.feedLeft -= dt;
    if (this.changed('feed', String(this.feedLeft > 0))) this.find('.feed').classList.toggle('on', this.feedLeft > 0);
  }

  /** `offer` while the fire key keeps or risks the weapon and does not use it. */
  private weapon(id: WeaponId | null, ammo: number, offer = false) {
    const spec = id && WEAPONS[id];
    const box = this.find('.weapon');
    if (this.changed('weapon', id ?? '')) {
      this.find('.icon').innerHTML = id ? ICONS[id] : NO_ICON;
      this.find('.name').textContent = spec ? spec.name : 'Find a crate';
      box.classList.toggle('empty', !id);
      box.classList.toggle('shield', id === 'shield');
      this.find('.fuel').hidden = spec?.unit !== 'ticks';
      if (id) this.replay(box, 'pop');
    }
    const count = !spec ? '' : spec.unit === 'rounds' ? String(ammo) : (ammo / SIM.tickRate).toFixed(1);
    if (this.changed('count', `${id}${count}${offer}`)) {
      const el = this.find('.count');
      el.textContent = count;
      if (spec) {
        const small = document.createElement('small');
        // The one thing here that is not used by a tap.
        const aimed = id === 'airstrike' && !offer;
        const running = spec.unit === 'rounds' && !ammo && LASTING.has(id!);
        small.textContent = aimed ? 'Hold Space to aim' : running ? ((id as string) === 'paisa' ? 'Waiting for a crate' : 'In use') : spec.unit === 'rounds' ? ` / ${spec.ammo}` : ' s left';
        if (aimed || running) el.textContent = '';
        el.append(small);
      }
      if (spec?.unit === 'ticks') this.find('.fuel i').style.transform = `scaleX(${ammo / spec.ammo})`;
    }
  }
}
