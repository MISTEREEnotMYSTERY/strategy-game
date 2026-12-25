import * as THREE from 'three';
import { add } from './world.js';

const ball = r => new THREE.IcosahedronGeometry(r, 1);
const cone = (r, h) => new THREE.ConeGeometry(r, h, 6);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Every creature faces +z. parts: body bobs, legs swing, wings flap.
export function makeCreature(type) {
  const g = new THREE.Group(), body = new THREE.Group(), legs = [], wings = [];
  g.add(body);
  const part = (geo, color, x, y, z, parent = body) => add(parent, geo, color, x, y, z, false);
  const eyes = (y, z, gap) => [-gap, gap].forEach(x => { part(ball(0.14), 0xffffff, x, y, z); part(ball(0.07), 0x222222, x, y, z + 0.11); });
  const feet = (color, x, z) => [-x, x].forEach(a => [-z, z].forEach(b => legs.push(part(box(0.25, 0.5, 0.25), color, a, 0.25, b, g))));
  if (type === 'boulderback') {
    part(ball(0.95), 0x8f939c, 0, 0.95, -0.15).scale.y = 0.75;
    [[0, 1.7, -0.2], [-0.45, 1.45, -0.5], [0.45, 1.45, 0.1]].forEach(p => part(cone(0.22, 0.45), 0x5f9e4a, ...p));
    part(ball(0.45), 0x8fbf6a, 0, 0.85, 0.85); eyes(1, 1.2, 0.18); feet(0x6f9f54, 0.55, 0.5);
  } else if (type === 'zipfox') {
    part(ball(0.55), 0xf28c28, 0, 0.8, -0.1).scale.z = 1.4;
    part(ball(0.42), 0xf28c28, 0, 1.3, 0.6); eyes(1.4, 0.93, 0.17); part(ball(0.12), 0xffffff, 0, 1.18, 1.02);
    [-0.25, 0.25].forEach(x => part(cone(0.16, 0.45), 0x8a3f12, x, 1.78, 0.55));
    part(cone(0.3, 1.1), 0xffe14d, 0, 1.15, -1.1).rotation.x = -0.9; feet(0x8a3f12, 0.28, 0.45);
  } else if (type === 'honeyhauler') {
    [0xffd21f, 0x3b2a1a, 0xffd21f].forEach((c, i) => part(ball(i === 1 ? 0.56 : 0.5), c, 0, 1.2, 0.35 - i * 0.35));
    part(ball(0.38), 0x3b2a1a, 0, 1.35, 0.8); eyes(1.45, 1.1, 0.16);
    part(box(0.6, 0.45, 0.6), 0xa96d35, 0, 1.85, -0.3);
    [-0.65, 0.65].forEach(x => wings.push(part(box(0.7, 0.05, 0.45), 0xcdefff, x, 1.7, 0.1)));
  } else {
    part(ball(0.6), 0x5b4fc4, 0, 1, 0).scale.y = 1.25; part(ball(0.4), 0xd9d3ff, 0, 0.85, 0.3);
    eyes(1.4, 0.5, 0.22); part(cone(0.1, 0.25), 0xffb000, 0, 1.2, 0.65).rotation.x = Math.PI / 2;
    [-0.35, 0.35].forEach(x => part(cone(0.14, 0.4), 0x3f348f, x, 1.85, 0));
    [-0.68, 0.68].forEach(x => wings.push(part(box(0.2, 0.8, 0.55), 0x3f348f, x, 1, 0)));
    part(new THREE.OctahedronGeometry(0.18), 0x5ff0ff, 0.8, 1.9, 0.3); feet(0xffb000, 0.22, 0.01);
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.8, 16).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false }));
  shadow.position.y = 0.3;
  g.add(shadow);
  g.userData = { body, legs, wings };
  return g;
}
export function animate(g, t, walking) {
  const { body, legs, wings } = g.userData;
  body.position.y = Math.sin(t * (walking ? 10 : 2.5)) * (walking ? 0.12 : 0.06); // idle breathing
  legs.forEach((leg, i) => leg.rotation.x = walking ? Math.sin(t * 10 + (i % 3 ? Math.PI : 0)) * 0.6 : 0);
  wings.forEach((w, i) => w.rotation.z = Math.sin(t * (walking ? 18 : 6)) * (i ? -0.5 : 0.5));
}
