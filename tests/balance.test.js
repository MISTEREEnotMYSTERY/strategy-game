import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim.js';

// Creature stats as set in the database, and the same army sizing as migration 030.
const TYPES = { boulderback: [660, 12, 15, 2], zipfox: [270, 28, 4, 9], sparkowl: [300, 24, 5, 5], honeyhauler: [240, 6, 5, 6] };
const unit = (type, level) => {
  const [hp, attack, defence, speed] = TYPES[type], k = 1 + 0.2 * (level - 1);
  return { type, level, hp: Math.round(hp * k), attack: attack * k, defence: defence * k, speed };
};
const tough = u => u.hp * (100 + 3 * u.defence) / 100;
let seed = 1;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = list => list[Math.floor(random() * list.length)];

function battle(count, towers) {
  const defenders = Array.from({ length: count }, () => unit(pick(Object.keys(TYPES)), 3));
  const base = [{ id: 'h', type: 'townhall', level: 4, cx: -8, cz: -2, rot: 0, hp: 3500, dps: 0 }];
  for (let i = 0; i < towers; i++) base.push({ id: `t${i}`, type: 'tower', level: 3, cx: [-12, -2, -12, -2][i], cz: [-7, -7, 5, 5][i], rot: 0, hp: 900, dps: 45 });
  for (let i = 0; i < 4; i++) base.push({ id: `f${i}`, type: 'farm', level: 3, cx: [-15, 2, -15, 2][i], cz: [-13, -13, 11, 11][i], rot: 0, hp: 600, dps: 0 });
  const attack = 1.15 * (defenders.reduce((n, u) => n + u.attack, 0) + 45 * towers);
  const health = 1.15 * (defenders.reduce((n, u) => n + tough(u), 0) + 900 * towers);
  const raiders = [];
  let a = 0, h = 0;
  while ((a < attack || h < health || raiders.length < 3) && raiders.length < 100) {
    const u = unit(a / attack <= h / health ? pick(['zipfox', 'sparkowl']) : 'boulderback', 2 + Math.floor(random() * 3));
    raiders.push(u);
    a += u.attack;
    h += tough(u);
  }
  const sim = createSim({ base, raiders, defenders });
  let result;
  while (!(result = sim.step(0.05)));
  const hurt = sim.buildings.filter(b => b.hp < b.max).length;
  return { won: result.won, hurt, raiders: raiders.length, left: sim.defenders.filter(d => d.hp > 0).length };
}

test('an army 15% stronger really threatens the base', () => {
  const results = [[5, 1], [10, 2], [20, 3], [29, 4], [29, 4], [30, 2]].map(([c, t]) => battle(c, t));
  console.log(results.map(r => `${r.raiders} raiders: ${r.won ? 'held' : 'fell'}, ${r.hurt} buildings hit, ${r.left} defenders left`).join('\n'));
  assert.ok(results.filter(r => r.hurt > 0).length >= 5, 'buildings take damage');
  assert.ok(results.filter(r => !r.won).length >= 3, 'the base often falls if nothing else is done');
});
