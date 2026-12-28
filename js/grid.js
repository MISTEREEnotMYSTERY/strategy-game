// One coordinate system: cell (cx, cz) covers world x from cx*CELL to (cx+1)*CELL.
import { BUILDINGS } from './buildings.js';
export const CELL = 2;
export const PLOT = { x0: -16, x1: 8, z0: -16, z1: 16 }; // x1 and z1 are exclusive

export function isLand(cx, cz) {
  if (cx < PLOT.x0 || cx >= PLOT.x1 || cz < PLOT.z0 || cz >= PLOT.z1) return false;
  const x = (cx + 0.5) * CELL, z = (cz + 0.5) * CELL;
  return Math.hypot(x + 24, z - 20) > 11 && !(x > 12 && Math.abs(z) < 3);
}
export function size(type, rot) {
  const { w, d } = BUILDINGS[type];
  return rot % 2 ? { w: d, d: w } : { w, d };
}
export const centre = b => {
  const s = size(b.type, b.rot);
  return { x: (b.cx + s.w / 2) * CELL, z: (b.cz + s.d / 2) * CELL };
};
export function originAt(x, z, type, rot) {
  const s = size(type, rot);
  return { cx: Math.round(x / CELL - s.w / 2), cz: Math.round(z / CELL - s.d / 2) };
}
// Returns '' when the spot is valid, otherwise the reason it is not.
export function problem(list, b) {
  const s = size(b.type, b.rot);
  for (let i = 0; i < s.w; i++)
    for (let j = 0; j < s.d; j++)
      if (!isLand(b.cx + i, b.cz + j)) return 'Outside your building land';
  const hit = list.some(o => {
    if (o.id === b.id) return false;
    const t = size(o.type, o.rot);
    return b.cx < o.cx + t.w && o.cx < b.cx + s.w && b.cz < o.cz + t.d && o.cz < b.cz + s.d;
  });
  return hit ? 'Overlaps another building' : '';
}

// Building limits depend on the Town Hall level. The database enforces the same rules.
export function limitFor(list, type) {
  const hall = Math.max(1, ...list.filter(b => b.type === 'townhall').map(b => b.level));
  const each = hall >= 6 ? 5 : hall >= 4 ? 4 : hall >= 2 ? 3 : 2;
  return type === 'sanctum' ? (hall >= 4 ? 1 : 0) : type === 'townhall' ? 1 : type === 'wall' ? (each - 1) * 20 : each;
}

export function storageCap(list) {
  const hall = Math.max(1, ...list.filter(b => b.type === 'townhall').map(b => b.level));
  return [1000, 1500, 2000, 3000, 4000, 5000][hall - 1];
}

// Highest level allowed at Town Hall levels 1 to 6.
const CAPS = { building: [2, 3, 3, 4, 5, 6], wall: [2, 3, 4, 5, 6, 7] };
export function maxLevel(list, type) {
  if (type === 'townhall') return 6;
  if (type === 'sanctum') return Math.max(0, ...list.filter(b => b.type === 'townhall').map(b => b.level - 3));
  const hall = Math.max(1, ...list.filter(b => b.type === 'townhall').map(b => b.level));
  return CAPS[type === 'wall' ? 'wall' : 'building'][hall - 1];
}
export const hallNeeded = (type, level) => type === 'sanctum' ? level + 4 : CAPS[type === 'wall' ? 'wall' : 'building'].findIndex(cap => cap > level) + 1;

// 5 creatures for each Town Hall level. The database enforces the same rule.
export const creatureLimit = list => 5 * Math.max(1, ...list.filter(b => b.type === 'townhall').map(b => b.level));

// Defence Tower reach in world units: 5 grid squares (levels 1-3), 6 (levels 4-5), 7 (level 6).
export const towerRange = (level = 1) => (level >= 6 ? 7 : level >= 4 ? 6 : 5) * CELL;

// Night glow radius in world units, or 0 for buildings that do not glow.
export const glowRadius = (type, level) => (type === 'townhall' ? 8 * CELL : type === 'tower' ? towerRange(level) : 0);
