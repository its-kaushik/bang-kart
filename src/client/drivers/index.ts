import { BackSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Graphics } from '../cel';
import { gesture } from './gestures';
import { goldfish, raccoon } from './mascots';
import { astronaut, cyberNinja, skullRider } from './helmets';
import { capybara, frog, shark } from './animals';
import { alien, banana, monitorHead } from './oddballs';
import type { Model } from './sculpt';

const entries = [
  ['rookie', 'Rookie', null],
  ['cyber-ninja', 'Cyber Ninja', cyberNinja],
  ['astronaut', 'Astronaut', astronaut],
  ['skull-rider', 'Skull Rider', skullRider],
  ['raccoon', 'Raccoon', raccoon],
  ['frog', 'Frog', frog],
  ['shark', 'Shark', shark],
  ['capybara', 'Capybara', capybara],
  ['monitor-head', 'Monitor Head', monitorHead],
  ['goldfish', 'Goldfish', goldfish],
  ['banana', 'Banana', banana],
  ['alien', 'Alien', alien],
] as const;

export type DriverId = typeof entries[number][0];
export const DRIVERS: readonly { id: DriverId; name: string }[] =
  entries.map(([id, name]) => ({ id, name }));

const paint = new MeshStandardMaterial({ vertexColors: true });
const water = new MeshBasicMaterial({ vertexColors: true, side: BackSide, toneMapped: false });

function bake(model: Model) {
  let loose = null;
  if (model.loose) {
    const { at, solid, marks } = model.loose;
    const [x, y, z] = at;
    const ink = solid.empty ? null : solid.build().translate(-x, -y, -z);
    const marking = marks.empty ? null : marks.build().translate(-x, -y, -z);
    loose = { at, ink, all: ink && marking ? mergeGeometries([ink, marking]) : (ink ?? marking)! };
  }
  return {
    loose,
    suit: model.suit.build(), head: model.head.build(), detail: model.detail.build(), water: model.water,
  };
}

// Like KartView, keep one lazy set of geometries per design for the lifetime
// of the module. Graphics keys its shared ink hulls by these same geometries.
const shapes = new Map<DriverId, ReturnType<typeof bake>>();

/** Null means keep the complete embedded Rookie, including for unknown IDs. */
export function createDriver(id: string, graphics: Graphics) {
  const entry = entries.find(([key]) => key === id);
  const [key, , build] = entry ?? entries[0];
  if (!build) return null;
  let shape = shapes.get(key);
  if (!shape) {
    shape = bake(build());
    shapes.set(key, shape);
  }

  const root = new Group();
  root.name = key;
  const head = new Group();
  head.position.set(0,1.13,-.24);
  root.add(head);
  const face = new Group();
  face.position.set(0,.17,.05);
  head.add(face);
  const skin: Mesh[] = [];
  function attach(parent: Group, geometry: BufferGeometry, outline: boolean,
    material: MeshStandardMaterial | MeshBasicMaterial = paint) {
    const mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(.01);
    mesh.castShadow = mesh.receiveShadow = material === paint;
    parent.add(mesh);
    skin.push(mesh);
    if (outline) graphics.outline(mesh, geometry);
  }
  attach(root, shape.suit, true);
  attach(face, shape.head, true);
  attach(face, shape.detail, false);
  if (shape.water) attach(face, shape.water, true, water);
  const part = new Group();
  const at = shape.loose?.at ?? [0, 0, 0];
  const rest = () => {
    face.rotation.set(0,0,0);
    part.position.set(at[0], at[1], at[2]).multiplyScalar(.01);
    part.rotation.set(0,0,0);
    part.scale.setScalar(1);
    part.visible = true;
  };
  rest();
  if (shape.loose) {
    face.add(part);
    attach(part, shape.loose.all, false);
    if (shape.loose.ink) graphics.outline(skin[skin.length-1], shape.loose.ink);
  }
  graphics.shade(root);
  return {
    root, head, skin,
    /** Poses the driver `t` seconds into its idle loop. Null is the still pose. */
    idle(t: number | null) {
      rest();
      if (t !== null) gesture(key, t, face, part);
    },
    release: () => root.removeFromParent(),
  };
}
