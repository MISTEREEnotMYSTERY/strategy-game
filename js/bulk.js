// Multi-wall building, and drag-to-move for any number of buildings.
import { CELL, problem, centre, originAt, limitFor, maxLevel } from './grid.js';
import { call, toBuilding, newId } from './store.js';
import { toast } from './ui.js';

// Darkens a model so it stands out. Materials are shared, so work on copies.
export function shade(mesh, on) {
  mesh?.traverse(o => {
    if (!o.isMesh || on === !!o.userData.normal) return;
    if (on) {
      o.userData.normal = o.material;
      o.material = o.material.clone();
      o.material.color.multiplyScalar(0.35);
    } else {
      o.material.dispose();
      o.material = o.userData.normal;
      delete o.userData.normal;
    }
  });
}

export function createBulk(ctx) {
  const $ = s => document.querySelector(s);
  let mode = null, held = null;
  // walls mode: cell -> new wall. move mode: id -> building at its new position.
  const picks = new Map();

  const layout = () => ctx.list().map(b => picks.get(b.id)?.b ?? b);
  const valid = () => { const all = layout(); return [...picks.values()].every(p => !problem(all, p.b)); };

  function drop(key, restore = true) {
    const p = picks.get(key);
    ctx.scene.remove(p.plate);
    if (p.ghost) ctx.scene.remove(p.ghost);
    if (mode === 'move') {
      const original = ctx.list().find(b => b.id === key), mesh = ctx.mesh(key);
      shade(mesh, false);
      if (restore && original && mesh) ctx.place(mesh, original);
    }
    if (mode === 'upgrade') shade(ctx.mesh(key), false);
    picks.delete(key);
  }
  const clear = restore => { held = null; [...picks.keys()].forEach(key => drop(key, restore)); ctx.redraw(); };

  function render() {
    $('#bulkbar').hidden = !mode;
    if (!mode) return;
    const n = picks.size, ok = $('#bulkOk');
    $('#bulkDone').textContent = mode === 'walls' ? 'Done' : 'Cancel';
    $('#bulkAll').hidden = mode !== 'upgrade';
    if (mode === 'upgrade') {
      const price = n && ctx.upgradeQuote([...picks.values()].map(p => p.b));
      $('#bulkMsg').textContent = n ? `${n} wall(s): ${price.text}` : 'Tap the walls to upgrade.';
      ok.textContent = `Upgrade ${n}`;
      ok.disabled = !n || !price.ok;
    } else if (mode === 'walls') {
      const price = ctx.quote('wall', n || 1);
      $('#bulkMsg').textContent = n ? `${n} wall(s): ${price.text}` : `Tap each spot for a wall (${price.text} each). Tap again to undo.`;
      ok.textContent = `Build ${n}`;
      ok.disabled = !n || !price.ok;
    } else {
      const good = valid(), all = layout();
      $('#bulkMsg').textContent = !n ? 'Drag buildings to new spots.' : good ? `✔ ${n} moved. Drag more or confirm.` : '✖ Red buildings are blocked. Drag them elsewhere.';
      ok.textContent = 'Confirm';
      ok.disabled = !n || !good;
      for (const p of picks.values()) ctx.plate(p.plate, p.b, problem(all, p.b) ? 0xe5383b : 0x35d04f);
    }
  }
  function addPlate(b) {
    const plate = ctx.newPlate();
    ctx.scene.add(plate);
    ctx.plate(plate, b, 0xffd21f);
    return plate;
  }
  function tapWall(point) {
    const cx = Math.floor(point.x / CELL), cz = Math.floor(point.z / CELL), key = `${cx},${cz}`;
    if (picks.has(key)) return drop(key);
    const b = { id: newId(), type: 'wall', rot: 0, cx, cz };
    const why = problem(ctx.list(), b);
    if (why) return toast(why);
    const built = ctx.list().filter(o => o.type === 'wall').length;
    if (built + picks.size >= limitFor(ctx.list(), 'wall')) return toast('Wall limit reached. Upgrade your Town Hall.');
    const ghost = ctx.ghost(b);
    ctx.place(ghost, b);
    ctx.scene.add(ghost);
    picks.set(key, { b, ghost, plate: addPlate(b) });
  }
  const canUpgrade = b => b.type === 'wall' && b.status === 'complete' && b.level < maxLevel(ctx.list(), 'wall');
  function select(b) {
    shade(ctx.mesh(b.id), true);
    picks.set(b.id, { b: { ...b }, plate: addPlate(b) });
  }
  function tapUpgrade(x, y) {
    const id = ctx.pick(x, y), b = ctx.list().find(o => o.id === id);
    if (b?.type !== 'wall') return;
    if (picks.has(id)) return drop(id);
    if (!canUpgrade(b)) return toast(b.status !== 'complete' ? 'That wall is still being worked on.' : 'That wall is at the highest level your Town Hall allows.');
    select(b);
  }
  // Pressing on a building picks it up. Pressing elsewhere still pans the map.
  function grab(x, y) {
    if (mode !== 'move') return false;
    const id = ctx.pick(x, y), b = layout().find(o => o.id === id);
    const point = b && ctx.aim(x, y);
    if (!point) return false;
    const c = centre(b);
    held = { id, dx: point.x - c.x, dz: point.z - c.z };
    if (!picks.has(id)) picks.set(id, { b: { ...b }, plate: addPlate(b) });
    shade(ctx.mesh(id), true);
    render();
    return true;
  }
  function drag(x, y) {
    const p = held && picks.get(held.id), point = p && ctx.aim(x, y);
    if (!point) return;
    const next = originAt(point.x - held.dx, point.z - held.dz, p.b.type, p.b.rot);
    if (next.cx === p.b.cx && next.cz === p.b.cz) return;
    Object.assign(p.b, next);
    ctx.place(ctx.mesh(held.id), p.b);
    ctx.redraw();
    render();
  }
  async function confirm() {
    if (!mode || $('#bulkOk').disabled) return;
    held = null;
    // Buildings dragged back to where they started need no saving.
    const rows = [...picks.values()].map(p => p.b)
      .filter(r => mode !== 'move' || !ctx.list().some(b => b.id === r.id && b.cx === r.cx && b.cz === r.cz));
    if (!rows.length) return stop();
    const up = mode === 'upgrade';
    const [name, arg] = up ? ['upgrade_walls', 'p_walls'] : mode === 'walls' ? ['build_walls', 'p_walls'] : ['move_buildings', 'p_moves'];
    const done = await ctx.persist(
      async () => (await call(name, { [arg]: rows.map(b => up ? { id: b.id, level: b.level } : { id: b.id, x: b.cx, y: b.cz }) })).map(toBuilding),
      list => rows.every(r => list.some(b => b.id === r.id && (up ? b.status === 'upgrading' || b.level > r.level : b.cx === r.cx && b.cz === r.cz))));
    if (!done) return mode === 'walls' ? render() : stop();
    clear(false);
    if (done.value) ctx.sync(done.value);
    if (mode === 'walls') render(); else stop(); // wall building stays on
    ctx.onSpend();
  }
  function stop() {
    if (!mode) return;
    clear(true);
    mode = null;
    ctx.grid(false);
    render();
  }
  $('#bulkOk').onclick = () => confirm();
  $('#bulkDone').onclick = stop;
  $('#bulkAll').onclick = () => {
    ctx.list().filter(b => canUpgrade(b) && !picks.has(b.id)).forEach(select);
    if (!picks.size) toast('No walls can be upgraded right now.');
    render();
  };

  return {
    get active() { return !!mode; },
    start(next) { stop(); mode = next; ctx.grid(true); render(); },
    tap(x, y) {
      held = null;
      if (mode === 'upgrade') { tapUpgrade(x, y); return render(); }
      if (mode !== 'walls') return;
      const point = ctx.aim(x, y);
      if (point) tapWall(point);
      render();
    },
    grab, drag, confirm, stop
  };
}
