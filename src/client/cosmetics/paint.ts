import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial, type Material } from 'three';
import type { Graphics } from '../cel';
import { inksOf, takeCoat, type Tint } from './coat';
import { FINISHES, PANELS, SHEET, type PaintId, type PanelName } from './finishes';
import { PAINT, type Box, type KartParts, type PaintRegion } from './hosts';

/** KartView's colours for the player's Apex. */
const LIVERY = [0xd9402b, 0xff3024] as const;

/** Place on the sheet. A corner that hangs over its panel's edge stops there, not in the next panel. */
const uv = (name: PanelName, x: number, y: number) => {
  const p = PANELS[name];
  const u = Math.min(1, Math.max(0, (x - p.left) / p.cw)), v = Math.min(1, Math.max(0, (y - p.top) / p.ch));
  return [(p.x + u * p.w) / SHEET, 1 - (p.y + v * p.h) / SHEET];
};

const colour = new Color();
const key = (r: number, g: number, b: number) => `${Math.round(r * 4095)},${Math.round(g * 4095)},${Math.round(b * 4095)}`;
const tone = (hex: number) => {
  colour.set(hex);
  return key(colour.r, colour.g, colour.b);
};

const within = (box: Box, x: number, y: number, z: number) =>
  Math.abs(x) >= box[0] && Math.abs(x) <= box[1] && y >= box[2] && y <= box[3] && z >= box[4] && z <= box[5];

/**
 * A copy of a body mesh that shares its vertices, with the bodywork triangles moved into a second
 * group and given places on the livery sheet. Null when the mesh has no bodywork.
 */
function split(source: BufferGeometry, region: PaintRegion, colours: readonly number[]) {
  const position = source.getAttribute('position'), tint = source.getAttribute('color');
  if (!tint) return null;
  const wanted = new Set(colours.map(tone));
  const keep = region.keep && { ...region.keep, key: tone(region.keep.colour) };
  const rest: number[] = [], painted: number[] = [];
  const at = new Float32Array(position.count * 2);
  const zone = new Float32Array(position.count);
  const second = new Set(region.second.colours?.map(tone));
  const box = region.second.box;
  const count = source.index?.count ?? position.count;
  if (source.index) throw new Error('Paint expects the unindexed meshes that Batch builds');
  for (let i = 0; i < count; i += 3) {
    const paint = key(tint.getX(i), tint.getY(i), tint.getZ(i));
    const x = [0, 1, 2].map(k => position.getX(i + k)), y = [0, 1, 2].map(k => position.getY(i + k)), z = [0, 1, 2].map(k => position.getZ(i + k));
    const cx = (x[0] + x[1] + x[2]) / 3, cy = (y[0] + y[1] + y[2]) / 3, cz = (z[0] + z[1] + z[2]) / 3;
    const inside = keep?.key === paint && within(keep.box, cx, cy, cz);
    if (!wanted.has(paint) || inside) {
      rest.push(i, i + 1, i + 2);
      continue;
    }
    painted.push(i, i + 1, i + 2);
    if (second.has(paint) || (box && within(box, cx, cy, cz))) zone.fill(1, i, i + 3);
    const ux = x[1] - x[0], uy = y[1] - y[0], uz = z[1] - z[0], vx = x[2] - x[0], vy = y[2] - y[0], vz = z[2] - z[0];
    const nx = Math.abs(uy * vz - uz * vy), ny = uz * vx - ux * vz, nz = Math.abs(ux * vy - uy * vx);
    const length = Math.hypot(nx, ny, nz) || 1;
    const hood = region.hood;
    for (let k = 0; k < 3; k++) {
      let spot: number[];
      if (ny / length > .5) {
        spot = hood && Math.abs(cx) < hood[0] && cz > hood[1] && cz < hood[2]
          ? uv('hood', x[k] / hood[0] * 50, (z[k] - hood[1]) / (hood[2] - hood[1]) * 100) : uv('top', x[k] * 100, z[k] * 100);
      } else spot = nz > nx ? uv('end', x[k] * 100, -y[k] * 100) : uv('side', z[k] * 100, -y[k] * 100);
      at.set(spot, (i + k) * 2);
    }
  }
  if (!painted.length) return null;
  const g = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) g.setAttribute(name, source.getAttribute(name));
  g.setAttribute('uv', new Float32BufferAttribute(at, 2));
  g.setAttribute('zone', new Float32BufferAttribute(zone, 1));
  g.setIndex([...rest, ...painted]);
  g.addGroup(0, rest.length, 0);
  g.addGroup(rest.length, painted.length, 1);
  return g;
}

const splits = new WeakMap<BufferGeometry, Map<string, BufferGeometry | null>>();

