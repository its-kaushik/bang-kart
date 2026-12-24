import { Group, CapsuleGeometry, CylinderGeometry, ExtrudeGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Shape, TorusGeometry } from 'three';
import { Batch } from '../geometry';
import { sign } from '../textures';
import { Body, CREAM, DARK, QUARTER, STEEL, YELLOW, glossPaint, mattPaint, mesh, rounded, shared } from './parts';

function wheel(radius: number, width: number) {
  const b = new Batch();
  b.add(new CylinderGeometry(radius * 0.97, radius * 0.97, width * 0.78, 20).rotateZ(QUARTER), DARK);
  b.add(new CylinderGeometry(radius * 0.86, radius * 0.86, width, 20).rotateZ(QUARTER), 0x323944);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    b.box(0x1b2028, width * 0.86, 0.05, radius * 0.24, 0, Math.cos(a) * radius * 0.97, Math.sin(a) * radius * 0.97, 0, a);
  }
  b.add(new CylinderGeometry(radius * 0.56, radius * 0.56, width * 1.04, 16).rotateZ(QUARTER), YELLOW);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.box(DARK, width * 1.08, radius * 0.2, radius * 0.2, 0, Math.cos(a) * radius * 0.34, Math.sin(a) * radius * 0.34, 0, a);
  }
  return b.build();
}

export const frontWheel = () => shared('frontWheel', () => wheel(0.3, 0.27));
export const rearWheel = () => shared('rearWheel', () => wheel(0.38, 0.36));

export function apex(paint: number, accent: number) {
  const shell = shared(`apex:${paint}:${accent}`, () => apexShell(paint, accent));
  const out = new Body(shell.clone());
  for (const s of [1, -1]) {
    out.wheel(frontWheel(), s * .6, .3, .7, .3, true).scale.x = 1.26;
    out.wheel(rearWheel(), s * .66, .41, -.64, .38, false).scale.set(1.31, 1.09, 1.09);
  }

  return out;
}

function apexShell(paint: number, accent: number) {
  const shell = new Group();
  const matt = mattPaint();
  const gloss = glossPaint();

  const profile = new Shape();
  profile.moveTo(1.02, 0.2);
  profile.lineTo(1.06, 0.34);
  profile.quadraticCurveTo(0.7, 0.62, 0.28, 0.64);
  profile.lineTo(0.2, 0.44);
  profile.lineTo(-0.5, 0.44);
  profile.lineTo(-0.5, 0.2);
  const nose = new ExtrudeGeometry(profile, { depth: 0.52, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 });
  nose.translate(0, 0, -0.26).rotateY(-QUARTER);

  const body = new Batch();
  body.add(nose, paint);
  for (const s of [1, -1]) {
    body.add(rounded(0.3, 0.27, 0.74, 0.1), paint, s * 0.5, 0.4, 0.02);
    body.add(rounded(0.31, 0.06, 0.5, 0.03), CREAM, s * 0.5, 0.52, 0.02);
    body.add(rounded(0.34, 0.09, 0.62, 0.04), paint, s * 0.6, 0.82, -0.66, 0, -0.06);
  }
  body.add(rounded(0.17, 0.02, 0.72, 0.01), CREAM, 0, 0.625, 0.66, 0, 0.37);
  body.add(rounded(0.62, 0.34, 0.42, 0.09), paint, 0, 0.52, -0.82);

  const trim = new Batch();
  trim.add(rounded(1.16, 0.1, 1.7, 0.05), DARK, 0, 0.22, -0.06);
  trim.add(new CapsuleGeometry(0.085, 0.98, 4, 10).rotateZ(QUARTER), YELLOW, 0, 0.3, 1.09);
  trim.add(new CapsuleGeometry(0.075, 0.98, 4, 10).rotateZ(QUARTER), DARK, 0, 0.36, -1.1);
  for (const s of [1, -1]) {
    trim.add(new CylinderGeometry(0.09, 0.09, 0.06, 14).rotateX(QUARTER - 0.3), 0xfff3c4, s * 0.2, 0.47, 0.99);
    trim.add(new CylinderGeometry(0.03, 0.03, 0.3, 8).rotateX(QUARTER), STEEL, s * 0.3, 0.3, 0.98);
    // Exhaust stacks, kicked outward.
    trim.add(new CylinderGeometry(0.075, 0.06, 0.52, 12), STEEL, s * 0.23, 0.84, -0.98, 0, -0.45, -s * 0.22);
    trim.add(new CylinderGeometry(0.055, 0.055, 0.02, 12), 0x14181e, s * 0.286, 1.07, -1.093, 0, -0.45, -s * 0.22);
    trim.add(new CylinderGeometry(0.035, 0.035, 0.95, 8), DARK, s * 0.31, 0.98, -0.6, 0, 0, s * 0.07);
    trim.box(0xd9402b, 0.16, 0.07, 0.04, s * 0.22, 0.52, -1.035);
  }
  trim.add(new CapsuleGeometry(0.035, 0.52, 3, 8).rotateZ(QUARTER), DARK, 0, 1.46, -0.6);
  trim.add(new CylinderGeometry(0.08, 0.09, 0.05, 12), DARK, 0, 1.51, -0.6);
  trim.add(rounded(0.46, 0.56, 0.12, 0.05), DARK, 0, 0.78, -0.5, 0, -0.18);

  const beacon = new Mesh(
    shared('beacon', () => new CapsuleGeometry(0.06, 0.05, 4, 12)),
    shared('beaconGlow', () => new MeshStandardMaterial({ color: 0xff9d1c, emissive: 0xff7a00, emissiveIntensity: 1.6 })),
  );
  beacon.position.set(0, 1.58, -0.6);
  const plate = new Mesh(shared('plate', () => new PlaneGeometry(0.42, 0.16)), shared('plateSign', () => new MeshStandardMaterial({
    map: sign(2.6, { fg: '#1d2733', bg: '#f6b820', border: '#1d2733', lines: [{ text: 'डिपो ०७', size: 0.8 }] }, 128),
  })));
  plate.position.set(0, 0.66, -1.036);
  plate.rotation.y = Math.PI;
  shell.add(mesh(`body${paint}`, body, gloss), mesh('trim', trim, matt), beacon, plate);
  // Wider rear fairings, cream pinstripes, inset tail lamps and stack rims.
  const fairing = new Batch();
  for (const side of [-1, 1]) {
    const x = side * .64;
    fairing.add(rounded(.51,.16,.9,.078), accent, x,.876,-.64,0,-.07);
    fairing.add(rounded(.095,.025,.79,.012), CREAM, x,.953,-.64,0,-.07);
    fairing.add(rounded(.34,.108,.08,.04), DARK, x,.84,-1.065);
    fairing.add(rounded(.26,.063,.06,.03), 0xff4827, x,.842,-1.09);
    fairing.add(new TorusGeometry(.072,.016,6,16), YELLOW, side*.286,1.07,-1.093,0,QUARTER-.45,-side*.22);
  }
  fairing.add(rounded(1.14,.14,.19,.065), paint,0,.405,-1.105);
  fairing.add(rounded(.56,.045,.04,.02), CREAM,0,.408,-1.187);
  shell.add(mesh(`fairing${paint},${accent}`, fairing, gloss));
  return shell;
}
