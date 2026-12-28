// Settings > Building guide. Pictures are drawn from the real game models, so they never go out of date.
import * as THREE from 'three';
import { BUILDINGS } from './buildings.js';
import { CELL, hallNeeded, towerRange, storageCap, limitFor, creatureLimit, maxLevel } from './grid.js';
import { supabase } from './supabase.js';
import { formatDuration } from './maths/time.js';
import { makeModel } from './models.js';

const $ = s => document.querySelector(s);
const topLevel = type => ({ wall: 7, sanctum: 3 })[type] || 6;
const cache = {};

function pictures(type) {
  if (cache[type]) return cache[type];
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(280, 280);
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffe4b0, 2.2);
  sun.position.set(-4, 7, 3);
  scene.add(new THREE.HemisphereLight(0xdff3ff, 0x5b7a35, 1.8), sun);
  const { w, d } = BUILDINGS[type];
  const model = level => makeModel(type, w * CELL, d * CELL, level);
  // Frame on the biggest level, so growth between levels is visible.
  const bounds = new THREE.Box3().setFromObject(model(topLevel(type)));
  const middle = bounds.getCenter(new THREE.Vector3()), r = bounds.getSize(new THREE.Vector3()).length() * 0.45;
  const camera = new THREE.OrthographicCamera(-r, r, r, -r, 0.1, 200);
  camera.position.copy(middle).add(new THREE.Vector3(40, 33, 40));
  camera.lookAt(middle);
  cache[type] = Array.from({ length: topLevel(type) }, (_, i) => {
    const building = model(i + 1);
    scene.add(building);
    renderer.render(scene, camera);
    scene.remove(building);
    return renderer.domElement.toDataURL();
  });
  renderer.dispose();
  renderer.forceContextLoss(); // browsers limit how many 3D contexts can exist
  return cache[type];
}

const ICONS = { gold: '🪙', wood: '🪵', stone: '🪨', food: '🌾' };
let rules; // balance tables, loaded once from the database
const loadRules = () => rules ||= Promise.all(['building_levels', 'production_levels', 'building_definitions']
  .map(async table => { const { data, error } = await supabase.from(table).select('*'); if (error) throw error; return data; }))
  .catch(error => { rules = null; throw error; });
const price = cost => Object.entries(cost || {}).map(([k, v]) => `${v} ${ICONS[k]}`).join(' ') || 'Free';

async function details(type, level, src) {
  const lines = [];
  try {
    const [levels, production, definitions] = await loadRules();
    const find = (rows, l) => rows.find(r => r.type === type && r.level === l);
    const now = find(levels, level), made = find(production, level), def = definitions.find(d => d.type === type);
    if (now) lines.push(['❤️ HP', now.hp]);
    if (type === 'tower') lines.push(['⚔️ Damage per second', now?.dps], ['🎯 Range', `${towerRange(level) / CELL} grid squares`]);
    if (made) lines.push(['📦 Produces', `${made.amount} ${ICONS[made.resource]} every ${made.interval_minutes} game min`],
      ['Holds up to', `${made.capacity} ${ICONS[made.resource]}`]);
    if (type === 'townhall') {
      const hall = [{ type, level }];
      lines.push(['Storage per resource', storageCap(hall)], ['Of each building type', limitFor(hall, 'farm')],
        ['Walls', limitFor(hall, 'wall')], ['Creatures', creatureLimit(hall)],
        ['Highest building level', maxLevel(hall, 'farm')], ['Highest wall level', maxLevel(hall, 'wall')]);
    }
    const before = find(levels, level - 1);
    if (level === 1 && def) lines.push(['Build cost', price(def.build_cost)], ['Build time', formatDuration(def.build_minutes)]);
    else if (before) lines.push(['Upgrade cost', price(before.upgrade_cost)], ['Upgrade time', formatDuration(before.upgrade_minutes)]);
    if (level > 1 && type !== 'townhall') lines.push(['Needs', `Town Hall ${hallNeeded(type, level - 1)}`]);
  } catch {
    lines.push(['Details', 'Could not be loaded. Check your internet and try again.']);
  }
  $('#infoTitle').textContent = `${BUILDINGS[type].name} · Level ${level}`;
  $('#infoImage').src = src;
  $('#infoList').replaceChildren(...lines.flatMap(([name, value]) => [['dt', name], ['dd', value]]
    .map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text }))));
  if (!$('#guideInfo').open) $('#guideInfo').showModal();
}

function show(type) {
  [...$('#guideTabs').children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === type)));
  try {
    $('#guideGrid').replaceChildren(...pictures(type).map((src, i) => {
      const card = document.createElement('figure'), img = new Image(), text = document.createElement('figcaption');
      img.src = src;
      img.alt = `${BUILDINGS[type].name} level ${i + 1}`;
      text.textContent = `Level ${i + 1}${type === 'sanctum' ? ` · Town Hall ${i + 4}` : i && type !== 'townhall' ? ` · Town Hall ${hallNeeded(type, i)}` : ''}`;
      const open = document.createElement('button');
      open.type = 'button';
      open.setAttribute('aria-label', `${BUILDINGS[type].name} level ${i + 1} details`);
      open.onclick = () => details(type, i + 1, src);
      open.append(img, text);
      card.append(open);
      return card;
    }));
  } catch {
    $('#guideGrid').textContent = 'Pictures could not be drawn on this device.';
  }
}

for (const [type, def] of Object.entries(BUILDINGS)) {
  const b = document.createElement('button');
  b.dataset.type = type;
  b.textContent = `${def.icon} ${def.name}`;
  b.onclick = () => show(type);
  $('#guideTabs').append(b);
}
$('#guideBtn').onclick = () => { $('#settings').close(); $('#guide').showModal(); show('townhall'); };
