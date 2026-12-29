// Spell rules with no graphics. 1 tile = 2 world units.
import { distanceTo } from './path.js';
const T = 2;
export const SPELLS = {
  frost: { name: 'Frost Bolt', icon: '❄️', side: 'defence', unlock: 1, radius: 5 * T, trigger: 5 * T, text: 'Slows enemies and weakens their attacks by 40% for 10 s.' },
  chain: { name: 'Chain Lightning', icon: '⚡', side: 'defence', unlock: 2, radius: 5 * T, trigger: 5 * T, text: 'Lightning strikes up to 5 enemies near the Sanctum: 200 damage each.' },
  poison: { name: 'Poison Mist', icon: '☠️', side: 'defence', unlock: 3, radius: 5 * T, trigger: 5 * T, text: '60 damage a second for 6 s to enemies near the Sanctum.' },
  fireball: { name: 'Fireball', icon: '🔥', side: 'attack', unlock: 1, radius: 4.5 * T, text: '500 damage to buildings and walls.' },
  heal: { name: 'Healing Spark', icon: '💚', side: 'attack', unlock: 2, radius: 2.5 * T, text: 'Restores 25% health to your most injured creature.' },
  warp: { name: 'Time Warp', icon: '⏳', side: 'attack', unlock: 3, radius: 0, text: 'Enemy towers stop for 10 s. Cast anywhere.' }
};
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const fireballTargets = (point, buildings) => buildings.filter(b => b.hp > 0 && distanceTo(point, b) <= SPELLS.fireball.radius);
export function healTarget(point, units) {
  return units.filter(u => u.life > 0 && u.life < u.max && gap(point, u.model.position) <= SPELLS.heal.radius)
    .sort((a, b) => a.life / a.max - b.life / b.max)[0];
}
// The first stocked spell whose trigger is met, aimed at the enemy nearest the tower.
export function chooseDefence(stock, tower, raiders) {
  const alive = raiders.filter(r => r.hp > 0).sort((a, b) => gap(tower, a) - gap(tower, b));
  const type = ['chain', 'poison', 'frost'].find(s => stock[s] > 0 && alive[0] && gap(tower, alive[0]) <= SPELLS[s].trigger);
  if (!type) return null;
  // Chain Lightning and Poison Mist surround the Sanctum; Frost Bolt lands on the nearest enemy.
  const centre = type === 'frost' ? alive[0] : tower, at = { x: centre.x, z: centre.z };
  let hit = alive.filter(r => gap(at, r) <= SPELLS[type].radius).sort((a, b) => gap(at, a) - gap(at, b));
  if (type === 'chain') hit = hit.slice(0, 5);
  return { type, at, hit };
}
