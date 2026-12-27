// The defence battle, with no graphics, so it can be tested.
import { findPath, distanceTo } from './path.js';
import { towerRange, centre } from './grid.js';
import { BUILDINGS } from './buildings.js';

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
  const raiders = place(snapshot.raiders, 24, 0.5), defenders = place(snapshot.defenders, hall.half + 3, 2);
  const nearest = (from, list) => list.reduce((best, o) => (!best || gap(from, o) < gap(from, best) ? o : best), null);
  let time = 0, result = null;

  function walk(u, goal, dt) {
    const d = gap(u, goal), s = (u.speed * 0.5 + 1.5) * dt;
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
    victim.hp -= amount;
    emit(u.type === 'sparkowl' ? 'twig' : 'blow', u, victim, amount);
  }
  function step(dt) {
    if (result) return result;
    time += dt;
    const guards = defenders.filter(d => d.hp > 0);
    for (const u of raiders.filter(r => r.hp > 0)) {
      u.dt = dt;
      u.walking = false;
      const ranged = u.type === 'sparkowl';
      const foe = nearest(u, guards.filter(d => d.hp > 0 && gap(u, d) <= (ranged ? 7 : 2.5)));
      if (foe) { strike(u, foe, soak(u.attack, foe.defence)); continue; } // defenders must be dealt with first
      const standing = buildings.filter(b => b.hp > 0), solid = standing.filter(b => b.type !== 'wall');
      const liked = solid.filter(b => LIKES[u.type].includes(b.type));
      let target = nearest(u, liked.length ? liked : solid);
      if (!target) continue;
      if (ranged) {
        if (distanceTo(u, target) > 8) { walk(u, target, dt); continue; }
      } else {
        const plan = `${target.id}:${standing.length}`;
        if (u.plan !== plan) { u.plan = plan; u.route = findPath(u, target, standing.filter(b => b.type === 'wall'), solid); }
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
      const foe = nearest(u, raiders.filter(r => r.hp > 0));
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
