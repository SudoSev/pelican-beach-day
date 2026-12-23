import * as THREE from 'three';
import { palette } from '../util/palette.js';
import { toon } from '../util/materials.js';
import { PartBuilder } from '../util/merge.js';

// Seated pelican in bike-local space (+Z forward). Static parts are merged into
// one mesh; legs are separate so IK can pose them every frame.
export const PELICAN = {
  hips: [[-0.16, 1.06, -0.3], [0.16, 1.06, -0.3]],
  thigh: 0.44,
  shin: 0.46,
};

// The bird is stretched upward from the saddle; the legs stay on the pedals.
const TALL = 1.15;
const SADDLE = PELICAN.hips[0][1];
const grow = (geo) => geo.translate(0, -SADDLE, 0).scale(1, TALL, 1).translate(0, SADDLE, 0);

const WHITE = 0xfbfcfd, SHADE = 0xdde4ee, DARK = 0x46546e, INK = 0x283044;
const BILL = 0xf2a93c, BILL_EDGE = 0xe0862f, TIP = 0xd9603a, POUCH = 0xf9cb62, CREASE = 0xe5a548;
const SCARF = 0xd94a4a, SCARF_DARK = 0xb03a40;
const HEAD = [0, 1.83, 0.08];

const vmat = () => toon(0xffffff, { vertexColors: true });
const v = (p) => new THREE.Vector3(...p);

// A flat side-view silhouette with rounded edges. Points are [z, y]; a 6-number entry is a curve.
function slab(path, width, bevel = width * 0.45) {
  const shape = new THREE.Shape();
  shape.moveTo(...path[0]);
  for (const p of path.slice(1)) {
    if (p.length === 2) shape.lineTo(...p);
    else if (p.length === 4) shape.quadraticCurveTo(...p);
    else shape.bezierCurveTo(...p);
  }
  const depth = Math.max(width - bevel * 2, 0.002);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: bevel, bevelSize: bevel * 0.5, bevelOffset: -bevel * 0.5, bevelSegments: 3, curveSegments: 14 })
    .translate(0, 0, -depth / 2)
    .rotateY(-Math.PI / 2);
}

function legMesh(radius) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius, 1, 8).translate(0, 0.5, 0), toon(palette.legOrange));
  m.castShadow = true;
  return m;
}

