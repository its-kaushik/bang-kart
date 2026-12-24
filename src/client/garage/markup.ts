import { BODIES } from '../bodies';
import { COLOURS, DEFAULTS, FACTORY, HEADGEAR, PAINTS, WHEELS } from '../cosmetics';
import { DRIVERS } from '../drivers';
import { ELIMINATIONS, FLAIR_DEFAULTS, TRAILS } from '../flair';
import { NO_VICTORY, VICTORIES } from '../victory';
import type { FlairSlot } from '../../shared/net/looks';

export const TABS = ['driver', 'kart', 'style', 'trail', 'ko', 'victory'] as const;
export type Tab = (typeof TABS)[number];
export const SUBS = ['headgear', 'wheels', 'paint'] as const;
export type Sub = (typeof SUBS)[number];
/** The tabs that hold one animated cosmetic each, and which part of the look they set. */
export const FLAIR_TABS: Partial<Record<Tab, FlairSlot>> = { trail: 'trail', ko: 'elimination', victory: 'victory' };
/** The choice that turns each one off. */
export const STOCK: Record<FlairSlot, { id: string; name: string }> = { trail: FLAIR_DEFAULTS.trail, elimination: FLAIR_DEFAULTS.elimination, victory: NO_VICTORY };
const LABEL: Record<Tab, string> = { driver: 'Driver', kart: 'Kart', style: 'Style', trail: 'Trail', ko: 'KO', victory: 'Victory' };

