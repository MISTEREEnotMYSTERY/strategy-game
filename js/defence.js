// Shows the incoming battle in real time, with speed-up buttons.
import * as THREE from 'three';
import { setupStage, healthBar } from './battle.js';
import { makeModel } from './models.js';
import { makeCreature, animate } from './creature-models.js';
import { createEffects } from './effects.js';
import { makeGlow } from './daylight.js';
import { glowRadius } from './grid.js';
import { BUILDINGS } from './buildings.js';
import { createSim, TIME_LIMIT } from './sim.js';
import { SPELLS } from './spells.js';

const $ = s => document.querySelector(s);
export function runDefence(snapshot, onCast = () => {}) {
  const stage = setupStage(), { renderer, scene, view } = stage, group = new THREE.Group(), fx = createEffects(group), shown = new Map();
  scene.add(group);
  document.body.classList.add('battling');
  $('#battle').hidden = false;
  $('#speed').hidden = false;
  $('#army').replaceChildren();
  $('#endBattle').hidden = true;
  view.reset();
  stage.onTap = () => {};
  const up = (p, y) => new THREE.Vector3(p.x, y, p.z);
  const sim = createSim(snapshot, (kind, from, to, amount) => {
    if (kind === 'spell') { // here: from = spell type, to = where, amount = enemies hit
      fx.spell(from, to, SPELLS[from].radius, amount);
      onCast(from);
      return;
    }
    const building = !!BUILDINGS[to.type], height = building ? 7 : 3.5;
    const number = () => fx.damage(up(to, height), amount, building ? '#127a22' : '#d11a1a');
    if (kind === 'blow') number();
    else fx.shoot(kind, up(from, kind === 'arrow' ? 7 : 2), () => up(to, 1.5), number);
  });
  for (const b of sim.buildings) {
    const def = BUILDINGS[b.type], model = makeModel(b.type, def.w * 2, def.d * 2, b.level);
    model.position.set(b.x, 0, b.z);
    model.rotation.y = b.rot * Math.PI / 2;
    group.add(model);
    if (glowRadius(b.type, b.level)) model.add(makeGlow(glowRadius(b.type, b.level)));
    shown.set(b, { model, bar: b.type === 'wall' ? null : healthBar(model, 9) });
  }
  for (const [list, colour] of [[sim.raiders, 0xe03131], [sim.defenders, 0x2f9e44]]) for (const u of list) {
    const model = makeCreature(u.type, u.level), ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: colour }));
    ring.position.y = 0.35; // red ring: enemy, green ring: yours
    model.add(ring);
    group.add(model);
    shown.set(u, { model, bar: healthBar(model, 3, list === sim.raiders ? 0xff8c1a : undefined) });
  }
  let speed = 1, last = performance.now(), t = 0, frameId;
  const buttons = [...document.querySelectorAll('[data-speed]')];
  const setSpeed = n => { speed = n; buttons.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === n))); };
  buttons.forEach(b => b.onclick = () => setSpeed(Number(b.dataset.speed)));
  setSpeed(1);
  return new Promise(resolve => {
    const done = result => {
      cancelAnimationFrame(frameId);
      scene.remove(group);
      $('#battle').hidden = $('#speed').hidden = true;
      $('#endBattle').hidden = false;
      document.body.classList.remove('battling');
      document.removeEventListener('visibilitychange', quit);
      resolve(result);
    };
    const quit = () => document.hidden && done(null); // leaving forfeits
    document.addEventListener('visibilitychange', quit);
    const loop = now => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let result = null;
      for (let i = 0; i < speed && !result; i++) result = sim.step(dt);
      t += dt * speed;
      renderer.setSize(innerWidth, innerHeight, false);
      view.update(dt);
      stage.water(dt);
      for (const [thing, { model, bar }] of shown) {
        if (bar) bar.scale.x = 2.4 * Math.max(0, thing.hp) / thing.max;
        if (BUILDINGS[thing.type]) { if (thing.hp <= 0) { model.scale.y = 0.12; model.children.forEach(c => c.userData.glow && (c.visible = false)); } continue; }
        model.visible = thing.hp > 0;
        model.position.set(thing.x, 0, thing.z);
        model.rotation.y = thing.heading || 0;
        animate(model, t, thing.walking);
      }
      fx.update(dt * speed);
      const alive = list => list.filter(u => u.hp > 0).length;
      $('#battleInfo').textContent = `🔴 ${alive(sim.raiders)} enemies · 🟢 ${alive(sim.defenders)} defenders · ⏱ ${Math.max(0, Math.ceil(TIME_LIMIT - sim.time))}s`;
      renderer.render(scene, view.camera);
      if (result) return done(result);
      frameId = requestAnimationFrame(loop);
    };
    frameId = requestAnimationFrame(loop);
  });
}
