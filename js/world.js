import * as THREE from 'three';

// Seeded random numbers give the same map on every load.
let seed = 7;
const rand = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
const mats = {};
export const mat = c => mats[c] ||= new THREE.MeshLambertMaterial({ color: c, flatShading: true });
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (t, b, h, s = 10) => new THREE.CylinderGeometry(t, b, h, s);
export const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
const blob = r => new THREE.IcosahedronGeometry(r, 0);

export function add(parent, geo, color, x, y, z, cast = true) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

const riverX = z => 27 + Math.sin(z * 0.08) * 5;
const isClear = (x, z) =>
  Math.hypot(x, z) > 17 &&
  !(x > -34 && x < 18 && Math.abs(z) < 34) && // keep building land clear
  Math.abs(x - riverX(z)) > 6 &&
  Math.hypot(x + 24, z - 20) > 11 &&
  !(Math.abs(z) < 3 && x > 0 && x < 42);

function ribbon(scene, width, y, color) {
  const pts = [], idx = [];
  for (let i = 0; i <= 120; i++) {
    const z = -180 + i * 3, x = riverX(z);
    pts.push(x - width / 2, y, z, x + width / 2, y, z);
    if (i < 120) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  add(scene, g, color, 0, 0, 0, false);
}

// One InstancedMesh draws many copies cheaply.
function scatter(scene, geo, color, items, lift, squash = 1) {
  const mesh = new THREE.InstancedMesh(geo, mat(color), items.length);
  const d = new THREE.Object3D();
  items.forEach((p, i) => {
    d.position.set(p.x, lift * p.s, p.z);
    d.scale.set(p.s, p.s * squash, p.s);
    d.rotation.y = p.r;
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}

function places(n, range, test = isClear) {
  const out = [];
  while (out.length < n) {
    const x = rand(-range, range), z = rand(-range, range);
    if (test(x, z)) out.push({ x, z, s: rand(0.7, 1.3), r: rand(0, 6.28) });
  }
  return out;
}

function nature(scene) {
  // Sparse trees near the playable area, dense forest outside it.
  const trees = [...places(90, 42), ...places(550, 85, (x, z) => isClear(x, z) && Math.max(Math.abs(x), Math.abs(z)) > 42)];
  const pines = trees.filter((_, i) => i % 2), oaks = trees.filter((_, i) => !(i % 2));
  scatter(scene, cyl(0.3, 0.45, 2, 6), 0x8b5a2b, trees, 1);
  scatter(scene, cone(1.7, 3, 7), 0x247a4a, pines, 2.8);
  scatter(scene, cone(1.2, 2.4, 7), 0x35995a, pines, 4.3);
  scatter(scene, blob(1.7), 0x58a832, oaks, 3);
  scatter(scene, blob(0.9), 0x3f9138, places(130, 45), 0.5, 0.8);
  scatter(scene, blob(0.8), 0x9aa1aa, places(70, 45), 0.35, 0.7);
  [0xff6f91, 0xffe066, 0xffffff].forEach(c => scatter(scene, blob(0.2), c, places(150, 40), 0.25));
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2, r = rand(95, 120), h = rand(18, 36), s = rand(12, 20);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    add(scene, cone(s, h, 6), 0x7d86a8, x, h / 2, z, false);
    add(scene, cone(s * 0.32, h * 0.32, 6), 0xf4f8ff, x, h * 0.845, z, false);
  }
}

export function buildWorld(scene) {
  const ripples = [];
  add(scene, new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), 0x79b84a, 0, 0, 0, false);
  add(scene, new THREE.CircleGeometry(38, 48).rotateX(-Math.PI / 2), 0x8aca52, 0, 0.02, 0, false);
  ribbon(scene, 10, 0.04, 0xe8d08a);
  ribbon(scene, 7.5, 0.06, 0x35aee0);
  add(scene, cyl(10, 10, 0.1, 24), 0xe8d08a, -24, 0, 20, false);
  add(scene, cyl(8.5, 8.5, 0.1, 24), 0x35aee0, -24, 0.05, 20, false);
  // Road and bridge.
  add(scene, box(28, 0.1, 3.4), 0xd3ad72, 27, 0.05, 0, false);
  add(scene, box(11, 0.4, 4), 0xa96d35, riverX(0), 0.55, 0);
  [-1.9, 1.9].forEach(z => add(scene, box(11, 0.3, 0.25), 0x70431f, riverX(0), 1.6, z));
  [-5, 0, 5].forEach(x => [-1.9, 1.9].forEach(z => add(scene, box(0.35, 1.4, 0.35), 0x70431f, riverX(0) + x, 1, z)));
  nature(scene);
  for (let i = 0; i < 50; i++) {
    const m = add(scene, box(0.15, 0.03, rand(0.8, 2)), 0xbdeeff, 0, 0.14, rand(-90, 90), false);
    ripples.push({ m, off: rand(-3, 3) });
  }
  return function animate(dt) {
    ripples.forEach(({ m, off }) => {
      m.position.z = ((m.position.z + 90 + dt * 3) % 180) - 90;
      m.position.x = riverX(m.position.z) + off;
    });
  };
}