const svg = (body: string) => `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#14172e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const arrow = (d: string) => svg(`<path stroke-width="8" d="${d}"/>`);
const LEFT = arrow('M54 32H11M29 13 10 32l19 19');
const RIGHT = arrow('M10 32h43M35 13l19 19-19 19');
const CHECK = '<span class="g-check"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 33l11 11 20-23" fill="none" stroke="#14172e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
/** Says whether a tile is equipped or only being looked at. The word is drawn by the stylesheet, so it is not part of the tile's name. Screen readers get it from `aria-description`. */
const WORN = '<span class="g-worn" aria-hidden="true"></span>';
const AGAIN = svg('<path stroke-width="7" d="M50 42a22 22 0 1 1 3-16"/><path stroke-width="7" d="M52 11v15H37"/>');
const SPEAKER = svg('<path stroke-width="5" fill="#14172e" d="M9 25h11l14-12v38L20 39H9z"/><path class="g-on" stroke-width="6" d="M43 23c5 5 5 13 0 18M50 15c10 9 10 25 0 34"/><path class="g-off" stroke-width="6" d="M43 25l14 14M57 25 43 39"/>');

const tile = (kind: 'driver' | 'body' | Sub | FlairSlot, id: string, name: string) =>
  `<li><button class="g-tile" type="button" data-${kind}="${id}" aria-pressed="false" tabindex="-1">
    <span class="g-art"></span>${WORN}${CHECK}<b>${name}</b></button></li>`;
/** Puts one category back to the original look. */
const reset = (kind: Sub | FlairSlot, text: string, { id, name } = STOCK[kind as FlairSlot] ?? DEFAULTS[kind as Sub]) =>
  `<button class="g-tile g-reset" type="button" data-${kind}="${id}" aria-pressed="false" tabindex="-1">
    <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#14172e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 22a22 22 0 1 1-3 16"/><path d="M12 8v15h15"/></svg>
    <b>${name}</b><span>${text}</span>${WORN}${CHECK}</button>`;
const swatches = (kind: 'primary' | 'secondary', name: string) =>
  `<div class="g-swatches"><h3 id="g-${kind}">${name}</h3><div class="g-keys" role="group" aria-labelledby="g-${kind}">${
    [{ id: FACTORY, name: 'Its own colour', hex: 0 }, ...COLOURS].map((c) =>
      `<button type="button" class="g-swatch" data-${kind}="${c.id}" aria-label="${name}: ${c.name}" title="${c.name}" aria-pressed="false" tabindex="-1"
        style="--c:#${c.hex.toString(16).padStart(6, '0')}">${c.id === FACTORY ? '<i>Own</i>' : ''}</button>`).join('')}</div></div>`;
const options = (kind: Sub, label: string, note: string, list: readonly { id: string; name: string }[], more = '') =>
  `<div role="tabpanel" id="g-style-${kind}" aria-labelledby="g-sub-${kind}" hidden><div class="g-keys">${reset(kind, note)}
    <ul class="g-grid g-roster" aria-label="${label}">${list.map(({ id, name }) => tile(kind, id, name)).join('')}</ul></div>${more}</div>`;
const SUB_LABEL: Record<Sub, string> = { headgear: 'Headgear', wheels: 'Wheels', paint: 'Paint' };
const STYLE = `<div class="g-subs" role="tablist" aria-label="Style categories">${SUBS.map((s) =>
  `<button type="button" role="tab" id="g-sub-${s}" data-sub="${s}" aria-controls="g-style-${s}">${SUB_LABEL[s]}<span>${DEFAULTS[s].name}</span></button>`).join('')}</div>${
  options('headgear', 'Headgear', 'No headgear', HEADGEAR)}${options('wheels', 'Wheel styles', 'Factory wheels', WHEELS)}${
  options('paint', 'Paint finishes', 'Factory paint and colours', PAINTS, swatches('primary', 'Primary colour') + swatches('secondary', 'Secondary colour'))}`;
/** One animated category: a line on when it plays, the way back to stock, then the choices. */
const flair = (kind: FlairSlot, label: string, about: string, note: string, list: readonly { id: string; name: string }[]) =>
  `<p class="g-about">${about}</p><div class="g-keys">${reset(kind, note)}
    <ul class="g-grid g-flair" aria-label="${label}">${list.map(({ id, name }) => tile(kind, id, name)).join('')}</ul></div>`;

const PANELS: Record<Tab, { title: string; body: string }> = {
  driver: { title: 'Driver', body: `<ul class="g-grid g-roster g-keys" aria-label="Drivers">${DRIVERS.map(({ id, name }) => tile('driver', id, name)).join('')}</ul>` },
  kart: {
    title: 'Kart body',
    body: `<ul class="g-grid g-keys" aria-label="Kart bodies">${BODIES.map(({ id, name }) => tile('body', id, name)).join('')}</ul>`,
  },
  style: { title: 'Style', body: STYLE },
  trail: { title: 'Boost trail', body: flair('trail', 'Boost trails', 'Karts cannot boost yet, so trails only show here for now.', 'No trail', TRAILS) },
  ko: { title: 'KO effect', body: flair('elimination', 'KO effects', 'How you go out when someone knocks you out.', 'The usual explosion', ELIMINATIONS) },
  victory: { title: 'Victory', body: flair('victory', 'Victory animations', 'Plays for everyone when you win an online match.', 'No celebration', VICTORIES) },
};

export const MARKUP = `
  <div class="g-stage" id="g-stage" tabindex="0" role="slider" aria-label="Kart preview, turn" aria-describedby="g-help"
    aria-valuemin="0" aria-valuemax="359" aria-valuenow="0"></div>
  <div class="g-frame" aria-hidden="true"></div>
  <p class="g-hidden" id="g-help">Drag sideways, or use the left and right arrow keys, to turn the kart.</p>
  <header class="g-top">
    <button class="g-back g-card" type="button" aria-label="Back">${LEFT}</button>
    <h1 class="g-title g-card" id="g-title">Garage <span aria-label="Depot 07">07</span></h1>
  </header>
  <div class="g-tabs g-card" role="tablist" aria-label="Garage categories">${TABS.map((t) =>
    `<button type="button" role="tab" id="g-tab-${t}" data-tab="${t}" aria-controls="g-panel-${t}">${LABEL[t]}</button>`).join('')}</div>
  <div class="g-name" aria-live="polite" aria-atomic="true"><b>Apex</b><span>Rookie</span></div>
  <div class="g-turn" role="group" aria-label="Turn the kart">
    <button type="button" data-turn="-1" aria-label="Rotate left">${LEFT}</button><button type="button" data-turn="1" aria-label="Rotate right">${RIGHT}</button>
    <span>Rotate</span>
  </div>
  <div class="g-show" role="group" aria-label="Preview" hidden>
    <button type="button" class="g-replay">${AGAIN}<span>Replay</span></button>
    <button type="button" class="g-sound" aria-label="Preview sound" aria-pressed="true">${SPEAKER}</button>
  </div>
  <section class="g-panel g-card">
    <div class="g-scroll">${TABS.map((t) =>
      `<div role="tabpanel" id="g-panel-${t}" aria-labelledby="g-tab-${t}"><h2>${PANELS[t].title}</h2>${PANELS[t].body}</div>`).join('')}</div>
    <footer>
      <div class="g-acts">
        <button class="g-save g-equip" type="button" aria-describedby="g-save-note">Equip</button>
        <button class="g-save g-try" type="button" aria-describedby="g-save-note">Try in practice</button>
        <p id="g-save-note" role="status"></p>
        <button class="g-default" type="button">Reset to default</button>
      </div>
      <div class="g-acts g-confirm" role="alertdialog" aria-labelledby="g-ask" hidden>
        <p id="g-ask">Go back to Rookie in a plain Apex?</p>
        <button class="g-save g-no" type="button">Cancel</button>
        <button class="g-save g-yes" type="button">Reset</button>
      </div>
    </footer>
  </section>`;
