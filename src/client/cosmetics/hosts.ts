import type { Group, Mesh, Object3D } from 'three';

/** The parts of a kart body that cosmetics touch. `Body` in ../bodies/parts already fits this shape. */
export interface KartParts {
  /** Leans with the chassis. */
  shell: Group;
  /** Stays level with the road, and holds the wheel pivots. */
  base: Group;
  wheels: readonly { pivot: Object3D; spin: Mesh }[];
}

interface Extra {
  kind: 'pad' | 'trim' | 'spare';
  on: 'shell' | 'base';
  /** Metres and radians in chassis space. */
  at: [number, number, number];
  turn?: [number, number, number];
  /** Radius and height of a pad, radius to cover and width of a spare, or length and height of a trim. */
  radius: number;
  width: number;
}

const both = [-1, 1] as const;

/** Decorated running gear beyond the turning wheels, by body ID. */
export const EXTRAS: Record<string, readonly Extra[]> = {
  // Around the pad's dark upper half, leaving the glowing jet ring below it clear.
  phantom: both.flatMap(s => both.map((z): Extra => ({ kind: 'pad', on: 'base', at: [s * .592, .293, z * .68], radius: .327, width: .092 }))),
  // Same place and tilt as the spare that is part of the shell, just large enough to cover it.
  ruckus: [{ kind: 'spare', on: 'shell', at: [0, .926, -.962], turn: [-.29, Math.PI / 2, 0], radius: .33, width: .46 }],
  // The plain guard plate outside each belt.
  bunker: both.map((s): Extra => ({ kind: 'trim', on: 'base', at: [s * .904, .369, 0], turn: [0, s > 0 ? 0 : Math.PI, 0], radius: .8, width: .2 })),
};

/** Chassis metres: [min |x|, max |x|, min y, max y, min z, max z]. */
export type Box = readonly [number, number, number, number, number, number];

export interface PaintRegion {
  /** Factory colours that count as bodywork. */
  colours: readonly number[];
  /** The bodywork that takes the secondary colour when the factory paint is recoloured. The rest takes the primary. */
  second: { colours?: readonly number[]; box?: Box };
  /** KartView's own paint and accent colours count too. */
  livery?: boolean;
  /** Also paint the level frame under the shell. */
  base?: boolean;
  /** Parts that share a bodywork colour but are not bodywork, such as lamp surrounds. */
  keep?: { colour: number; box: Box };
  /** Upward faces here show the finish's centrepiece: half width, then the windscreen and nose ends. */
  hood?: readonly [half: number, back: number, front: number];
}

export const PAINT: Record<string, PaintRegion> = {
  // Cream is the painted stripes. The reflective line on the rear bumper keeps its cream.
  apex: { livery: true, colours: [0xfff1d6], second: { colours: [0xfff1d6] }, hood: [.34, .26, 1.14], keep: { colour: 0xfff1d6, box: [0, .3, .36, .45, -1.25, -1.13] } },
  viper: { colours: [0xe21832, 0x98132b], second: { colours: [0x98132b] }, hood: [.5, .24, 1.16] },
  // The rings round the headlamps are the same yellow as the body. All one factory colour, so the fenders are its second part.
  ruckus: { colours: [0xffb506], second: { box: [.3, .8, .65, 1, -1.1, 1.1] }, hood: [.44, .27, 1.05], keep: { colour: 0xffb506, box: [0, .45, .5, .74, 1.075, 1.2] } },
  phantom: { colours: [0x8133c8, 0xb155ff, 0x462273], second: { colours: [0xb155ff] }, hood: [.36, .14, 1.11] },
  // The caster hubs are the same orange as the motor cover.
  checkout: { base: true, colours: [0xcad7e3, 0x00c8b3, 0xff6916], second: { colours: [0x00c8b3, 0xff6916] }, keep: { colour: 0xff6916, box: [.5, .62, .14, .275, -.9, .9] } },
  bunker: { colours: [0x83803b, 0x48482b], second: { colours: [0x48482b] }, hood: [.36, .28, 1.1] },
};
