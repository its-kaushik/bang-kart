/** A labelled slider that shows its value and hands focus back, so arrow keys return to driving. */
export function slider(label: string, max: number, value: number, change: (v: number) => void) {
  const row = document.createElement('label');
  const input = document.createElement('input');
  const out = document.createElement('output');
  const name = document.createElement('span');
  name.textContent = label;
  Object.assign(input, { type: 'range', min: '0', max: String(max * 100), step: '5' });
  input.setAttribute('aria-label', label);
  const show = (v: number) => { input.value = String(Math.round(v * 100)); out.textContent = `${Math.round(v * 100)}%`; };
  show(value);
  input.oninput = () => { show(Number(input.value) / 100); change(Number(input.value) / 100); };
  row.append(name, input, out);
  return { row, input, show };
}

export function button(label: string, act: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.onclick = act;
  return b;
}
