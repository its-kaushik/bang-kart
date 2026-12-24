/** One colour per seat in a room. It paints a stock Apex, and marks that player's name everywhere. */
export const SEATS = [
  { paint: 0xd9402b, accent: 0xff3024 }, { paint: 0x2b62c9, accent: 0x2b62c9 }, { paint: 0x2f9e63, accent: 0x2f9e63 }, { paint: 0xf07f22, accent: 0xf07f22 },
  { paint: 0x6a37d8, accent: 0x6a37d8 }, { paint: 0x1fa3a3, accent: 0x1fa3a3 }, { paint: 0xe0487f, accent: 0xe0487f }, { paint: 0xf6b820, accent: 0xf6b820 },
] as const;
export const seatOf = (slot: number) => SEATS[slot % SEATS.length];
export const seatColour = (slot: number) => `#${seatOf(slot).paint.toString(16).padStart(6, '0')}`;
