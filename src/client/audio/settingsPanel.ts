import './audio.css';
import { button, slider } from './controls';
import type { AudioManager } from './manager';
import { BUSES, type Bus } from './settings';

const LABELS: Record<Bus, string> = { master: 'Master', voice: 'Meme voices', effects: 'Effects', engine: 'Engines' };

/** Sound section of the Escape menu. */
export function buildSoundSettings(audio: AudioManager, revEngine: () => void) {
  const { settings } = audio;
  const box = document.getElementById('menu-sound')!;
  for (const bus of BUSES) {
    const { row, input } = slider(LABELS[bus], 1, settings.now.volume[bus], (v) => settings.change((s) => {
      s.volume[bus] = v;
      s.muted[bus] = false;
    }));
    // Let go of the slider to hear the new level.
    input.onchange = () => (bus === 'engine' ? revEngine() : audio.effect('hit'));
    const mute = button('Mute', () => settings.change((s) => { s.muted[bus] = !s.muted[bus]; }));
    mute.setAttribute('aria-label', `Mute ${LABELS[bus].toLowerCase()}`);
    const show = () => {
      const { muted } = settings.now;
      mute.setAttribute('aria-pressed', String(muted[bus]));
      mute.textContent = muted[bus] ? 'Muted' : 'Mute';
    };
    settings.listen(show);
    show();
    const line = document.createElement('div');
    line.append(row, mute);
    box.append(line);
  }
  const skip = document.createElement('label');
  skip.className = 'check';
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  tick.checked = settings.now.skipExplicit;
  tick.onchange = () => settings.change((s) => { s.skipExplicit = tick.checked; });
  skip.append(tick, 'Streamer mode: skip explicit lines');
  box.append(skip);
}
