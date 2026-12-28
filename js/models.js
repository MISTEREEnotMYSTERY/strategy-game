import * as THREE from 'three';
import { add, box, cyl, cone } from './world.js';

const roof = (g, r, h, color, y, x = 0, z = 0) => add(g, cone(r, h, 4), color, x, y, z).rotation.y = Math.PI / 4;

// Brick texture drawn in code, one per wall level. Cheaper than many separate stones.
const bricks = [];
function brickMaterial(level) {
  return bricks[level] ||= (() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const c = canvas.getContext('2d');
    const [r, gr, b] = [[176,148,112], [170,162,148], [160,166,178], [134,150,180], [128,112,160], [96,150,164], [176,82,66]][level - 1];
    c.fillStyle = '#4d453c';
    c.fillRect(0, 0, 128, 128);
    const rows = level < 3 ? 3 : 4, h = 128 / rows;
    for (let y = 0; y < rows; y++) for (let x = -1; x < 3; x++) {
      const tint = ((x * 37 + y * 53 + level * 11) % 5) * 9 - 18; // uneven stone colours
      const left = x * 64 + (y % 2) * 32 + 3, top = y * h + 3;
      c.fillStyle = `rgb(${r + tint},${gr + tint},${b + tint})`;
      c.fillRect(left, top, 58, h - 6);
      c.fillStyle = '#ffffff38';
      c.fillRect(left, top, 58, 5);
      c.fillStyle = '#00000030';
      c.fillRect(left + 10 + (tint + 18), top + h / 2, 8, 4); // chips
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshLambertMaterial({ map });
  })();
}

