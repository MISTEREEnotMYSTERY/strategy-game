import * as THREE from 'three';
import { add, box, cyl, cone } from './world.js';

const roof = (g, r, h, color, y, x = 0, z = 0) => add(g, cone(r, h, 4), color, x, y, z).rotation.y = Math.PI / 4;

const MODELS = {
  townhall(g) {
    add(g, box(7, 3.4, 6), 0xf2e3c2, 0, 1.9, 0);
    roof(g, 5.2, 2.8, 0x8b4fc0, 5);
    add(g, box(2.2, 3, 2.2), 0xf2e3c2, 0, 5.5, 0);
    roof(g, 2, 2, 0xffc933, 8);
    add(g, box(1.4, 2, 0.3), 0x70431f, 0, 1.2, 3);
    [-2.4, 2.4].forEach(x => add(g, box(1, 1.2, 0.2), 0x5ac8fa, x, 2.2, 3));
  },
  goldmine(g) {
    add(g, cone(2.8, 4, 6), 0x8d8a94, 0, 2.2, -0.4);
    add(g, box(2, 1.8, 1), 0x2d2118, 0, 1.1, 1.6);
    [-1.2, 1.2].forEach(x => add(g, box(0.35, 2.2, 0.35), 0xa96d35, x, 1.3, 2.2));
    add(g, box(2.9, 0.35, 0.4), 0xa96d35, 0, 2.5, 2.2);
    [[1.8, 2.2], [2.3, 1.6], [-2.1, 2]].forEach(([x, z]) => add(g, new THREE.IcosahedronGeometry(0.5, 0), 0xffd21f, x, 0.6, z));
  },
  lumber(g) {
    add(g, box(3, 2.4, 3), 0xb9773f, -1.2, 1.4, 0);
    roof(g, 2.5, 1.8, 0x2f8f57, 3.5, -1.2);
    [[1.1, 0.6], [1.9, 0.6], [1.5, 1.25]].forEach(([x, y]) => add(g, cyl(0.4, 0.4, 2.8, 7), 0x8b5a2b, x, y, 0).rotation.x = Math.PI / 2);
    add(g, cyl(0.7, 0.7, 0.15, 12), 0xcfd6df, -1.2, 1.2, 1.65).rotation.x = Math.PI / 2;
  },
  farm(g) {
    add(g, box(7.6, 0.3, 5.6), 0x8a5a32, 0, 0.35, 0);
    for (let z = -2; z <= 2; z += 1) for (let x = -0.6; x <= 3.2; x += 0.75) add(g, cone(0.25, 0.9, 5), 0xf4cf3d, x, 0.9, z);
    add(g, box(2.2, 2, 2.6), 0xd8483f, -2.4, 1.5, -1);
    roof(g, 2, 1.4, 0xf7f0e0, 3.2, -2.4, -1);
  },
  quarry(g) {
    add(g, box(2.6, 2, 2), 0x8f939c, -1.1, 1.2, -1.3);
    add(g, box(1.8, 1.2, 1.8), 0xaab0ba, 1.3, 0.8, -1);
    [[-1.6, 1.3], [-0.5, 1.8], [-1, 0.9]].forEach(([x, z]) => add(g, box(0.9, 0.7, 0.9), 0xc3c8d0, x, 0.6, z));
    add(g, box(0.3, 4, 0.3), 0x8b5a2b, 1.6, 2.2, 1.4);
    add(g, box(2.6, 0.25, 0.25), 0x8b5a2b, 0.6, 4.1, 1.4);
    add(g, box(0.7, 0.6, 0.7), 0xc3c8d0, -0.5, 2.8, 1.4);
  },
  tower(g) {
    add(g, cyl(1.2, 1.7, 5, 8), 0xbfb8a8, 0, 2.7, 0);
    add(g, cyl(1.7, 1.4, 1, 8), 0x8f8a80, 0, 5.6, 0);
    add(g, cone(1.8, 2.2, 8), 0x3f6fc4, 0, 7.6, 0);
    add(g, box(0.5, 0.9, 0.2), 0x2d2118, 0, 3.5, 1.4);
  }
};

export function makeModel(type, w, d) {
  const g = new THREE.Group();
  add(g, box(w - 0.3, 0.25, d - 0.3), 0xc9b48a, 0, 0.12, 0, false);
  MODELS[type](g);
  return g;
}
