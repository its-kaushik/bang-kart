import { viper } from './viper';
import { ruckus } from './ruckus';
import { bunker } from './bunker';
import { apex } from './apex';
import { checkout } from './checkout';
import { phantom } from './phantom';

export const BODIES = [
  { id: 'apex', name: 'Apex', create: apex },
  { id: 'viper', name: 'Viper', create: viper },
  { id: 'ruckus', name: 'Ruckus', create: ruckus },
  { id: 'phantom', name: 'Phantom', create: phantom },
  { id: 'checkout', name: 'Checkout', create: checkout },
  { id: 'bunker', name: 'Bunker', create: bunker },
] as const;

export type BodyId = typeof BODIES[number]['id'];

export function findBody(id?: string) {
  return BODIES.find(body => body.id === id) ?? BODIES[0];
}
