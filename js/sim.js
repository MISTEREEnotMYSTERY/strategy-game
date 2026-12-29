// The defence battle, with no graphics, so it can be tested.
import { findPath, distanceTo } from './path.js';
import { towerRange, centre } from './grid.js';
import { BUILDINGS } from './buildings.js';
import { SPELLS, chooseDefence } from './spells.js';

export const LIKES = { boulderback: ['tower'], sparkowl: ['tower'], zipfox: ['townhall'], honeyhauler: ['goldmine', 'lumber', 'farm', 'quarry'] };
export const TIME_LIMIT = 120;
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const soak = (damage, defence) => Math.max(1, Math.round(damage * 100 / (100 + defence * 3)));
const clamp = v => Math.max(-34, Math.min(34, v));

export function createSim(snapshot, emit = () => {}) {
  const buildings = snapshot.base.map(b => ({ ...b, ...centre(b), max: b.hp,
    half: b.type === 'wall' ? 1 : Math.min(BUILDINGS[b.type].w, BUILDINGS[b.type].d) }));
  const hall = buildings.find(b => b.type === 'townhall');
  const place = (list, radius, turn) => list.map((u, i) => {
    const a = turn + i * 2.4; // spread evenly around the Town Hall
    return { ...u, x: clamp(hall.x + Math.cos(a) * radius), z: clamp(hall.z + Math.sin(a) * radius), max: u.hp, cool: 0.2 + (i % 5) * 0.15 };
  });
  const pace = snapshot.raiders.reduce((n, r) => n + r.speed, 0) / snapshot.raiders.length;
  const side = snapshot.raiders.length * 1.7; // which side they come from
  const raiders = snapshot.raiders.map((u, i) => {
    const a = side + ((i % 10) - 4.5) * 0.09, radius = 22 + Math.floor(i / 10) * 1.6;
    return { ...u, march: pace, x: clamp(hall.x + Math.cos(a) * radius), z: clamp(hall.z + Math.sin(a) * radius), max: u.hp, cool: 0.2 + (i % 5) * 0.15 };
  }), defenders = place(snapshot.defenders, hall.half + 3, 2);
  const nearest = (from, list) => list.reduce((best, o) => (!best || gap(from, o) < gap(from, best) ? o : best), null);
  let budget = 0, time = 0, result = null, rest = 0, clouds = [];
  const stock = { ...snapshot.spells }, tower = buildings.find(b => b.type === 'sanctum');
  // The Sanctum casts by itself, at most one spell every 5 seconds.
  function cast(dt) {
    for (const c of clouds) if ((c.tick -= dt) <= 0 && c.left > 0) {
      c.tick = 1; c.left--;
      for (const r of raiders.filter(r => r.hp > 0 && gap(c, r) <= SPELLS.poison.radius)) { r.hp -= 60; emit('blow', c, r, 60); }
    }
    if (!tower || tower.hp <= 0 || (rest -= dt) > 0) return;
    const spell = chooseDefence(stock, tower, raiders);
    if (!spell) return;
    // One at a time: the next spell waits for this one to finish.
    rest = { chain: 2, poison: 6.5, frost: 5 }[spell.type];
    stock[spell.type]--;
    emit('spell', spell.type, spell.at, spell.hit);
    if (spell.type === 'frost') spell.hit.forEach(r => r.slowUntil = time + 10);
    if (spell.type === 'poison') clouds.push({ ...spell.at, tick: 0, left: 6 });
    if (spell.type === 'chain') spell.hit.forEach(r => { r.hp -= 200; emit('blow', tower, r, 200); });
  }

  function walk(u, goal, dt) {
    const d = gap(u, goal), s = ((u.foe ? u.speed : u.march ?? u.speed) * 0.5 + 1.5) * dt * (u.slowUntil > time ? 0.6 : 1);
    u.heading = Math.atan2(goal.x - u.x, goal.z - u.z);
    u.walking = true;
    if (d <= s) { u.x = goal.x; u.z = goal.z; return true; }
    u.x += (goal.x - u.x) / d * s;
    u.z += (goal.z - u.z) / d * s;
    return false;
  }
  function strike(u, victim, amount) {
    u.heading = Math.atan2(victim.x - u.x, victim.z - u.z);
    if ((u.cool -= u.dt) > 0) return;
    u.cool = 1;
    if (u.slowUntil > time) amount = Math.max(1, Math.round(amount * 0.6)); // Frost Bolt weakens attacks
    victim.hp -= amount;
    victim.hitBy = u;
    u.struck = true;
    emit(u.type === 'sparkowl' ? 'twig' : 'blow', u, victim, amount);
  }
  // Walk to a creature, going round walls (ranged raiders shoot over them).
  function chase(u, foe, ranged, standing, solid, dt) {
    if (ranged) return void walk(u, foe, dt);
    const plan = `foe:${Math.round(foe.x / 2)}:${Math.round(foe.z / 2)}:${standing.length - solid.length}`;
    const between = standing.some(w => {
      if (w.type !== 'wall') return false;
      const dx = foe.x - u.x, dz = foe.z - u.z, k = Math.max(0, Math.min(1, ((w.x - u.x) * dx + (w.z - u.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(u.x + dx * k - w.x, u.z + dz * k - w.z) < 1.5;
    });
    if (!between) return void walk(u, foe, dt);
    if ((u.plan !== plan || !u.route) && budget > 0) {
      budget--;
      u.plan = plan;
      u.route = findPath(u, { x: foe.x, z: foe.z, half: 0 }, standing.filter(b => b.type === 'wall'), solid);
    }
    if (!u.route) return;
    if (u.route.points.length) { if (walk(u, u.route.points[0], dt)) u.route.points.shift(); }
    else if (u.route.wall) strike(u, u.route.wall, Math.round(u.attack)); // the only way is through
    else walk(u, foe, dt);
  }
  function step(dt) {
    if (result) return result;
    time += dt;
    budget = 4;
    cast(dt);
    const guards = defenders.filter(d => d.hp > 0);
    for (const u of raiders.filter(r => r.hp > 0)) {
      u.dt = dt;
      u.walking = false;
      const ranged = u.type === 'sparkowl';
      const standing = buildings.filter(b => b.hp > 0), solid = standing.filter(b => b.type !== 'wall');
      // A defender that attacked this raider comes first, however far away, until it is knocked out.
      if (!(u.foe?.hp > 0)) u.foe = u.hitBy?.hp > 0 ? u.hitBy
        : raiders.find(r => r.hp > 0 && r.hitBy?.hp > 0 && gap(u, r) <= 14)?.hitBy || null;
      const foe = u.foe || nearest(u, guards.filter(d => d.hp > 0 && gap(u, d) <= (ranged ? 7 : 2.5)));
      if (foe) {
        if (gap(u, foe) <= (ranged ? 7 : 2.5)) strike(u, foe, soak(u.attack, foe.defence));
        else chase(u, foe, ranged, standing, solid, dt);
        continue;
      }
      const liked = solid.filter(b => LIKES[u.type].includes(b.type));
      let target = nearest(u, liked.length ? liked : solid);
      if (!target) continue;
      if (ranged) {
        if (distanceTo(u, target) > 8) { walk(u, target, dt); continue; }
      } else {
        const plan = `${target.id}:${standing.length - solid.length}`;
        if (u.plan !== plan && budget > 0) { budget--; u.plan = plan; u.route = findPath(u, target, standing.filter(b => b.type === 'wall'), solid); }
        if (!u.route) continue; // waits a frame for its route
        if (u.route.points.length) { if (walk(u, u.route.points[0], dt)) u.route.points.shift(); continue; }
        target = u.route.wall || target;
      }
      const bonus = u.type === 'honeyhauler' && LIKES.honeyhauler.includes(target.type) ? 3 : 1;
      strike(u, target, Math.round(u.attack * bonus));
    }
    for (const t of buildings.filter(b => b.type === 'tower' && b.hp > 0)) {
      t.cool = (t.cool ?? 0.5) - dt;
      const prey = nearest(t, raiders.filter(r => r.hp > 0 && gap(t, r) <= towerRange(t.level)));
      if (!prey || t.cool > 0) continue;
      t.cool = 1;
      const amount = soak(t.dps, prey.defence);
      prey.hp -= amount;
      emit('arrow', t, prey, amount);
    }
    for (const u of defenders.filter(d => d.hp > 0)) {
      u.dt = dt;
      u.walking = false;
      // Defenders hold their ground, so towers and the Sanctum can help them.
      const foe = nearest(u, raiders.filter(r => r.hp > 0 && (r.struck || gap(r, hall) <= 14)));
      if (!foe) continue;
      if (gap(u, foe) > (u.type === 'sparkowl' ? 7 : 1.8)) walk(u, foe, dt);
      else strike(u, foe, soak(u.attack, foe.defence));
    }
    if (hall.hp <= 0) result = { won: false };
    else if (time >= TIME_LIMIT || raiders.every(r => r.hp <= 0)) result = { won: true };
    return result;
  }
  return { buildings, raiders, defenders, step, get time() { return time; } };
}
