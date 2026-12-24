import type { AudioManager } from './manager';

/** Hover and click sounds for the pause menu and garage. Moves with a sound of their own are played by the game. */
const OWN = ['#menu-resume, #menu-reset, #menu-hint, .g-back, .g-try, .g-equip, .g-yes, .g-replay',
  ...['driver', 'body', 'headgear', 'wheels', 'paint', 'primary', 'secondary', 'trail', 'elimination', 'victory'].map((slot) => `button[data-${slot}]`)].join();

export function bindMenuSounds(audio: AudioManager) {
  const find = (e: Event) => (e.target as Element | null)?.closest?.<HTMLButtonElement>('#menu button, #garage button, #screens button, #screens .check, #menu .check') ?? null;
  let over: Element | null = null;
  addEventListener('pointerover', (e) => {
    const b = find(e);
    if (b && b !== over && !b.disabled && e.pointerType === 'mouse') audio.effect('ui_hover');
    over = b;
  });
  // On the way down, because a click may remove the button it landed on.
  addEventListener('click', (e) => {
    const b = find(e);
    // A label repeats its click on the box inside it.
    if (!b || (b.matches('.check') && !(e.target instanceof HTMLInputElement))) return;
    if (!b.matches(OWN)) audio.effect('ui_click');
  }, true);
}
