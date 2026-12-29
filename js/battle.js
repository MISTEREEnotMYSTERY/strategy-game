// Plays one attack: tap to deploy, creatures pick their own targets.
import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createCamera } from './camera.js';
import { makeModel } from './models.js';
import { makeCreature, animate } from './creature-models.js';
import { BUILDINGS } from './buildings.js';
import { createEffects } from './effects.js';
import { addDaylight, makeGlow } from './daylight.js';
import { glowRadius } from './grid.js';
import { towerRange } from './grid.js';
import { findPath, distanceTo } from './path.js';
import { SPELLS, fireballTargets, healTarget } from './spells.js';

const $ = s => document.querySelector(s);
const LIKES = { boulderback: ['tower'], sparkowl: ['tower'], zipfox: ['townhall'], honeyhauler: ['goldmine', 'lumber', 'farm', 'quarry'] };
let stage;

export function setupStage() {
  if (stage) return stage;
  const canvas = $('#battleCanvas'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x79b84a);
  const sun = new THREE.DirectionalLight(0xffe4b0, 2.2);
  sun.position.set(-40, 70, 25);
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x5b7a35, 1.8);
  scene.add(hemi, sun);
  addDaylight({ scene, sun, hemi }); // battles share the time of day
  const water = buildWorld(scene); // same environment as home
  const s = { renderer, scene, water, onTap: () => {} };
  s.view = createCamera(canvas, () => ({ hover() {}, grab: () => false, drag() {}, tap: (x, y) => s.onTap(x, y) }));
  return (stage = s);
}
export function healthBar(model, y, color = 0x35d04f) {
  const bar = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false }));
  bar.position.y = y;
  bar.scale.set(2.4, 0.3, 1);
  model.add(bar);
  return bar;
}

