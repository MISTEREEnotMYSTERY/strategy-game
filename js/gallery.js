// Settings > Building guide. Pictures are drawn from the real game models, so they never go out of date.
import * as THREE from 'three';
import { BUILDINGS } from './buildings.js';
import { CELL, hallNeeded } from './grid.js';
import { makeModel } from './models.js';

const $ = s => document.querySelector(s);
const topLevel = type => type === 'wall' ? 7 : 6;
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

function show(type) {
  [...$('#guideTabs').children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.type === type)));
  try {
    $('#guideGrid').replaceChildren(...pictures(type).map((src, i) => {
      const card = document.createElement('figure'), img = new Image(), text = document.createElement('figcaption');
      img.src = src;
      img.alt = `${BUILDINGS[type].name} level ${i + 1}`;
      text.textContent = `Level ${i + 1}${i && type !== 'townhall' ? ` · Town Hall ${hallNeeded(type, i)}` : ''}`;
      card.append(img, text);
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
