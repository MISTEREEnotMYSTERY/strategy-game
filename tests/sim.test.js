import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../js/sim.js';

const hall = { id: 'h', type: 'townhall', level: 1, cx: -8, cz: 0, rot: 0, hp: 2000, dps: 0 };
const tower = { id: 't', type: 'tower', level: 1, cx: -3, cz: 0, rot: 0, hp: 600, dps: 23 };
const fox = { type: 'zipfox', level: 1, hp: 270, attack: 28, defence: 4, speed: 9 };
const run = snapshot => {
  const sim = createSim(snapshot);
  let result;
  while (!(result = sim.step(0.05)));
  return { ...result, sim };
};
test('an undefended Town Hall falls', () => {
  assert.equal(run({ base: [hall], raiders: [fox, fox, fox], defenders: [] }).won, false);
});
test('towers and creatures can save it, and defenders fight', () => {
  const battle = run({ base: [hall, tower], raiders: [fox, fox], defenders: [fox, fox, fox] });
  assert.equal(battle.won, true);
  assert.ok(battle.sim.raiders.every(r => r.hp <= 0));
});
test('a closed wall ring is broken before the Town Hall is hurt', () => {
  const walls = [];
  for (let x = -11; x <= -2; x++) for (let z = -3; z <= 6; z++)
    if (x === -11 || x === -2 || z === -3 || z === 6) walls.push({ id: `w${x},${z}`, type: 'wall', level: 1, cx: x, cz: z, rot: 0, hp: 200, dps: 0 });
  const { sim } = run({ base: [hall, ...walls], raiders: [fox, fox, fox], defenders: [] });
  assert.ok(sim.buildings.some(b => b.type === 'wall' && b.hp <= 0));
});
test('a raider turns on a defender that attacks it', () => {
  const owl = { type: 'sparkowl', level: 1, hp: 3000, attack: 24, defence: 5, speed: 0 };
  const sim = createSim({ base: [hall], raiders: [fox], defenders: [owl] });
  const [raider] = sim.raiders, [guard] = sim.defenders;
  Object.assign(raider, { x: 20, z: 0 });
  Object.assign(guard, { x: 14, z: 0 }); // shoots from 6 away, outside the raider's own reach
  for (let i = 0; i < 100 && raider.hp > 0; i++) sim.step(0.05);
  assert.equal(raider.foe, guard);
  assert.ok(guard.hp < guard.max, 'the raider closed in and hit back');
});
