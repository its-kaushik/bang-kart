import { BODIES } from '../bodies';
import { COLOURS, DEFAULTS, FACTORY, HEADGEAR, PAINTS, WHEELS } from '../cosmetics';
import { DRIVERS } from '../drivers';

export const TABS = ['driver', 'kart', 'style', 'trail', 'ko', 'victory'] as const;
export type Tab = (typeof TABS)[number];
export const SUBS = ['headgear', 'wheels', 'paint'] as const;
export type Sub = (typeof SUBS)[number];
const LABEL: Record<Tab, string> = { driver: 'Driver', kart: 'Kart', style: 'Style', trail: 'Trail', ko: 'KO', victory: 'Victory' };

const svg = (body: string) => `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#14172e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const arrow = (d: string) => svg(`<path stroke-width="8" d="${d}"/>`);
const LEFT = arrow('M54 32H11M29 13 10 32l19 19');
const RIGHT = arrow('M10 32h43M35 13l19 19-19 19');
const CHECK = '<span class="g-check"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 33l11 11 20-23" fill="none" stroke="#14172e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

const ART = {
  trail: svg('<path d="M6 20h26M6 32h18M6 44h26" stroke="#6a37d8" stroke-width="7"/><circle cx="46" cy="32" r="13" fill="#343a48"/><circle cx="46" cy="32" r="5" fill="#f6b820"/>'),
  ko: svg('<path d="M32 4l7 14 15-6-5 15 12 7-13 7 4 15-15-4-6 9-7-10-15 4 5-15L3 32l13-6-5-15 15 6z" fill="#f6b820"/><path d="M25 26l12 12M37 26 25 38" stroke-width="6"/>'),
  victory: svg('<path d="M18 10h28v14c0 10-6 17-14 17s-14-7-14-17z" fill="#f6b820"/><path d="M18 15H8c0 9 4 14 11 14M46 15h10c0 9-4 14-11 14M32 41v9M21 55h22"/>'),
};

const tile = (kind: 'driver' | 'body' | Sub, id: string, name: string) =>
  `<li><button class="g-tile" type="button" data-${kind}="${id}" aria-pressed="false" tabindex="-1">
    <span class="g-art"></span>${CHECK}<b>${name}</b></button></li>`;
/** Puts one category back to the original look. */
const reset = (kind: Sub, text: string) =>
  `<button class="g-tile g-reset" type="button" data-${kind}="${DEFAULTS[kind].id}" aria-pressed="false" tabindex="-1">
    <svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#14172e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 22a22 22 0 1 1-3 16"/><path d="M12 8v15h15"/></svg>
    <b>${DEFAULTS[kind].name}</b><span>${text}</span>${CHECK}</button>`;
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
const empty = (art: string, title: string, text: string) => `<div class="g-empty">${art}<h3>${title}</h3><p>${text}</p></div>`;

const PANELS: Record<Tab, { title: string; body: string }> = {
  driver: { title: 'Driver', body: `<ul class="g-grid g-roster g-keys" aria-label="Drivers">${DRIVERS.map(({ id, name }) => tile('driver', id, name)).join('')}</ul>` },
  kart: {
    title: 'Kart body',
    body: `<ul class="g-grid g-keys" aria-label="Kart bodies">${BODIES.map(({ id, name }) => tile('body', id, name)).join('')}</ul>`,
  },
  style: { title: 'Style', body: STYLE },
  trail: { title: 'Trail', body: empty(ART.trail, 'No trails yet', 'Marks your kart leaves behind will go here.') },
  ko: { title: 'KO effect', body: empty(ART.ko, 'No KO effects yet', 'How a rival goes out when you knock them out will go here.') },
  victory: { title: 'Victory', body: empty(ART.victory, 'No victory moves yet', 'How you celebrate a win will go here.') },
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
  <section class="g-panel g-card">
    <div class="g-scroll">${TABS.map((t) =>
      `<div role="tabpanel" id="g-panel-${t}" aria-labelledby="g-tab-${t}"><h2>${PANELS[t].title}</h2>${PANELS[t].body}</div>`).join('')}</div>
    <footer><p id="g-save-note">Default look equipped</p><button class="g-save" type="button" disabled aria-describedby="g-save-note">Save look</button>
      <button class="g-save g-try" type="button" aria-describedby="g-save-note" hidden>Try in practice</button></footer>
  </section>`;
