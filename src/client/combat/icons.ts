import type { WeaponId } from '../../shared/combat/config';

const svg = (body: string) => `<svg viewBox="0 0 48 48" fill="none" stroke="#14172e" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;

/** Original flat icons that repeat the shape and colour of each kart-mounted model. */
export const ICONS: Record<WeaponId, string> = {
  rocket: svg('<g transform="rotate(45 24 24)"><path d="M17 33 10 41V30l7-6ZM31 33l7 8V30l-7-6Z" fill="#f03a28"/><path d="M17 36V17C17 9 21 4 24 2c3 2 7 7 7 15v19Z" fill="#fff1d6"/><path d="M17.500 14C18.500 8 21.500 4 24 2c2.500 2 5.500 6 6.500 12Z" fill="#f03a28"/><circle cx="24" cy="22" r="3.500" fill="#45b8ff"/><path d="M20 36h8l-4 9Z" fill="#ffc928"/></g>'),
  machineGun: svg('<path d="M22 14h22v5H22zM22 21h22v5H22z" fill="#d5dce6"/><path d="M34 11h5v18h-5z" fill="#59657a"/><path d="M4 11h20v18H4z" fill="#59657a"/><path d="M8 29h11l3 13H12Z" fill="#ffc928"/><path d="M9 16h9" stroke="#fff1d6"/>'),
  grenade: svg('<path d="M27 11h9l6 12" stroke="#14172e" stroke-width="6"/><path d="M27 11h9l6 12" stroke="#ffc928" stroke-width="2.600"/><path d="M16 8h12v9H16z" fill="#d5dce6"/><ellipse cx="22" cy="30" rx="14" ry="14.500" fill="#3fae4d"/><path d="M8.500 27h27M8.500 34h27M22 16v28" stroke="#246b35"/><ellipse cx="22" cy="30" rx="14" ry="14.500"/>'),
  landmine: svg('<path d="M9 24 6 15l9 5M39 24l3-9-9 5M24 17V7" fill="#f03a28"/><path d="M13 25c0-6 5-9 11-9s11 3 11 9Z" fill="#ffc928"/><path d="M4 35c0-7 4-11 8-11h24c4 0 8 4 8 11 0 2-1 4-3 4H7c-2 0-3-2-3-4Z" fill="#59657a"/><circle cx="24" cy="8" r="3.600" fill="#ff3b22"/>'),
  flamethrower: svg('<path d="M4 30h15v12H4z" fill="#f03a28"/><path d="M19 33h9v6h-9z" fill="#d5dce6"/><path d="M29 41c-3-8 2-11 1-18 5 2 6 6 6 9 2-3 1-8-1-13 7 4 11 11 9 17-1 5-5 7-8 7s-6 0-7-2Z" fill="#ff8a24"/><path d="M33 41c-1-4 2-5 2-9 4 3 5 6 4 8-1 2-5 3-6 1Z" fill="#ffe14a" stroke="none"/><path d="M8 30v-5h7v5" fill="#fff1d6"/>'),
  shield: svg('<path d="M24 4c6 4 11 5 17 5 0 17-4 28-17 35C11 37 7 26 7 9c6 0 11-1 17-5Z" fill="#45d4ff"/><path d="M24 4c6 4 11 5 17 5 0 17-4 28-17 35Z" fill="#1f9fe6" stroke="none"/><path d="M24 4c6 4 11 5 17 5 0 17-4 28-17 35C11 37 7 26 7 9c6 0 11-1 17-5Z"/><path d="M14 15c0 7 1 11 4 15" stroke="#fff" stroke-width="3"/>'),
  bat: svg('<g transform="rotate(38 24 24)"><path d="M21.500 1h5v15h-5z" fill="#f03a28"/><path d="M21.500 6h5M21.500 11h5" stroke="#fff1d6"/><path d="M20 15h8l3 5v23c0 3-3 4-7 4s-7-1-7-4V20Z" fill="#f0c987"/><path d="M17 24h14v5H17z" fill="#2f9e63"/><path d="M17 38h14" stroke="#2b62c9" stroke-width="3.500"/></g><circle cx="9" cy="37" r="5.500" fill="#f03a28"/><path d="M6 33.500c2 2 2 5 0 7" stroke="#fff1d6" stroke-width="1.800"/>'),
  horn: svg('<path d="M4 19h9v11H4z" fill="#59657a"/><path d="M13 19 31 8v33L13 30Z" fill="#ffc928"/><path d="M29 6h5v37h-5z" fill="#f03a28"/><path d="M10 30h6l2 11h-6Z" fill="#59657a"/><path d="M38 18c3 4 3 9 0 13M42 12c6 7 6 18 0 25" stroke="#f03a28" stroke-width="3"/>'),
};
export const NO_ICON = svg('<text x="24" y="38" text-anchor="middle" font-family="Baloo 2, sans-serif" font-weight="800" font-size="40" fill="#1d273366" stroke="none">?</text>');
