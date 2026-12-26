import test from 'node:test';
import assert from 'node:assert/strict';
import { findPath } from '../js/path.js';

const hall = { x: 0, z: 0, half: 4 };
const ring = [];
for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++)
  if (Math.abs(x) === 2 || Math.abs(z) === 2) ring.push({ x: x * 2.6, z: z * 2.6, half: 1.3 });

test('a closed ring must be broken', () => {
  const path = findPath({ x: 15, z: 0 }, hall, ring, [hall]);
  assert.ok(path.wall);
});
test('a gap on the far side is used instead of breaking a wall', () => {
  const open = ring.filter(w => !(w.x === -5.2 && w.z === 0));
  const path = findPath({ x: 15, z: 0 }, hall, open, [hall]);
  assert.equal(path.wall, null);
  assert.ok(path.points.at(-1).x < -4);
});
test('walls that are not in the way are ignored', () => {
  assert.equal(findPath({ x: 15, z: 0 }, { x: 11, z: 10, half: 3 }, ring, []).wall, null);
});
