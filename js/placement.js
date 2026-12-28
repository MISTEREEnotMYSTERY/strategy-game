import * as THREE from 'three';
import { BUILDINGS } from './buildings.js';
import { CELL, PLOT, isLand, size, centre, originAt, problem, limitFor, towerRange, glowRadius } from './grid.js';
import { makeModel } from './models.js';
import { makeGlow } from './daylight.js';
import { createBulk, shade } from './bulk.js';
import { loadGame, saveBuilding, removeBuilding, newId } from './store.js';
import { toast } from './ui.js';

export function createPlacement({ scene, camera, onChange, onState, onSpend, getQuote, getUpgradeQuote, buildings }) {
  let list = [], busy = false, selected = null, draft = null, pinned = false, ghost = null;
  const meshes = new Map();
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), point = new THREE.Vector3();

  // Buildable land and its grid lines
  const lines = [], tiles = [];
  for (let cx = PLOT.x0; cx < PLOT.x1; cx++) for (let cz = PLOT.z0; cz < PLOT.z1; cz++) {
    if (!isLand(cx, cz)) continue;
    const x = cx * CELL, z = cz * CELL, a = x + CELL, b = z + CELL;
    tiles.push([x + 1, z + 1]);
    lines.push(x,0,z, a,0,z, a,0,z, a,0,b, a,0,b, x,0,b, x,0,b, x,0,z);
  }
  const flat = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const land = new THREE.InstancedMesh(flat(CELL, CELL), new THREE.MeshLambertMaterial({ color: 0x9bd65c }), tiles.length);
  tiles.forEach(([x, z], i) => land.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0.08, z)));
  land.receiveShadow = true;
  const gridGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const grid = new THREE.LineSegments(gridGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
  grid.position.y = 0.12;
  grid.visible = false;
  const marker = new THREE.Mesh(flat(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }));
  marker.visible = false;
  scene.add(land, grid, marker);

  // Green circle showing how far a Defence Tower can shoot.
  const reach = new THREE.Group();
  const tint = opacity => new THREE.MeshBasicMaterial({ color: 0x1fbf3a, transparent: true, opacity, depthWrite: false });
  reach.add(new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), tint(0.22)),
    new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 64).rotateX(-Math.PI / 2), tint(0.8)));
  reach.visible = false;
  scene.add(reach);

  function mark(b, color) {
    const s = size(b.type, b.rot), c = centre(b);
    marker.scale.set(s.w * CELL, 1, s.d * CELL);
    marker.position.set(c.x, 0.3, c.z);
    marker.material.color.set(color);
    marker.visible = true;
  }
  function place(mesh, b) {
    const c = centre(b);
    mesh.position.set(c.x, 0, c.z);
    mesh.rotation.y = b.rot * Math.PI / 2;
  }
  const model = ({ type, level, status }) => makeModel(type, BUILDINGS[type].w * CELL, BUILDINGS[type].d * CELL, level, status);

  function refresh() {
    const current = draft || list.find(b => b.id === selected);
    const issue = draft ? problem(list, draft) : '';
    grid.visible = !!draft;
    meshes.forEach((mesh, id) => shade(mesh, !draft && id === selected && current?.type === 'wall'));
    marker.visible = false;
    reach.visible = current?.type === 'tower';
    if (reach.visible) {
      const c = centre(current), r = towerRange(current.level);
      reach.scale.set(r, 1, r);
      reach.position.set(c.x, 0.34, c.z);
    }
    if (draft) { place(ghost, draft); mark(draft, issue ? 0xe5383b : 0x35d04f); }
    else if (current) mark(current, 0xffd21f);
    onState({ draft, selected: draft ? null : current, issue });
  }
  const status = text => document.querySelector('#saveState').textContent = text;
  function drop(id) {
    scene.remove(meshes.get(id));
    meshes.delete(id);
  }
  // Redraw from a list of saved records.
  function sync(rows) {
    [...meshes.keys()].forEach(drop);
    list = rows.filter(b => BUILDINGS[b.type]);
    list.forEach(put);
    if (draft && meshes.has(draft.id)) meshes.get(draft.id).visible = false;
    if (!list.some(b => b.id === selected)) selected = null;
    onChange();
  }
  // Nothing is shown as changed until the database confirms it.
  async function persist(action, saved) {
    busy = true;
    document.body.classList.add('busy');
    status('⏳ Saving…');
    try {
      const value = await action();
      status('✔ Saved');
      return { value };
    } catch (error) {
      try { // The reply may have been lost, so check what the database really holds.
        sync((await loadGame()).buildings);
        if (saved(list)) { status('✔ Saved'); return { value: list.find(b => b.id === draft?.id) }; }
        status('⚠ Not saved');
        toast(`Not saved. ${error.message} Please try again.`);
      } catch {
        status('⚠ Save not confirmed');
        toast('Could not confirm the save. Check your internet, then refresh.');
      }
      return null;
    } finally {
      busy = false;
      document.body.classList.remove('busy');
    }
  }
  const same = (a, b) => a && a.cx === b.cx && a.cz === b.cz && a.rot === b.rot;
  function put(b) {
    const mesh = model(b);
    if (glowRadius(b.type, b.level)) mesh.add(makeGlow(glowRadius(b.type, b.level)));
    mesh.userData.id = b.id;
    place(mesh, b);
    scene.add(mesh);
    meshes.set(b.id, mesh);
  }
  function endDraft() {
    if (!draft) return;
    scene.remove(ghost);
    ghost.traverse(o => o.material?.dispose()); // ghost materials are private copies
    const old = meshes.get(draft.id);
    if (old) old.visible = true;
    draft = ghost = null;
  }
  function seeThrough(b) {
    const ghost = model(b);
    ghost.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      Object.assign(o.material, { transparent: true, opacity: 0.55, depthWrite: false });
      o.castShadow = false;
    });
    return ghost;
  }
  function startDraft(b, at) {
    endDraft();
    draft = { ...b };
    pinned = !!at;
    ghost = seeThrough(b);
    scene.add(ghost);
    refresh();
  }
  function aim(x, y) {
    ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
    return ray.ray.intersectPlane(ground, point);
  }
  function pick(x, y) {
    aim(x, y);
    let hit = ray.intersectObjects([...meshes.values()], true)[0]?.object;
    while (hit && !hit.userData.id) hit = hit.parent;
    return hit?.userData.id ?? null;
  }
  function moveDraft(x, y) {
    if (!aim(x, y)) return;
    Object.assign(draft, originAt(point.x, point.z, draft.type, draft.rot));
    refresh();
  }

  const api = {
    start(type) {
      if (list.filter(b => b.type === type).length >= limitFor(list, type)) {
        toast(type === 'townhall' ? 'You can only build one Town Hall.' : 'Limit reached. Upgrade your Town Hall to build more.');
        return;
      }
      selected = null;
      aim(innerWidth / 2, innerHeight / 2);
      // Begin at the free spot nearest the middle of the screen.
      let best = null, dist = Infinity;
      for (let cx = PLOT.x0; cx < PLOT.x1; cx++) for (let cz = PLOT.z0; cz < PLOT.z1; cz++) {
        const b = { type, rot: 0, cx, cz };
        const c = centre(b), dd = Math.hypot(c.x - point.x, c.z - point.z);
        if (dd < dist && !problem(list, b)) { best = b; dist = dd; }
      }
      startDraft(best || { type, rot: 0, ...originAt(point.x, point.z, type, 0) });
    },
    move() {
      const b = list.find(o => o.id === selected);
      if (!b) return;
      meshes.get(b.id).visible = false;
      startDraft(b, true);
    },
    async confirm() {
      if (!draft || problem(list, draft)) return;
      draft.id ??= newId(); // kept for retries, so no duplicates
      const wanted = { ...draft };
      const done = await persist(() => saveBuilding(wanted), rows => same(rows.find(b => b.id === wanted.id), wanted));
      if (done) {
        const b = done.value;
        drop(b.id);
        list = [...list.filter(o => o.id !== b.id), b];
        endDraft();
        put(b);
        selected = b.id;
        onChange();
        onSpend();
      }
      refresh();
    },
    cancel() { endDraft(); selected = null; refresh(); },
    rotate() {
      const b = draft || list.find(o => o.id === selected);
      if (!b) return true;
      const c = centre(b), rot = (b.rot + 1) % 4;
      const next = { ...b, rot, ...originAt(c.x, c.z, b.type, rot) };
      if (draft) draft = next;
      else {
        if (problem(list, next)) return false;
        persist(() => saveBuilding(next), rows => same(rows.find(o => o.id === next.id), next)).then(done => {
          if (done) sync(list.map(o => o.id === next.id ? { ...o, ...next } : o));
          refresh();
        });
        return true;
      }
      refresh();
      return true;
    },
    async remove(id) {
      const done = await persist(() => removeBuilding(id), rows => !rows.some(b => b.id === id));
      if (done) {
        sync(list.filter(b => b.id !== id));
        selected = null;
        onSpend();
      }
      refresh();
    },
    update(record) {
      const b = list.find(o => o.id === record.id);
      if (b) {
        const upgraded = b.level !== record.level || b.status !== record.status;
        Object.assign(b, record);
        if (upgraded) { drop(b.id); put(b); onChange(); } // show the new look
        if (draft?.id === b.id) meshes.get(b.id).visible = false;
      }
      refresh();
    },
    // Input from the camera: these only fire when the gesture is not a pan.
    tap(x, y) {
      if (draft) { pinned = true; moveDraft(x, y); return; }
      selected = pick(x, y);
      refresh();
    },
    hover(x, y) { if (draft && !pinned) moveDraft(x, y); },
    grab(x, y) {
      if (!draft) return false;
      aim(x, y);
      return ray.intersectObject(ghost, true).length > 0;
    },
    drag(x, y) { pinned = true; moveDraft(x, y); }
  };

  sync(buildings);
  const bulk = createBulk({
    scene, place, pick, aim, persist, sync, onSpend, quote: getQuote, upgradeQuote: getUpgradeQuote, ghost: seeThrough,
    list: () => list,
    grid: on => grid.visible = on,
    mesh: id => meshes.get(id),
    redraw: onChange, // shadows
    newPlate: () => new THREE.Mesh(flat(1, 1), marker.material.clone()),
    plate(plate, b, color) {
      const s = size(b.type, b.rot), c = centre(b);
      plate.scale.set(s.w * CELL, 1, s.d * CELL);
      plate.position.set(c.x, 0.3, c.z);
      plate.material.color.set(color);
    }
  });
  // While bulk mode is on, map input goes to it.
  const wrap = (name, fn) => { const normal = api[name]; api[name] = (...args) => bulk.active ? fn(...args) : normal(...args); };
  wrap('tap', (x, y) => bulk.tap(x, y));
  wrap('confirm', () => bulk.confirm());
  wrap('cancel', () => bulk.stop());
  wrap('hover', () => {});
  wrap('grab', (x, y) => bulk.grab(x, y));
  wrap('drag', (x, y) => bulk.drag(x, y));
  wrap('rotate', () => true);
  const startSingle = api.start;
  api.start = type => { bulk.stop(); if (type !== 'wall') return startSingle(type); api.cancel(); bulk.start('walls'); };
  api.multiMove = () => { bulk.stop(); api.cancel(); bulk.start('move'); };
  api.multiUpgrade = () => { bulk.stop(); api.cancel(); bulk.start('upgrade'); };
  // Ignore all building input while a save is in progress.
  for (const [name, fn] of Object.entries(api))
    api[name] = (...args) => busy ? name === 'rotate' : fn(...args);
  api.buildings = () => draft || bulk.active ? [] : list; // bubbles hide while placing
  api.count = type => ({ used: list.filter(b => b.type === type).length, max: limitFor(list, type) });
  api.all = () => list;
  return api;
}