export function createPelican() {
  const group = new THREE.Group();
  const b = new PartBuilder();
  const fine = new PartBuilder();
  const [, hy, hz] = HEAD;
  const at = (dy, dz, x = 0) => [x, hy + dy, hz + dz];
  const ball = (color, pos, scale, rot) => b.add(new THREE.SphereGeometry(1, 20, 14), color, { pos, scale, rot });
  const line = (pts, r, color, into = b) => into.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v)), 18, r, 6), color);
  const taper = (from, to, r0, r1, color) => {
    const a = v(from), dir = v(to).sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const m = new THREE.Matrix4().compose(a.addScaledVector(dir, 0.5), q, new THREE.Vector3(1, 1, 1));
    b.addMatrix(new THREE.CylinderGeometry(r1, r0, dir.length(), 18, 1, true), color, m);
  };

  // Sleek body tipped forward, full chest, soft belly, thick neck.
  ball(WHITE, [0, 1.29, -0.22], [0.27, 0.24, 0.45], [-0.32, 0, 0]);
  ball(WHITE, [0, 1.39, 0], [0.23, 0.23, 0.22]);
  ball(SHADE, [0, 1.15, -0.2], [0.2, 0.15, 0.27], [0.25, 0, 0]);
  taper([0, 1.39, 0.01], at(-0.01, -0.01), 0.19, 0.145, WHITE);
  ball(WHITE, HEAD, [0.165, 0.175, 0.19]);

  // Forked tail.
  b.add(slab([[-0.5, 1.33], [-0.9, 1.34], [-0.73, 1.26], [-0.93, 1.16], [-0.72, 1.17], [-0.82, 1.07], [-0.48, 1.12]], 0.14), WHITE);

  // Swept-back head tuft.
  b.add(slab([[-0.04, 1.99], [-0.14, 2.08, -0.28, 2.02], [-0.16, 1.96], [-0.27, 1.89], [-0.15, 1.87], [-0.06, 1.86]], 0.06), WHITE);

  // Upper bill with a red hooked tip.
  b.add(slab([[hz + 0.09, hy + 0.07], [hz + 0.2, hy + 0.1, hz + 0.69, hy - 0.1], [hz + 0.62, hy - 0.16], [hz + 0.1, hy - 0.055]], 0.12), BILL);
  b.add(slab([[hz + 0.6, hy - 0.075], [hz + 0.69, hy - 0.1, hz + 0.71, hy - 0.16], [hz + 0.71, hy - 0.22, hz + 0.66, hy - 0.2], [hz + 0.655, hy - 0.16], [hz + 0.6, hy - 0.155]], 0.135), TIP);

  // Deep throat pouch with creases, and the rim of the lower jaw.
  b.add(slab([[hz + 0.06, hy - 0.06], [hz + 0.62, hy - 0.165], [hz + 0.54, hy - 0.29, hz + 0.4, hy - 0.38, hz + 0.29, hy - 0.38], [hz + 0.15, hy - 0.38, hz + 0.04, hy - 0.24, hz + 0.02, hy - 0.12]], 0.19, 0.08), POUCH);
  line([at(-0.07, 0.07), at(-0.115, 0.34), at(-0.165, 0.61)], 0.016, BILL_EDGE);
  for (const s of [-1, 1]) {
    for (const [dz, len] of [[0.14, 0.15], [0.25, 0.16], [0.36, 0.11]]) {
      line([at(-0.16, dz, s * 0.096), at(-0.16 - len * 0.6, dz + 0.035, s * 0.097), at(-0.16 - len, dz + 0.1, s * 0.096)], 0.007, CREASE);
    }
  }

  // Face: yellow eye patch, bright eye, relaxed arched brow, blush, small smile.
  for (const s of [-1, 1]) {
    ball(0xfbd46d, at(0.015, 0.11, s * 0.118), [0.028, 0.068, 0.07]);
    ball(palette.white, at(0.035, 0.085, s * 0.142), [0.025, 0.047, 0.044]);
    ball(INK, at(0.032, 0.1, s * 0.162), [0.012, 0.028, 0.025]);
    ball(palette.white, at(0.044, 0.108, s * 0.173), [0.006, 0.009, 0.009]);
    line([at(0.106, 0.045, s * 0.138), at(0.128, 0.085, s * 0.134), at(0.114, 0.125, s * 0.116)], 0.0045, INK, fine);
    ball(0xf7b7b0, at(-0.052, 0.015, s * 0.153), [0.018, 0.026, 0.038]);
    line([at(-0.03, 0.08, s * 0.154), at(-0.065, 0.11, s * 0.138), at(-0.064, 0.16, s * 0.1)], 0.005, INK, fine);
  }

  // Wings sweep forward to the grips, with a dark scalloped trailing edge.
  for (const s of [-1, 1]) {
    const dark = slab([[-0.42, 1.27], [0.02, 1.27], [0.06, 1.17, -0.06, 1.17], [-0.08, 1.1, -0.18, 1.14], [-0.22, 1.08, -0.3, 1.13], [-0.4, 1.11, -0.42, 1.19]], 0.07);
    b.add(dark, DARK, { pos: [s * 0.275, 0, 0] });
    const wing = slab([[-0.45, 1.27], [-0.46, 1.44, -0.27, 1.49, -0.13, 1.43], [-0.01, 1.39, 0.07, 1.27, 0.33, 1.2], [0.42, 1.18, 0.4, 1.12, 0.33, 1.12], [0.2, 1.11, 0.12, 1.17], [0.03, 1.15, -0.05, 1.2], [-0.13, 1.16, -0.21, 1.21], [-0.34, 1.19, -0.45, 1.27]], 0.09);
    b.add(wing, WHITE, { pos: [s * 0.3, 0, 0] });
    for (const [z, y] of [[-0.28, 1.34], [-0.16, 1.32], [-0.04, 1.29]]) {
      line([[s * 0.35, y, z], [s * 0.35, y - 0.05, z + 0.09], [s * 0.35, y - 0.09, z + 0.12]], 0.006, 0xaab8cc);
    }
  }

  // Red scarf.
  b.add(new THREE.TorusGeometry(0.15, 0.05, 10, 24), SCARF, { pos: [0, 1.615, 0.045], rot: [Math.PI / 2 + 0.12, 0, 0] });

  const body = new THREE.Mesh(grow(b.build()), vmat());
  body.castShadow = true;
  group.add(body);

  const strokes = new THREE.Mesh(grow(fine.build()), vmat());
  strokes.userData.noInk = true;
  body.add(strokes); // bobs with the body

  // Scarf tails stream behind. The rider animates this mesh.
  const tb = new PartBuilder();
  tb.add(slab([[0, 0.04], [-0.14, 0.1, -0.28, 0.2], [-0.29, 0.1], [-0.02, -0.03]], 0.035), SCARF_DARK, { pos: [-0.04, 0, 0] });
  tb.add(slab([[0, 0.01], [-0.15, 0.08, -0.35, 0.07], [-0.31, 0.01], [-0.36, -0.07], [-0.18, -0.08, -0.01, -0.05]], 0.04), SCARF, { pos: [0.04, 0, 0] });
  const tails = new THREE.Mesh(tb.build().scale(1, TALL, 1), vmat());
  tails.position.set(0, SADDLE + (1.63 - SADDLE) * TALL, -0.1);
  group.add(tails);

  const legs = [0, 1].map(() => {
    const thigh = legMesh(0.055);
    const shin = legMesh(0.04);
    shin.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), toon(palette.legOrange)));
    const foot = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3).rotateX(Math.PI / 2).translate(0, 0, 0.07).scale(1, 0.3, 1), toon(palette.legOrange));
    group.add(thigh, shin, foot);
    return { thigh, shin, foot };
  });

  return { group, body, legs, tails };
}

const _up = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
export function placeBone(mesh, a, b) {
  _d.subVectors(b, a);
  const len = _d.length();
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(_up, _d.divideScalar(len || 1));
  mesh.scale.set(1, len, 1);
}
