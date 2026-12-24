import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, ShaderMaterial, type Material, type MeshToonMaterial } from 'three';
import type { Graphics } from '../cel';
import { FINISHES, PANELS, SHEET, sheetTexture, type PaintId, type PanelName } from './finishes';
import { PAINT, type KartParts, type PaintRegion } from './hosts';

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
  const count = source.index?.count ?? position.count;
  if (source.index) throw new Error('Paint expects the unindexed meshes that Batch builds');
  for (let i = 0; i < count; i += 3) {
    const paint = key(tint.getX(i), tint.getY(i), tint.getZ(i));
    const x = [0, 1, 2].map(k => position.getX(i + k)), y = [0, 1, 2].map(k => position.getY(i + k)), z = [0, 1, 2].map(k => position.getZ(i + k));
    const cx = (x[0] + x[1] + x[2]) / 3, cy = (y[0] + y[1] + y[2]) / 3, cz = (z[0] + z[1] + z[2]) / 3;
    const inside = keep?.key === paint && Math.abs(cx) >= keep.box[0] && Math.abs(cx) <= keep.box[1]
      && cy >= keep.box[2] && cy <= keep.box[3] && cz >= keep.box[4] && cz <= keep.box[5];
    if (!wanted.has(paint) || inside) {
      rest.push(i, i + 1, i + 2);
      continue;
    }
    painted.push(i, i + 1, i + 2);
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
  g.setIndex([...rest, ...painted]);
  g.addGroup(0, rest.length, 0);
  g.addGroup(rest.length, painted.length, 1);
  return g;
}

const splits = new WeakMap<BufferGeometry, Map<string, BufferGeometry | null>>();
const materials = new Map<PaintId, MeshStandardMaterial>();
const glows = new Map<PaintId, ReturnType<typeof sheetTexture>>();

function material(id: PaintId, graphics: Graphics) {
  const { draw, glow, gloss } = FINISHES[id];
  let source = materials.get(id);
  if (!source) {
    const map = sheetTexture(draw);
    source = gloss ? new MeshPhysicalMaterial({ map }) : new MeshStandardMaterial({ map });
    materials.set(id, source);
  }
  const probe = new Mesh<BufferGeometry, Material>(new BufferGeometry(), source);
  graphics.shade(probe);
  const toon = probe.material as MeshToonMaterial;
  if (glow && !toon.emissiveMap) {
    // Bright lines stay bright in shade. This toon copy belongs to this finish alone.
    if (!glows.has(id)) glows.set(id, sheetTexture(glow, SHEET / 2));
    toon.emissiveMap = glows.get(id)!;
    toon.emissive.setScalar(.5);
  }
  return toon;
}

/**
 * Paints the bodywork of a prepared kart body, meaning one that already has its toon materials and
 * ink. Null for Original and unknown IDs, or a body with no paint region, which stay untouched.
 */
export function applyPaint(id: string, bodyId: string, body: Pick<KartParts, 'shell' | 'base'>, graphics: Graphics, livery: readonly number[] = LIVERY) {
  if (!Object.hasOwn(FINISHES, id) || !Object.hasOwn(PAINT, bodyId)) return null;
  const region = PAINT[bodyId];
  const colours = region.livery ? [...region.colours, ...livery] : region.colours;
  const variant = `${bodyId}:${colours.join()}`;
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
    mesh.material = [mesh.material, material(id as PaintId, graphics)];
  }
  let released = false;
  return {
    id: id as PaintId,
    /** Body meshes that currently carry the finish. */
    meshes: factory.map(f => f.mesh),
    /** Puts the factory geometry and material back. Safe to call twice. */
    release() {
      if (released) return;
      released = true;
      for (const { mesh, geometry, material } of factory) {
        mesh.geometry = geometry;
        mesh.material = material;
      }
    },
  };
}
