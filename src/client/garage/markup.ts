import { DRIVERS } from '../drivers';
import bunker from './bodies/bunker.svg';
import checkout from './bodies/checkout.svg';
import phantom from './bodies/phantom.svg';
import ruckus from './bodies/ruckus.svg';
import viper from './bodies/viper.svg';

export const TABS = ['driver', 'kart', 'style', 'trail', 'ko', 'victory'] as const;
export type Tab = (typeof TABS)[number];
const LABEL: Record<Tab, string> = { driver: 'Driver', kart: 'Kart', style: 'Style', trail: 'Trail', ko: 'KO', victory: 'Victory' };

const svg = (body: string) => `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="#14172e" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const arrow = (d: string) => svg(`<path stroke-width="8" d="${d}"/>`);
const LEFT = arrow('M54 32H11M29 13 10 32l19 19');
const RIGHT = arrow('M10 32h43M35 13l19 19-19 19');
const CHECK = '<span class="g-check"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M17 33l11 11 20-23" fill="none" stroke="#14172e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

const ART = {
  headgear: svg('<path d="M8 40a24 24 0 0 1 48 0v8H8z" fill="#2b62c9"/><path d="M28 17h8v31h-8z" fill="#fff6e3" stroke="none"/><path d="M8 40a24 24 0 0 1 48 0v8H8z"/><path d="M24 34h33v11H24z" fill="#23283a"/>'),
  wheels: svg('<circle cx="32" cy="32" r="25" fill="#343a48"/><circle cx="32" cy="32" r="14" fill="#f6b820"/><circle cx="32" cy="32" r="5" fill="#14172e"/>'),
  paint: svg('<path d="M12 24h34v28a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z" fill="#c3ccd8"/><path d="M10 14h38v11H10z" fill="#ef3a30"/><path d="M20 25v13a4 4 0 0 0 8 0V25" fill="#ef3a30"/><path d="M48 19h8v18"/>'),
  trail: svg('<path d="M6 20h26M6 32h18M6 44h26" stroke="#6a37d8" stroke-width="7"/><circle cx="46" cy="32" r="13" fill="#343a48"/><circle cx="46" cy="32" r="5" fill="#f6b820"/>'),
  ko: svg('<path d="M32 4l7 14 15-6-5 15 12 7-13 7 4 15-15-4-6 9-7-10-15 4 5-15L3 32l13-6-5-15 15 6z" fill="#f6b820"/><path d="M25 26l12 12M37 26 25 38" stroke-width="6"/>'),
  victory: svg('<path d="M18 10h28v14c0 10-6 17-14 17s-14-7-14-17z" fill="#f6b820"/><path d="M18 15H8c0 9 4 14 11 14M46 15h10c0 9-4 14-11 14M32 41v9M21 55h22"/>'),
};

const soon = '<span class="g-soon">Soon</span>';
const upcoming = (name: string, kind: string, src: string) =>
  `<li><button class="g-tile" type="button" aria-disabled="true" aria-pressed="false" aria-label="${name}, ${kind}. Coming soon">
    <img src="${src}" alt="" draggable="false">${soon}<b>${name}</b></button></li>`;
const chosen = (name: string, kind: string, art: string) =>
  `<li><button class="g-tile" type="button" aria-pressed="true" aria-label="${name}, ${kind}. Equipped">
    <span class="g-art" data-art="${art}"></span>${CHECK}<b>${name}</b></button></li>`;
const driver = ({ id, name }: (typeof DRIVERS)[number]) =>
  `<li><button class="g-tile" type="button" data-driver="${id}" aria-pressed="false" tabindex="-1">
    <span class="g-art" data-art="${id}"></span>${CHECK}<b>${name}</b></button></li>`;
const slot = (name: string, art: string) =>
  `<li><button class="g-row" type="button" aria-disabled="true">${art}<b>${name}</b><span class="g-soon">Soon</span></button></li>`;
const empty = (art: string, title: string, text: string) => `<div class="g-empty">${art}<h3>${title}</h3><p>${text}</p></div>`;

const PANELS: Record<Tab, { title: string; body: string }> = {
  driver: { title: 'Driver', body: `<ul class="g-grid g-roster" aria-label="Drivers">${DRIVERS.map(driver).join('')}</ul>` },
  kart: {
    title: 'Kart body',
    body: `<ul class="g-grid">${chosen('Apex', 'red kart', 'kart')}${upcoming('Viper', 'red sports kart', viper)}${upcoming('Ruckus', 'yellow off-roader', ruckus)}
      ${upcoming('Phantom', 'purple hover kart', phantom)}${upcoming('Checkout', 'teal shopping trolley', checkout)}${upcoming('Bunker', 'olive tracked kart', bunker)}</ul>`,
  },
  style: { title: 'Style', body: `<ul class="g-rows">${slot('Headgear', ART.headgear)}${slot('Wheels', ART.wheels)}${slot('Paint', ART.paint)}</ul>` },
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
  <div class="g-name"><b>Apex</b><span>Rookie</span></div>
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
