import * as THREE from 'three';
import { buildWorld } from './world.js';
import { createCamera } from './camera.js';
import { setupUI } from './ui.js';
import { createPlacement } from './placement.js';
import { loadGame } from './store.js';
import { startClock } from './clock.js';
import './gallery.js';
import { createCreatures } from './creatures.js';
import { createMissions } from './missions.js';
import { createAttacks } from './attack.js';
import { createSanctum } from './sanctum.js';
import { addDaylight, setTime } from './daylight.js';
import { createEconomy } from './economy.js';

const canvas = document.querySelector('#game');
const bar = document.querySelector('#loading progress');
const step = v => new Promise(done => { bar.value = v; setTimeout(done, 80); });

function showGame({ state, profile }) {
  const values = [state.gold, state.wood, state.stone, state.food];
  document.querySelectorAll('#resources b').forEach((el, i) => el.textContent = values[i]);
  document.querySelector('#who').textContent = `Player: ${profile.display_name}`;
}

async function start() {
  const message = document.querySelector('#loading p');
  message.textContent = 'Loading your kingdom…';
  let game;
  try { game = await loadGame(); }
  catch (error) {
    message.textContent = `Your kingdom could not be loaded. ${error.message}`;
    const retry = document.createElement('button');
    retry.textContent = 'Try again';
    retry.onclick = () => location.reload();
    const out = document.createElement('button');
    out.textContent = 'Log out';
    out.onclick = () => document.querySelector('#logout').click();
    document.querySelector('#loading').append(retry, out);
    return;
  }
  showGame(game);
  await step(20);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the scenery is static, so render shadows once

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x79b84a);
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x5b7a35, 1.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe4b0, 2.2);
  sun.position.set(-40, 70, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, far: 200 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun);
  addDaylight({ scene, sun, hemi, renderer });
  let gameTime = game.state.clock_minutes, heard = performance.now(), ticking = false;

  await step(50);
  const animate = buildWorld(scene);
  await step(85);

  let placement;
  const economy = await createEconomy({ state: game.state, update: record => placement.update(record), getBuildings: () => placement?.buildings() ?? [], getAll: () => placement?.all() ?? [] });
  const view = createCamera(canvas, () => placement);
  let moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelector('#motion').checked = moving;
  const showState = setupUI({
    getPlacement: () => placement,
    getQuote: type => economy.quote(type),
    onZoom: view.zoom,
    onReset: view.reset,
    onShadows: on => { sun.castShadow = on; renderer.shadowMap.needsUpdate = true; },
    onMotion: on => moving = on
  });

  placement = createPlacement({
    scene, camera: view.camera, onState: s => { showState(s); economy.select(s.selected); }, buildings: game.buildings, onSpend: economy.refresh, getQuote: economy.quote, getUpgradeQuote: economy.upgradeQuote,
    onChange: () => renderer.shadowMap.needsUpdate = true
  });
  view.update(0);

  const resize = () => renderer.setSize(innerWidth, innerHeight, false);
  addEventListener('resize', resize);
  resize();
  renderer.shadowMap.needsUpdate = true;

  const clock = new THREE.Clock();
  let t = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (document.body.classList.contains('battling')) return; // the battle draws instead
    setTime(gameTime + (ticking ? Math.min((performance.now() - heard) / 1000, 10) : 0));
    view.update(dt);
    view.onFrame?.(dt);
    if (moving) animate(dt, t += dt);
    renderer.render(scene, view.camera);
    economy.frame(view.camera);
  });
  await step(100);
  document.querySelector('#loading').remove();
  const creatures = createCreatures({ scene, minutes: game.state.clock_minutes, onSpend: economy.refresh, getPotion: economy.potion, getBuildings: () => placement?.all() ?? [], isAway: id => missions?.away(id) });
  const sanctum = createSanctum({ minutes: game.state.clock_minutes, getBuildings: () => placement?.all() ?? [], getPotion: economy.potion, onSpend: economy.refresh });
  const missions = createMissions({ sanctum, minutes: game.state.clock_minutes, onSpend: economy.refresh, getCreatures: creatures.list, getPicture: creatures.picture, getFood: economy.food, getPotion: economy.potion });
  let elapsed = 0;
  view.onFrame = dt => { if (moving) creatures.frame(dt, elapsed += dt); };
  const attacks = createAttacks({ sanctum, minutes: game.state.clock_minutes, onSpend: economy.refresh, getPicture: creatures.picture });
  startClock(game.state.clock_minutes, (m, running) => { economy.tick(m, running); creatures.tick(m); missions.tick(m); sanctum.tick(m); attacks.tick(m, running); gameTime = m; ticking = running; heard = performance.now(); });
}

start().catch(err => {
  console.error(err);
  document.querySelector('#loading p').textContent = /webgl/i.test(err.message)
    ? 'This device could not start 3D graphics. Turn on hardware acceleration or try another browser.'
    : `The game could not start. Error: ${err.message}`;
});
