// Multi-wall building and multi-building moves.
import { CELL, problem, centre, size, limitFor } from './grid.js';
import { call, toBuilding, newId } from './store.js';
import { toast } from './ui.js';

export function createBulk(ctx) {
  const $ = s => document.querySelector(s);
  let mode = null, moving = false, offset = null;
  const picks = new Map(); // key -> { b, ghost, plate }

  const shifted = b => offset ? { ...b, cx: b.cx + offset.x, cz: b.cz + offset.z } : b;
  const moveValid = () => {
    const others = ctx.list().filter(o => !picks.has(o.id));
    return !!offset && [...picks.values()].every(p => !problem(others, shifted(p.b)));
  };
  function drop(key) {
    const p = picks.get(key);
    ctx.scene.remove(p.plate);
    if (p.ghost) ctx.scene.remove(p.ghost);
    picks.delete(key);
  }
  function clear() {
    [...picks.keys()].forEach(drop);
    moving = false;
    offset = null;
  }
  function render() {
    $('#bulkbar').hidden = !mode;
    if (!mode) return;
    const n = picks.size, ok = $('#bulkOk');
    $('#bulkDone').textContent = mode === 'walls' ? 'Done' : 'Cancel';
    if (mode === 'walls') {
      const price = ctx.quote('wall', n || 1);
      $('#bulkMsg').textContent = n ? `${n} wall(s): ${price.text}` : `Tap each spot for a wall (${price.text} each). Tap again to undo.`;
      ok.textContent = `Build ${n}`;
      ok.disabled = !n || !price.ok;
    } else if (!moving) {
      $('#bulkMsg').textContent = 'Tap each building or wall you want to move.';
      ok.textContent = `Move ${n}`;
      ok.disabled = !n;
    } else {
      const valid = moveValid();
      $('#bulkMsg').textContent = !offset ? 'Now tap where the group should go.' : valid ? '✔ Good spot' : '✖ Blocked. Tap another spot.';
      ok.textContent = 'Confirm move';
      ok.disabled = !valid;
      const others = ctx.list().filter(o => !picks.has(o.id));
      for (const p of picks.values()) {
        const b = shifted(p.b);
        ctx.place(p.ghost, b);
        ctx.plate(p.plate, b, !offset ? 0xffd21f : problem(others, b) ? 0xe5383b : 0x35d04f);
      }
    }
  }
  function add(key, b, ghost) {
    const plate = ctx.newPlate();
    ctx.scene.add(plate);
    ctx.plate(plate, b, 0xffd21f);
    if (ghost) ctx.scene.add(ghost);
    picks.set(key, { b, plate, ghost });
  }
  function tapWall(point) {
    const cx = Math.floor(point.x / CELL), cz = Math.floor(point.z / CELL), key = `${cx},${cz}`;
    if (picks.has(key)) return drop(key);
    const b = { id: newId(), type: 'wall', rot: 0, cx, cz };
    const why = problem(ctx.list(), b);
    if (why) return toast(why);
    const built = ctx.list().filter(o => o.type === 'wall').length;
    if (built + picks.size >= limitFor(ctx.list(), 'wall')) return toast('Wall limit reached. Upgrade your Town Hall.');
    add(key, b, ctx.ghost(b));
    ctx.place(picks.get(key).ghost, b);
  }
  function tapMove(x, y, point) {
    if (!moving) {
      const id = ctx.pick(x, y), b = ctx.list().find(o => o.id === id);
      if (!b) return;
      return picks.has(id) ? drop(id) : add(id, b);
    }
    // Centre the group on the tapped spot.
    const boxes = [...picks.values()].map(({ b }) => ({ ...b, ...size(b.type, b.rot) }));
    const mid = (from, len) => (Math.min(...boxes.map(b => b[from])) + Math.max(...boxes.map(b => b[from] + b[len]))) / 2;
    offset = { x: Math.round(point.x / CELL - mid('cx', 'w')), z: Math.round(point.z / CELL - mid('cz', 'd')) };
  }
  async function confirm() {
    if (!mode || $('#bulkOk').disabled) return;
    if (mode === 'move' && !moving) {
      moving = true;
      for (const [id, p] of picks) {
        p.ghost = ctx.ghost(p.b);
        ctx.scene.add(p.ghost);
        ctx.hide(id);
      }
      return render();
    }
    const rows = [...picks.values()].map(p => shifted(p.b));
    const [name, args] = mode === 'walls' ? ['build_walls', 'p_walls'] : ['move_buildings', 'p_moves'];
    const done = await ctx.persist(
      async () => (await call(name, { [args]: rows.map(b => ({ id: b.id, x: b.cx, y: b.cz })) })).map(toBuilding),
      list => rows.every(r => list.some(b => b.id === r.id && b.cx === r.cx && b.cz === r.cz)));
    if (!done) { if (mode === 'move') stop(); else render(); return; }
    if (done.value) ctx.sync(done.value);
    clear();
    if (mode === 'move') stop(); else render(); // wall mode stays on for the next stretch
    ctx.onSpend();
  }
  function stop() {
    if (!mode) return;
    const hidden = moving ? [...picks.keys()] : [];
    clear();
    hidden.forEach(ctx.show);
    mode = null;
    ctx.grid(false);
    render();
  }
  $('#bulkOk').onclick = () => confirm();
  $('#bulkDone').onclick = stop;

  return {
    get active() { return !!mode; },
    start(next) { stop(); mode = next; ctx.grid(true); render(); },
    tap(x, y) {
      const point = ctx.aim(x, y);
      if (!point) return;
      if (mode === 'walls') tapWall(point); else tapMove(x, y, point);
      render();
    },
    confirm, stop
  };
}
