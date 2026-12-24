/**
 * Animated cosmetics: boost trails and elimination effects. Visual and audible only.
 * Nothing here reads or changes the simulation, and nothing in the game imports it yet.
 */
export { ELIMINATIONS, EXITS, FLAIR_DEFAULTS, KEEPS, SHOW, TRAILS, isElimination, isTrail, type EliminationId, type TrailId } from './catalog';
export { FlairKit, type KitOptions, type Scene2D, type Show, type SoundCue } from './kit';
export type { Trail, TrailPose } from './trails';
export { FLAIR_GAIN, LOOP, RATE, render, soundBuffer } from './sounds';
