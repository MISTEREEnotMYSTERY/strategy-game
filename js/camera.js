import * as THREE from 'three';

const AZ = Math.PI / 4, EL = Math.atan(1 / Math.SQRT2); // fixed isometric angle
const LIMIT = 36, MIN = 24, MAX = 72, START = 46;
const clamp = THREE.MathUtils.clamp;

export function createCamera(canvas, input) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900);
  const target = new THREE.Vector3(), goal = new THREE.Vector3();
  const offset = new THREE.Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL)).multiplyScalar(300);
  let size = START, goalSize = START;
  const pointers = new Map(), keys = new Set();

  function pan(dx, dy) { // screen pixels
    const u = size / innerHeight, v = dy * u / Math.sin(EL);
    goal.x = clamp(goal.x - Math.cos(AZ) * dx * u - Math.sin(AZ) * v, -LIMIT, LIMIT);
    goal.z = clamp(goal.z + Math.sin(AZ) * dx * u - Math.cos(AZ) * v, -LIMIT, LIMIT);
  }
  const zoom = f => goalSize = clamp(goalSize * f, MIN, MAX);
  const spread = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

  let tap = null, dragging = null; // a tap is one pointer that barely moves
  canvas.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const single = pointers.size === 1;
    tap = single ? { x: e.clientX, y: e.clientY } : null;
    dragging = single && input().grab(e.clientX, e.clientY) ? e.pointerId : null;
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse') input().hover(e.clientX, e.clientY); return; }
    const before = pointers.size === 2 ? spread() : 0;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) > 8) tap = null;
    if (dragging === e.pointerId) input().drag(p.x, p.y);
    else if (pointers.size === 1) { if (!tap) pan(dx, dy); }
    else if (before) { dragging = null; zoom(before / Math.max(spread(), 1)); pan(dx / 2, dy / 2); }
  });
  canvas.addEventListener('pointerup', e => {
    if (tap && pointers.has(e.pointerId)) input().tap(e.clientX, e.clientY);
    tap = dragging = null;
    pointers.delete(e.pointerId);
  });
  ['pointercancel', 'lostpointercapture'].forEach(n => canvas.addEventListener(n, e => pointers.delete(e.pointerId)));
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -100, 100) * 0.0015)); }, { passive: false });
  addEventListener('keydown', e => { if (!document.querySelector('dialog[open]')) keys.add(e.key.toLowerCase()); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  function update(dt) {
    const axis = (a, b, c, d) => (keys.has(a) || keys.has(b) ? 1 : 0) - (keys.has(c) || keys.has(d) ? 1 : 0);
    const x = axis('a', 'arrowleft', 'd', 'arrowright'), y = axis('w', 'arrowup', 's', 'arrowdown');
    if (x || y) pan(x * 600 * dt, y * 600 * dt);
    const k = 1 - Math.exp(-12 * dt);
    target.lerp(goal, k);
    size += (goalSize - size) * k;
    const w = size * innerWidth / innerHeight / 2;
    Object.assign(camera, { left: -w, right: w, top: size / 2, bottom: -size / 2 });
    camera.updateProjectionMatrix();
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }
  return { camera, update, zoom, reset() { goal.set(0, 0, 0); goalSize = START; } };
}
