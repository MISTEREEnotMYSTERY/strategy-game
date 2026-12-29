import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseDefence, fireballTargets } from '../js/spells.js';
import { createSim } from '../js/sim.js';

const enemy = (x, hp = 300) => ({ x, z: 0, hp });
test('spells wait for their trigger distance', () => {
  assert.equal(chooseDefence({ chain: 1 }, { x: 0, z: 0 }, [enemy(11)]), null);
  assert.deepEqual(chooseDefence({ poison: 1 }, { x: 0, z: 0 }, [enemy(9)]).at, { x: 0, z: 0 });
  assert.equal(chooseDefence({ frost: 1 }, { x: 0, z: 0 }, [enemy(9)]).type, 'frost');
  assert.equal(chooseDefence({}, { x: 0, z: 0 }, [enemy(1)]), null);
});
test('chain lightning hits at most five', () => {
  const raiders = Array.from({ length: 8 }, (_, i) => enemy(4 + i * 0.1));
  assert.equal(chooseDefence({ chain: 1 }, { x: 0, z: 0 }, raiders).hit.length, 5);
});
test('fireball reaches nearby buildings only', () => {
  const b = (x) => ({ x, z: 0, half: 1, hp: 100 });
  assert.equal(fireballTargets({ x: 0, z: 0 }, [b(5), b(30)]).length, 1);
});
test('the sanctum casts each stocked spell once', () => {
  const cast = [];
  const sim = createSim({
    base: [{ id: 'h', type: 'townhall', level: 4, cx: -8, cz: 0, rot: 0, hp: 4000, dps: 0 },
      { id: 's', type: 'sanctum', level: 1, cx: -3, cz: 0, rot: 0, hp: 800, dps: 0 }],
    raiders: [{ type: 'zipfox', level: 1, hp: 270, attack: 28, defence: 4, speed: 9 }], defenders: [], spells: { frost: 2 }
  }, (kind, from) => kind === 'spell' && cast.push(from));
  while (!sim.step(0.05));
  assert.ok(cast.length >= 1 && cast.length <= 2);
});
test('a frozen raider hits for 60%', () => {
  const hall = { id: 'h', type: 'townhall', level: 4, cx: -8, cz: 0, rot: 0, hp: 4000, dps: 0 };
  const hits = [];
  const sim = createSim({ base: [hall], raiders: [{ type: 'zipfox', level: 1, hp: 270, attack: 30, defence: 4, speed: 9 }], defenders: [] },
    (kind, from, to, amount) => hits.push(amount));
  sim.raiders[0].slowUntil = 1000;
  while (hits.length < 1 && sim.time < 60) sim.step(0.05);
  assert.equal(hits[0], 18);
});
