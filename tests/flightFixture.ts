/** TEST FIXTURE. Canned states of a kart in flight, with the fields of the Build 05 rules. Nothing here is simulated, and the game never imports it. */
import type { FlightFields } from '../src/client/air/flight';
import { createKart, type KartState } from '../src/shared/kart';

export type Flying = KartState & FlightFields;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A kart in the air. Angles are wrapped, as the rules do. */
export const flying = (o: Partial<Flying> = {}): Flying => {
  const k = { ...createKart(0, 0, 0, 5), air: 1, airActions: 0, airThrust: 1, autoLevel: 1, pitch: 0, roll: 0, ...o };
  return { ...k, pitch: wrap(k.pitch), roll: wrap(k.roll) };
};