// army: [{ type, level, name, speed, attack, defence, hp }]. Resolves with the % destroyed.
export function runBattle(base, army, magic) {
  setupStage();
  const { renderer, scene, view } = stage, group = new THREE.Group(), units = [];
  scene.add(group);
  document.body.classList.add('battling');
  $('#battle').hidden = false;
  view.reset();
  const fx = createEffects(group);
  const up = (p, y) => new THREE.Vector3(p.x, y, p.z);
  const buildings = base.map(b => {
    const def = BUILDINGS[b.type], model = makeModel(b.type, def.w * 2, def.d * 2, b.level);
    model.position.set(b.x, 0, b.z);
    group.add(model);
    if (b.type === 'wall') model.scale.set(1.3, 1, 1.3); // closes the visual gaps
    if (glowRadius(b.type, b.level)) model.add(makeGlow(glowRadius(b.type, b.level)));
    return { ...b, max: b.hp, model, half: b.type === 'wall' ? 1.3 : Math.min(def.w, def.d), bar: healthBar(model, b.type === 'wall' ? 4 : 9, 0xff8c1a) };
  });
  buildings.forEach(b => b.bar.visible = false); // shown once damaged
  const total = buildings.filter(b => b.type !== 'wall').reduce((n, b) => n + b.max, 0);
  const percent = () => Math.floor(100 * buildings.filter(b => b.type !== 'wall').reduce((n, b) => n + b.max - Math.max(0, b.hp), 0) / total + 0.001);
  const key = c => `${c.type}:${c.level}`;
  const waiting = [...army].sort((a, b) => a.name.localeCompare(b.name) || b.level - a.level);
  let chosen = key(waiting[0]), time = 120, started = false, done, last = performance.now(), t = 0, frameId;
  function drawBar() {
    const groups = new Map();
    for (const c of waiting) groups.set(key(c), [...(groups.get(key(c)) || []), c]);
    if (!groups.has(chosen)) chosen = waiting[0] && key(waiting[0]);
    $('#army').replaceChildren(...[...groups].map(([k, list]) => {
      const b = document.createElement('button'), img = new Image();
      img.src = list[0].img;
      img.alt = '';
      b.append(img, `${list[0].name} Lv ${list[0].level} ×${list.length}`);
      b.setAttribute('aria-pressed', String(k === chosen));
      b.onclick = () => { chosen = k; drawBar(); };
      return b;
    }));
  }
  drawBar();
  // Offensive spells: pick one, then tap where to cast it.
  const stock = { ...magic?.stock() };
  let spell = null, warp = 0, casting = false;
  function drawSpells() {
    $('#spells').replaceChildren(...Object.entries(SPELLS).filter(([k, s]) => s.side === 'attack' && stock[k] > 0).map(([k, s]) => {
      const button = document.createElement('button');
      button.textContent = `${s.icon} ${s.name} ×${stock[k]}`;
      button.setAttribute('aria-pressed', String(spell === k));
      button.onclick = () => { spell = spell === k ? null : k; drawSpells(); };
      return button;
    }));
  }
  drawSpells();
  async function castAt(type, at) {
    casting = true;
    const paid = await magic.use(type); // used up even if it hits nothing
    casting = false;
    if (!paid) return;
    stock[type]--;
    spell = null;
    drawSpells();
    fx.spell(type, at, SPELLS[type].radius);
    if (type === 'warp') warp = 10;
    if (type === 'fireball') fireballTargets(at, buildings).forEach(b => hitBuilding(b, 500, up(b, b.type === 'wall' ? 4 : 7)));
    const hurt = type === 'heal' && healTarget(at, units);
    if (hurt) {
      hurt.life = Math.min(hurt.max, hurt.life + hurt.max * 0.25);
      hurt.bar.scale.x = 2.4 * hurt.life / hurt.max;
    }
  }
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3();
  stage.onTap = (x, y) => {
    ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), view.camera);
    if (!ray.ray.intersectPlane(ground, point)) return;
    if (spell) { if (started && !casting) castAt(spell, { x: point.x, z: point.z }); return; }
    const index = waiting.findIndex(c => key(c) === chosen);
    if (index < 0) return;
    const [c] = waiting.splice(index, 1), model = makeCreature(c.type, c.level);
    model.position.copy(point);
    group.add(model);
    units.push({ ...c, model, cool: 0.3, life: Math.round(c.hp), max: Math.round(c.hp), /* same as the card */ bar: healthBar(model, 3) });
    started = true;
    drawBar();
  };
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function step(dt) {
    for (const u of units.filter(u => u.life > 0)) {
      const p = u.model.position, alive = buildings.filter(b => b.hp > 0), solid = alive.filter(b => b.type !== 'wall');
      const favourites = solid.filter(b => LIKES[u.type].includes(b.type));
      let target = (favourites.length ? favourites : solid).sort((a, b) => flat(p, a) - flat(p, b))[0];
      if (!target) return;
      const ranged = u.type === 'sparkowl'; // shoots over walls
      let walking, goal = target;
      if (ranged) {
        walking = distanceTo(p, target) > 8;
        if (walking) goal = target;
      } else {
        // Plan again only for a new target or when something has been destroyed.
        const plan = `${buildings.indexOf(target)}:${alive.length - solid.length}`; // target or walls changed
        if (u.plan !== plan) {
          u.plan = plan;
          u.route = findPath(p, target, alive.filter(b => b.type === 'wall'), solid);
        }
        walking = u.route.points.length > 0;
        goal = walking ? u.route.points[0] : (target = u.route.wall || target);
      }
      const dx = goal.x - p.x, dz = goal.z - p.z, length = Math.hypot(dx, dz);
      u.model.rotation.y = Math.atan2(dx, dz);
      if (walking) {
        const s = (u.speed * 0.5 + 1.5) * dt;
        if (length <= s) { p.x = goal.x; p.z = goal.z; u.route?.points.shift(); }
        else { p.x += dx * s / length; p.z += dz * s / length; }
      }
      else if ((u.cool -= dt) <= 0) {
        u.cool = 1;
        const victim = target;
        // Honeyhaulers hit resource buildings three times as hard.
        const bonus = u.type === 'honeyhauler' && LIKES.honeyhauler.includes(victim.type) ? 3 : 1;
        const amount = Math.max(1, Math.round(u.attack * bonus));
        const top = up(victim, victim.type === 'wall' ? 4 : 7);
        if (ranged) fx.shoot('twig', up(p, 2), () => up(victim, 2), () => hitBuilding(victim, amount, top));
        else hitBuilding(victim, amount, top);
      }
      animate(u.model, t, walking);
    }
    for (const tower of buildings.filter(b => b.dps && b.hp > 0 && warp <= 0)) {
      tower.cool = (tower.cool ?? 0.5) - dt;
      const prey = units.filter(u => u.life > 0 && flat(tower, u.model.position) <= towerRange(tower.level))
        .sort((a, b) => flat(tower, a.model.position) - flat(tower, b.model.position))[0];
      if (!prey || tower.cool > 0) continue;
      tower.cool = 1;
      const amount = Math.max(1, Math.round(tower.dps * 100 / (100 + prey.defence * 3)));
      fx.shoot('arrow', up(tower, 7), () => up(prey.model.position, 1.5), () => {
        if (prey.life <= 0) return;
        prey.life -= amount;
        fx.damage(up(prey.model.position, 3.5), amount, '#d11a1a');
        prey.bar.scale.x = 2.4 * Math.max(0, prey.life) / prey.max;
        if (prey.life <= 0) prey.model.visible = false;
      });
    }
  }
  function hitBuilding(target, amount, top) {
    if (target.hp <= 0) return;
    target.hp -= amount;
    fx.damage(top, amount, '#127a22');
    target.bar.visible = true;
    target.bar.scale.x = 2.4 * Math.max(0, target.hp) / target.max;
    if (target.hp <= 0) {
      target.model.scale.y = 0.12; // rubble
      target.model.children.forEach(c => c.userData.glow && (c.visible = false));
    }
  }
  return new Promise(resolve => {
    done = lost => {
      cancelAnimationFrame(frameId);
      removeEventListener('offline', quit);
      document.removeEventListener('visibilitychange', quit);
      scene.remove(group);
      $('#battle').hidden = true;
      $('#spells').replaceChildren();
      document.body.classList.remove('battling');
      resolve(lost ? null : percent());
    };
    const quit = () => { if (document.hidden || !navigator.onLine) done(true); }; // disconnecting loses the battle
    addEventListener('offline', quit);
    document.addEventListener('visibilitychange', quit);
    $('#endBattle').onclick = () => done(false);
    const loop = now => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      t += dt;
      renderer.setSize(innerWidth, innerHeight, false);
      view.update(dt);
      stage.water(dt); // moves the ripples onto the river
      if (started) { time -= dt; warp -= dt; step(dt); }
      fx.update(dt);
      const p = percent();
      const stars = '⭐'.repeat(p >= 100 ? 3 : p >= 70 ? 2 : p >= 40 ? 1 : 0);
      $('#battleInfo').textContent = [`${p}%`, stars, `⏱ ${Math.ceil(time)}s`, !started && 'Pick a creature, then tap the map'].filter(Boolean).join(' · ');
      renderer.render(scene, view.camera);
      if (p >= 100 || time <= 0 || (started && !waiting.length && units.every(u => u.life <= 0))) return done(false);
      frameId = requestAnimationFrame(loop);
    };
    frameId = requestAnimationFrame(loop);
  });
}
