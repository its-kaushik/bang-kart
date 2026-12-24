type Child = Node | string | null | false | undefined;
type Props = Record<string, unknown> & { class?: string };

/** Builds an element. Text children are always text, so player names can never become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key.startsWith('on') || key === 'value' || key === 'disabled' || key === 'hidden') Object.assign(el, { [key]: value });
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  el.append(...children.filter((c): c is Node | string => c !== null && c !== undefined && c !== false));
  return el;
}

const svg = (body: string, size = 24) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true" fill="none" stroke="#14172e" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
  return t.content.firstElementChild as SVGElement;
};
export const crown = () => svg('<path d="M3 18 2 7l6 4 4-7 4 7 6-4-1 11Z" fill="#fccb1a"/>');
export const tick = () => svg('<path stroke-width="4" d="m4 13 5 5L20 6"/>');
export const back = () => svg('<path stroke-width="3.400" d="M21 12H4M11 5l-7 7 7 7"/>');

/** Works on plain http too, where the clipboard API is missing: that is every Wi-Fi address. */
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* fall through */ }
  const box = h('textarea', { value: text, readonly: true, style: 'position:fixed;opacity:0' });
  const focus = document.activeElement as HTMLElement | null;
  document.body.append(box);
  box.select();
  try { return document.execCommand('copy'); } catch { return false; } finally {
    box.remove();
    focus?.focus();
  }
}