const MODELS = {
  wall(g, level) {
    const h = [0.6, 0.9, 1.2, 1.5, 1.85, 2.2, 2.6][level - 1];
    const stone = (w, tall, d, x, y, z) => add(g, box(w, tall, d), 0xffffff, x, y, z).material = brickMaterial(level);
    stone(2, h, 2, 0, h / 2 + 0.15, 0);
    // Top slab: the battlements sit on this.
    if (level > 1) add(g, box(2, 0.18, 2), [0xcbb58f, 0xc4bfb4][level - 2] ?? 0xd9d3c4, 0, h + 0.22, 0);
    if (level > 1) for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) {
      stone(0.6, 0.45, 0.6, x, h + 0.52, z);
      if (level > 5) add(g, cone(0.36, 0.5, 4), level > 6 ? 0xffc933 : 0x3f6fc4, x, h + 1, z).rotation.y = Math.PI / 4;
    }
    if (level > 4) add(g, box(2.04, 0.16, 2.04), level > 6 ? 0xffc933 : 0x55606e, 0, h * 0.55, 0); // metal band
    if (level > 6) add(g, cyl(0.12, 0.2, 0.6, 6), 0xffc933, 0, h + 0.6, 0); // crystal stand
    if (level > 6) add(g, new THREE.OctahedronGeometry(0.45, 0), 0x5ff0ff, 0, h + 1.1, 0);
  },
  townhall(g, level) {
    const wall = 0xf2e3c2, purple = 0x8b4fc0, gold = 0xffc933;
    add(g, box(5, 3, 4.4), wall, 0, 1.7, 0);
    roof(g, 3.9, 2.2, purple, 4.3);
    add(g, box(1.2, 1.8, 0.3), 0x70431f, 0, 1.1, 2.2);
    [-1.7, 1.7].forEach(x => add(g, box(0.8, 1, 0.2), 0x5ac8fa, x, 2, 2.2));
    if (level > 1) { // clock tower
      add(g, box(2, 3, 2), wall, 0, 5, 0);
      roof(g, 1.9, 2, gold, 7.5);
      add(g, cyl(0.55, 0.55, 0.15, 12), 0xffffff, 0, 5.7, 1.05).rotation.x = Math.PI / 2;
      add(g, box(0.1, 0.45, 0.1), 0x2d2118, 0, 5.85, 1.15);
    }
    if (level > 2) for (const x of [-3.1, 3.1]) { // side wings
      add(g, box(1.4, 2.2, 3.4), wall, x, 1.3, 0);
      roof(g, 1.4, 1.3, purple, 3.05, x);
      add(g, box(0.6, 0.8, 0.2), 0x5ac8fa, x, 1.4, 1.75);
    }
    if (level > 3) for (const x of [-3.3, 3.3]) for (const z of [-3.1, 3.1]) { // turrets
      add(g, cyl(0.55, 0.65, 4, 8), 0xd9d3c4, x, 2.1, z);
      add(g, cone(0.75, 1.5, 8), level > 5 ? gold : 0x3f6fc4, x, 4.85, z);
    }
    if (level > 4) { // entrance columns, steps and flags
      [-1.1, 1.1].forEach(x => add(g, cyl(0.2, 0.2, 2.4, 8), 0xffffff, x, 1.4, 3.1));
      add(g, box(3, 0.3, 1.3), 0xd8483f, 0, 2.75, 2.8);
      add(g, box(2.8, 0.25, 0.8), 0xd9d3c4, 0, 0.35, 3.5);
      [-3.3, 3.3].forEach(x => add(g, box(0.9, 0.55, 0.08), 0xd8483f, x + 0.45, 6.1, 3.1));
      [-3.3, 3.3].forEach(x => add(g, cyl(0.06, 0.06, 1.2, 5), 0x5c3a1a, x, 5.9, 3.1));
    }
    if (level > 5) { // royal crown
      add(g, cyl(0.12, 0.12, 2, 6), gold, 0, 9.2, 0);
      add(g, new THREE.OctahedronGeometry(0.9, 0), 0x5ff0ff, 0, 10.8, 0);
      [0, Math.PI / 2].forEach(a => add(g, box(2.6, 0.1, 0.1), gold, 0, 8.7, 0).rotation.y = a); // holds the ring
      add(g, new THREE.TorusGeometry(1.3, 0.16, 6, 16), gold, 0, 8.7, 0).rotation.x = Math.PI / 2;
      add(g, box(7.6, 0.2, 0.3), gold, 0, 0.35, 3.85);
    }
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
  sanctum(g, level) {
    add(g, cyl(2.4, 2.7, 0.8, 8), 0x5b4a8a, 0, 0.6, 0);
    add(g, cyl(1.3, 1.8, 3.6, 6), 0x8b7fc0, 0, 2.6, 0);
    add(g, cone(1.9, 2.4, 6), 0x3f2d6e, 0, 5.6, 0);
    for (let i = 0; i < level + 1; i++) { // one more standing stone for each level
      const a = i / (level + 1) * Math.PI * 2;
      add(g, box(0.4, 1.6, 0.4), 0xd9d3ff, Math.cos(a) * 2.2, 1.6, Math.sin(a) * 2.2);
    }
    const orb = add(g, new THREE.OctahedronGeometry(0.6 + level * 0.15, 0), [0x5ff0ff, 0xff7ad9, 0xffd21f][level - 1], 0, 7.8, 0, false);
    const ring = add(g, new THREE.TorusGeometry(1.4, 0.1, 6, 20), 0xc9b8ff, 0, 7.8, 0, false);
    // Spins and bobs while it is on screen.
    orb.onBeforeRender = () => { const t = performance.now() / 700; orb.rotation.y = t; orb.position.y = 7.8 + Math.sin(t) * 0.3; ring.rotation.set(1.3, t * 0.7, 0); };
  },
  tower(g) {
    add(g, cyl(1.2, 1.7, 5, 8), 0xbfb8a8, 0, 2.7, 0);
    add(g, cyl(1.7, 1.4, 1, 8), 0x8f8a80, 0, 5.6, 0);
    add(g, cone(1.8, 2.2, 8), 0x3f6fc4, 0, 7.6, 0);
    add(g, box(0.5, 0.9, 0.2), 0x2d2118, 0, 3.5, 1.4);
  }
};

