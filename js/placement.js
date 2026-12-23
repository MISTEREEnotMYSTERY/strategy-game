import * as THREE from 'three';
import { BUILDINGS } from './buildings.js';
import { CELL, PLOT, isLand, size, centre, originAt, problem } from './grid.js';
import { makeModel } from './models.js';

const KEY = `kv-layout-${document.documentElement.dataset.user}`; // separate per account

export function createPlacement({ scene, camera, onChange, onState }) {
  let list = [], nextId = 1, selected = null, draft = null, pinned = false, ghost = null;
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
  const model = type => makeModel(type, BUILDINGS[type].w * CELL, BUILDINGS[type].d * CELL);

  function refresh() {
    const current = draft || list.find(b => b.id === selected);
    const issue = draft ? problem(list, draft) : '';
    grid.visible = !!draft;
    marker.visible = false;
    if (draft) { place(ghost, draft); mark(draft, issue ? 0xe5383b : 0x35d04f); }
    else if (current) mark(current, 0xffd21f);
    onState({ draft, selected: draft ? null : current, issue });
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* keeps working in memory */ }
    onChange();
  }
  function put(b) {
    const mesh = model(b.type);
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
  function startDraft(b, at) {
    endDraft();
    draft = { ...b };
    pinned = !!at;
    ghost = model(b.type);
    ghost.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      Object.assign(o.material, { transparent: true, opacity: 0.55, depthWrite: false });
      o.castShadow = false;
    });
    scene.add(ghost);
    refresh();
  }
  function aim(x, y) {
    ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
    return ray.ray.intersectPlane(ground, point);
  }
  function moveDraft(x, y) {
    if (!aim(x, y)) return;
    Object.assign(draft, originAt(point.x, point.z, draft.type, draft.rot));
    refresh();
  }

  const api = {
    start(type) {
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
    confirm() {
      if (!draft || problem(list, draft)) return;
      const b = { ...draft, id: draft.id ?? nextId++ };
      const i = list.findIndex(o => o.id === b.id);
      if (i < 0) { list.push(b); put(b); } else { list[i] = b; place(meshes.get(b.id), b); }
      endDraft();
      selected = b.id;
      save(); refresh();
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
        Object.assign(b, next);
        place(meshes.get(b.id), b);
        save();
      }
      refresh();
      return true;
    },
    remove(id) {
      scene.remove(meshes.get(id));
      meshes.delete(id);
      list = list.filter(b => b.id !== id);
      selected = null;
      save(); refresh();
    },
    // Input from the camera: these only fire when the gesture is not a pan.
    tap(x, y) {
      if (draft) { pinned = true; moveDraft(x, y); return; }
      aim(x, y);
      let hit = ray.intersectObjects([...meshes.values()], true)[0]?.object;
      while (hit && !hit.userData.id) hit = hit.parent;
      selected = hit?.userData.id ?? null;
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

  try {
    for (const b of JSON.parse(localStorage.getItem(KEY)) || []) {
      if (!BUILDINGS[b.type] || problem(list, b)) continue;
      list.push(b); put(b);
      nextId = Math.max(nextId, b.id + 1);
    }
  } catch { /* no saved layout */ }
  return api;
}
