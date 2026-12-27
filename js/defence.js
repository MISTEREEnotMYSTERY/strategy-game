// Replays the battle the server has already decided, on your own base.
import { setupStage, healthBar } from './battle.js';
import { makeModel } from './models.js';
import { makeCreature, animate } from './creature-models.js';
import { createEffects } from './effects.js';
import { BUILDINGS } from './buildings.js';
import { centre, towerRange } from './grid.js';
import * as THREE from 'three';

const $ = s => document.querySelector(s);
export function replayDefence(base, army, outcome) {
  const stage = setupStage(), { renderer, scene, view } = stage, group = new THREE.Group(), fx = createEffects(group);
  scene.add(group);
  document.body.classList.add('battling');
  $('#battle').hidden = false;
  $('#army').replaceChildren();
  $('#endBattle').hidden = true;
  view.reset();
  stage.onTap = () => {};
  const up = (p, y) => new THREE.Vector3(p.x, y, p.z);
  const buildings = base.map(b => {
    const def = BUILDINGS[b.type], model = makeModel(b.type, def.w * 2, def.d * 2, b.level, b.status), c = centre(b);
    model.position.set(c.x, 0, c.z);
    model.rotation.y = b.rot * Math.PI / 2;
    group.add(model);
    const fall = outcome.falls.find(f => f.id === b.id);
    return { ...b, x: c.x, z: c.z, model, fall: fall?.at, bar: b.type === 'wall' ? null : healthBar(model, 9) };
  });
  const raiders = army.map((u, i) => {
    const model = makeCreature(u.type, u.level), a = i / army.length * Math.PI * 2;
    model.position.set(Math.cos(a) * 30 - 6, 0, Math.sin(a) * 30);
    group.add(model);
    return { model, cool: Math.random() };
  });
  let last = performance.now(), time = 0, frameId;
  return new Promise(resolve => {
    const done = () => {
      cancelAnimationFrame(frameId);
      scene.remove(group);
      $('#battle').hidden = true;
      $('#endBattle').hidden = false;
      document.body.classList.remove('battling');
      document.removeEventListener('visibilitychange', hidden);
      resolve(!document.hidden);
    };
    const hidden = () => document.hidden && done();
    document.addEventListener('visibilitychange', hidden);
    const loop = now => {
      const dt = Math.min((now - last) / 1000, 0.1);
      time += (now - last) / 1000; // real time, to match the server
      last = now;
      renderer.setSize(innerWidth, innerHeight, false);
      view.update(dt);
      stage.water(dt);
      const standing = buildings.filter(b => !b.fall || time < b.fall);
      for (const b of buildings) {
        if (b.fall && time >= b.fall) b.model.scale.y = 0.12;
        if (b.bar) b.bar.scale.x = 2.4 * (b.fall ? Math.max(0, 1 - time / b.fall) : 1);
      }
      // Raiders head for whatever the server says falls next.
      const next = standing.filter(b => b.fall).sort((a, b) => a.fall - b.fall)[0] || standing.find(b => b.type === 'townhall');
      raiders.forEach((r, i) => {
        if (!next) return;
        const p = r.model.position, dx = next.x + Math.cos(i) * 4 - p.x, dz = next.z + Math.sin(i) * 4 - p.z, gap = Math.hypot(dx, dz);
        const walking = gap > 0.5;
        if (walking) { const s = Math.min(gap, 8 * dt); p.x += dx / gap * s; p.z += dz / gap * s; r.model.rotation.y = Math.atan2(dx, dz); }
        else if ((r.cool -= dt) <= 0) { r.cool = 1; fx.damage(up(next, 7), 1 + i % 9, '#127a22'); }
        animate(r.model, time, walking);
      });
      for (const t of standing.filter(b => b.type === 'tower')) {
        t.cool = (t.cool ?? 0.5) - dt;
        const prey = raiders.find(r => Math.hypot(r.model.position.x - t.x, r.model.position.z - t.z) < towerRange(t.level));
        if (prey && t.cool <= 0) {
          t.cool = 1;
          fx.shoot('arrow', up(t, 7), () => up(prey.model.position, 1.5), () => fx.damage(up(prey.model.position, 3.5), 5 + t.level * 3, '#d11a1a'));
        }
      }
      fx.update(dt);
      const left = Math.max(0, Math.ceil(outcome.seconds - time));
      $('#battleInfo').textContent = `🛡️ Your base is under attack! · ⏱ ${left}s · Do not refresh or leave`;
      renderer.render(scene, view.camera);
      if (time >= outcome.seconds) return done();
      frameId = requestAnimationFrame(loop);
    };
    frameId = requestAnimationFrame(loop);
  });
}