// Extra detail for each upgrade. Everything stays inside the footprint.
const UPGRADES = {
  goldmine: [g => { add(g, box(1, 0.6, 0.8), 0x70431f, -1.8, 0.8, 2.2); add(g, box(0.8, 0.3, 0.6), 0xffd21f, -1.8, 1.25, 2.2); },
             g => { roof(g, 1.9, 1, 0xffc933, 3.2, 0, 2); add(g, cone(0.5, 1.3, 5), 0xffd21f, 0, 4.8, -0.4); }],
  lumber:   [g => { add(g, box(0.5, 1.6, 0.5), 0x8f939c, -2, 3.6, -0.7); add(g, box(1.6, 0.5, 0.8), 0xe0a85c, 1.5, 0.5, 1.4); },
             g => { add(g, box(2.4, 0.2, 2), 0x2f8f57, 1.5, 3, 0); [0.5, 2.5].forEach(x => add(g, box(0.2, 2.8, 0.2), 0x70431f, x, 1.5, -0.9)); }],
  farm:     [g => { for (let x = -3.6; x <= 3.6; x += 1.2) add(g, box(0.2, 0.9, 0.2), 0xf7f0e0, x, 0.7, 2.75); add(g, box(7.4, 0.15, 0.1), 0xf7f0e0, 0, 0.9, 2.75); },
             g => { add(g, cyl(0.5, 0.8, 3.6, 8), 0xf2e3c2, -2.6, 2, 1.4); roof(g, 0.9, 0.9, 0xd8483f, 4.2, -2.6, 1.4);
                    [0.8, -0.8].forEach(a => add(g, box(0.3, 3, 0.1), 0xffffff, -2.6, 3.4, 2.2).rotation.z = a); }],
  quarry:   [g => { [[1.2, 1.9], [2.2, 1.9], [1.7, 0.9]].forEach(([x, z]) => add(g, box(0.8, 0.8, 0.8), 0xe2e6ec, x, 0.7, z)); },
             g => { add(g, box(1.6, 2.6, 1.4), 0xd9d3c4, -1.7, 3, -1.4); roof(g, 1.4, 1.3, 0x3f6fc4, 4.9, -1.7, -1.4); }]
};
function refine(g, type, w, d, level) {
  if (level < 2 || type === 'wall') return;
  if (type === 'townhall') { // its own model grows; only the paving changes here
    add(g, box(w - 0.1, 0.2, d - 0.1), level > 4 ? 0xf2d27a : 0x9a9da6, 0, 0.08, 0, false);
    return;
  }
  const gold = level > 2;
  add(g, box(w - 0.1, 0.2, d - 0.1), gold ? 0xf2d27a : 0x9a9da6, 0, 0.08, 0, false);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const px = x * (w / 2 - 0.35), pz = z * (d / 2 - 0.35);
    add(g, box(0.4, gold ? 1.5 : 1, 0.4), gold ? 0xe8e1cf : 0x8b5a2b, px, gold ? 0.9 : 0.65, pz);
    add(g, new THREE.IcosahedronGeometry(0.28, 0), gold ? 0xffc933 : 0x58a832, px, gold ? 1.85 : 1.35, pz);
  }
  if (level > 5) add(g, new THREE.OctahedronGeometry(1, 0), 0xffc933, 0, 6.5, 0);
  UPGRADES[type]?.slice(0, level - 1).forEach(build => build(g));
  if (level > 3) for (const x of [-1, 1]) { // banners
    const px = x * (w / 2 - 0.35), pz = d / 2 - 0.35;
    add(g, box(0.12, 3.6, 0.12), 0x70431f, px, 2, pz);
    add(g, box(0.7, 1.2, 0.08), level > 4 ? 0x8b4fc0 : 0x3f6fc4, px - x * 0.4, 3.1, pz);
  }
  if (level > 4) { // golden crest and crystals
    add(g, box(w - 0.6, 0.12, 0.3), 0xffc933, 0, 0.3, d / 2 - 0.2);
    for (const x of [-1, 1]) add(g, new THREE.OctahedronGeometry(0.5, 0), 0x5ff0ff, x * (w / 2 - 0.35), 2.8, -(d / 2 - 0.35));
  }
}

// Wooden scaffolding marks work in progress.
function scaffold(g, w, d) {
  const x = w / 2 - 0.15, z = d / 2 - 0.15;
  for (const a of [-x, x]) for (const b of [-z, z]) add(g, box(0.18, 3.4, 0.18), 0xc8893f, a, 1.7, b);
  for (const y of [1.8, 3.3]) {
    for (const b of [-z, z]) add(g, box(w - 0.2, 0.14, 0.14), 0xffc933, 0, y, b);
    for (const a of [-x, x]) add(g, box(0.14, 0.14, d - 0.2), 0xffc933, a, y, 0);
  }
}

export function makeModel(type, w, d, level = 1, status = 'complete') {
  const g = new THREE.Group();
  add(g, box(w - 0.3, 0.25, d - 0.3), 0xc9b48a, 0, 0.12, 0, false);
  MODELS[type](g, level);
  refine(g, type, w, d, level);
  if (status === 'constructing') { // half-built on bare earth
    g.children[0].material = g.children[0].material.clone();
    g.children[0].material.color.set(0x9a6b3f);
    g.children.slice(1).forEach(part => { part.position.y *= 0.4; part.scale.y = 0.4; });
  }
  if (status !== 'complete') scaffold(g, w, d);
  return g;
}
