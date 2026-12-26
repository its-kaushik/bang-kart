const KEY = 'kart-arena.auto-level';

/** Whether the kart levels itself in the air. On unless this browser was told otherwise. */
export function savedAutoLevel(): boolean {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}

/** The tick box for it, for the settings that both menus share. `apply` is told the saved choice at once, and then every change. */
export function buildLevelSetting(box: HTMLElement, apply: (on: boolean) => void) {
  const label = document.createElement('label'), tick = document.createElement('input');
  label.className = 'check';
  tick.type = 'checkbox';
  tick.checked = savedAutoLevel();
  tick.onchange = () => {
    try { localStorage.setItem(KEY, tick.checked ? '1' : '0'); } catch { /* storage blocked: it lasts for this visit */ }
    apply(tick.checked);
  };
  label.append(tick, 'Level the kart by itself in the air');
  box.append(label);
  apply(tick.checked);
}