/** The colours a body leaves the factory in: primary, then secondary. */
export function factoryColours(bodyId: string, livery: readonly number[] = LIVERY) {
  const region = PAINT[Object.hasOwn(PAINT, bodyId) ? bodyId : 'apex'];
  const primary = region.livery ? livery[0] : region.colours[0];
  return { primary, secondary: region.second.colours?.[0] ?? primary };
}

export interface Tints { primary?: number | null; secondary?: number | null }
export interface PaintMotion { /** Forward speed in m/s. */ speed?: number; /** Reduced motion. */ still?: boolean }

const SURGE = .7;

/**
 * Paints the bodywork of a prepared kart body, meaning one that already has its toon materials and
 * ink. `tints` replace the finish's own colours, or the factory ones when `id` is not a finish.
 * Null when there is nothing to change, or the body has no paint region.
 */
export function applyPaint(id: string, bodyId: string, body: Pick<KartParts, 'shell' | 'base'>, graphics: Graphics,
  livery: readonly number[] = LIVERY, tints: Tints = {}) {
  const finish = Object.hasOwn(FINISHES, id) ? id as PaintId : null;
  const primary = tints.primary ?? null, secondary = tints.secondary ?? null;
  if ((!finish && primary === null && secondary === null) || !Object.hasOwn(PAINT, bodyId)) return null;
  const region = PAINT[bodyId];
  const colours = region.livery ? [...region.colours, ...livery] : region.colours;
  const variant = `${bodyId}:${colours.join()}`;
  const own = finish ? inksOf(finish) : factoryColours(bodyId, livery);
  // The livery's brighter half sets the scale, or the fairings would come out paler than the nose.
  const main = !finish && region.livery ? livery[livery.length - 1] : own.primary;
  const first: Tint = { hex: primary, ref: main }, second: Tint = { hex: secondary, ref: own.secondary };
  const coats = new Map<boolean, ReturnType<typeof takeCoat>>();
  const coat = (lacquer: boolean) => {
    let made = coats.get(lacquer);
    if (!made) coats.set(lacquer, made = takeCoat(finish, lacquer, graphics, first, second));
    return made.material;
  };
  const factory: { mesh: Mesh; geometry: BufferGeometry; material: Material }[] = [];
  // Direct children only: wheels, pads and other cosmetics hang deeper or in their own groups.
  for (const mesh of [...body.shell.children, ...(region.base ? body.base.children : [])]) {
    if (!(mesh instanceof Mesh) || mesh.material instanceof ShaderMaterial || Array.isArray(mesh.material)) continue;
    let made = splits.get(mesh.geometry);
    if (!made) splits.set(mesh.geometry, made = new Map());
    if (!made.has(variant)) made.set(variant, split(mesh.geometry, region, colours));
    const geometry = made.get(variant);
    if (!geometry) continue;
    factory.push({ mesh, geometry: mesh.geometry, material: mesh.material });
    mesh.geometry = geometry;
    // A finish has its own gloss. Recoloured factory paint keeps the gloss it had.
    mesh.material = [mesh.material, coat(finish ? !!FINISHES[finish].gloss : 'LACQUER' in (mesh.material.defines ?? {}))];
  }
  let released = false;
  let surge = 0;
  return {
    id: finish,
    /** Body meshes that currently carry the finish. */
    meshes: factory.map(f => f.mesh),
    /** For loose panels after a knockout. */
    material: [...coats.values()][0].material,
    /** Moves the finish on. It runs faster with the kart's speed. */
    update(dt: number, { speed = 0, still = false }: PaintMotion = {}) {
      surge = still ? 0 : Math.max(0, surge - dt / SURGE);
      for (const { uniforms } of coats.values()) {
        // Wraps far apart, so the shader never loses precision.
        if (!still) uniforms.coatTime.value = (uniforms.coatTime.value + dt * (1 + Math.min(22, Math.abs(speed)) * .09)) % 3600;
        uniforms.coatSurge.value = surge * surge;
      }
    },
    /** Flares up for a moment after a knock. */
    jolt() { surge = 1; },
    /** Puts the factory geometry and material back. Safe to call twice. */
    release() {
      if (released) return;
      released = true;
      for (const { mesh, geometry, material } of factory) {
        mesh.geometry = geometry;
        mesh.material = material;
      }
      for (const c of coats.values()) c.giveBack();
    },
  };
}

/** Lays flat artwork over a loose panel, so debris can wear the same finish. */
export function wrapPanel(g: BufferGeometry, width: number, depth: number) {
  const p = g.attributes.position, at: number[] = [];
  for (let i = 0; i < p.count; i++) at.push(...uv('hood', p.getX(i) / width * 100, (p.getZ(i) / depth + .5) * 100));
  g.setAttribute('uv', new Float32BufferAttribute(at, 2));
  g.setAttribute('zone', new Float32BufferAttribute(new Float32Array(p.count), 1));
  return g;
}
