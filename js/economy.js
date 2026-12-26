// Shows server results. The database decides production, costs and when upgrades finish.
import * as THREE from 'three';
import { supabase } from './supabase.js';
import { call, loadGame, toBuilding } from './store.js';
import { centre, storageCap, maxLevel, hallNeeded } from './grid.js';
import { toast } from './ui.js';
import { askPotion } from './potion.js';
import { formatDuration } from './maths/time.js';

const $ = s => document.querySelector(s);
const ICONS = { gold: '🪙', wood: '🪵', stone: '🪨', food: '🌾' };
export function pending(b, rule, minutes) {
  if (b.status !== 'complete') return b.stored;
  const cycles = Math.floor(Math.max(0, minutes - b.from) / rule.interval_minutes);
  return Math.min(rule.capacity, b.stored + cycles * rule.amount);
}
const duration = seconds => seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;

export async function createEconomy({ state, update, getBuildings, getAll }) {
  let minutes = state.clock_minutes, at = performance.now(), running = false;
  let balance = state, selected = null, busy = false, finishing = false, retryAt = 0;
  const [prod, levels, defs] = await Promise.all(['production_levels', 'building_levels', 'building_definitions'].map(t => supabase.from(t).select('*')));
  if (prod.error || levels.error || defs.error) toast('Building details could not be loaded. Please refresh.');
  const find = (res, b) => res.data?.find(r => r.type === b.type && r.level === b.level);
  const ruleFor = b => find(prod, b), levelFor = b => find(levels, b);
  const defFor = type => defs.data?.find(d => d.type === type);
  // Cost and time shown before building. The database makes the real check.
  function quote(type, count = 1) {
    const def = defFor(type);
    if (!def) return { text: '', ok: false };
    const free = ['goldmine', 'lumber'].includes(type) && !getAll().some(b => b.type === type);
    const cost = free ? [] : Object.entries(def.build_cost).map(([k, v]) => [k, v * count]);
    const ok = cost.every(([k, v]) => balance[k] >= v);
    const price = cost.map(([k, v]) => `${v} ${ICONS[k]}`).join(' ') || 'Free';
    return { ok, text: `${price} · ⏱ ${duration(def.build_minutes)}${ok ? '' : ' (not enough resources)'}` };
  }
  const bubbles = new Map(), bars = new Map(), point = new THREE.Vector3();
  // Smooths the progress bar between heartbeats. Display only.
  const estimate = () => minutes + (running ? Math.min((performance.now() - at) / 1000, 10) : 0);
  function progress(b) {
    const total = (b.status === 'constructing' ? defFor(b.type)?.build_minutes : levelFor(b)?.upgrade_minutes) || 1;
    const left = Math.max(0, b.upgradeEnds - estimate());
    return { done: Math.min(1, 1 - left / total), text: left > 0 ? `${duration(Math.ceil(left))} left` : 'Finishing…' };
  }

  function showBalance(s) {
    balance = s;
    document.querySelector('#potion').textContent = formatDuration(s.time_potion || 0);
    ['gold', 'wood', 'stone', 'food'].forEach((k, i) => {
      const el = document.querySelectorAll('#resources b')[i], cap = storageCap(getAll());
      el.textContent = `${s[k]}/${cap}`;
      el.style.color = s[k] >= cap ? '#a51d20' : ''; // red when full
    });
  }
  function render() {
    showBalance(balance);
    $('#collectAll').disabled = busy || !getBuildings().some(b => ruleFor(b) && pending(b, ruleFor(b), minutes));
    const info = selected && levelFor(selected);
    $('#econ').hidden = !info;
    if (!info) return;
    const building = selected.status === 'constructing', upgrading = selected.status !== 'complete';
    const rule = ruleFor(selected);
    $('#stats').textContent = `❤️ HP ${info.hp}${info.dps ? ` · ⚔️ ${info.dps} damage per second` : ''}`;
    $('#pStatus').textContent = building ? 'Under construction' : upgrading ? `Upgrading to level ${selected.level + 1}` : 'Built';
    $('#pProd').textContent = rule ? `${rule.amount} ${rule.resource} every ${rule.interval_minutes} game minutes` : 'Nothing';
    $('#ready').hidden = $('#collect').hidden = !rule || building;
    $('#cancelUp').hidden = building;
    if (rule) {
      const ready = pending(selected, rule, minutes);
      const full = balance[rule.resource] >= storageCap(getAll());
      $('#ready').textContent = `Ready: ${ready} / ${rule.capacity}${full ? ' (your storage is full: upgrade the Town Hall)' : ''}`;
      $('#collect').disabled = busy || !ready || full;
    }
    const cost = info.upgrade_cost;
    const short = cost && Object.entries(cost).some(([k, v]) => balance[k] < v);
    $('#upgrading').hidden = !upgrading;
    $('#potionBtn').disabled = busy || !balance.time_potion;
    $('#upgrade').hidden = upgrading;
    const locked = cost && selected.level >= maxLevel(getAll(), selected.type);
    $('#upgrade').disabled = busy || !cost || short || locked;
    $('#upgrade').textContent = !cost ? 'Top level' : locked ? `Needs Town Hall ${hallNeeded(selected.type, selected.level)}` : 'Upgrade';
    // One resource per line. A number is red when there is not enough of it.
    $('#cost').innerHTML = cost && !upgrading
      ? ['Upgrade:',
         ...Object.entries(cost).map(([k, v]) => `<span${balance[k] < v ? ' class="short"' : ''}>${v}</span> ${ICONS[k]}`),
         `⏱ ${duration(info.upgrade_minutes)}`].join('<br>')
      : '';
  }
  function apply(reply) {
    showBalance(reply.state);
    document.body.classList.remove('busy');
    (reply.buildings || [reply.building]).map(toBuilding).forEach(update);
  }
  async function act(request, done) {
    if (busy) return;
    busy = true;
    document.body.classList.add('busy');
    render();
    try {
      const reply = await request();
      apply(reply);
      toast(done(reply));
    } catch (e) {
      try {
        const game = await loadGame();
        showBalance(game.state);
        document.body.classList.remove('busy');
        game.buildings.forEach(update);
        toast(`${e.message} Check your totals before trying again.`);
      } catch { toast('Could not confirm that action. Check your internet, then refresh.'); }
    } finally {
      busy = false;
      document.body.classList.remove('busy');
      render();
    }
  }
  const one = (b, action) => b && act(
    () => call('economy', { p_id: b.id, p_action: action, p_level: b.level }),
    reply => action !== 'collect' ? 'Upgrade started!' : reply.collected ? `Collected ${reply.collected}.` : 'Storage is full. Upgrade your Town Hall.');

  async function finish() {
    if (finishing || busy || performance.now() < retryAt) return;
    if (!getBuildings().some(b => b.status !== 'complete' && b.upgradeEnds <= minutes)) return;
    finishing = true;
    retryAt = performance.now() + 5000;
    try { apply(await call('finish_upgrades')); toast('Work complete!'); }
    catch { /* tried again shortly */ }
    finishing = false;
    render();
  }

  function marker(map, id, create) {
    let el = map.get(id);
    if (!el) { el = create(); $('#callouts').append(el); map.set(id, el); }
    return el;
  }
  // Bubbles and progress bars that float above buildings.
  function frame(camera) {
    const keep = new Set();
    const move = (el, b, dx, dy) => {
      const c = centre(b);
      point.set(c.x, 7, c.z).project(camera);
      el.style.transform = `translate(${(point.x + 1) / 2 * innerWidth - dx}px, ${(1 - point.y) / 2 * innerHeight - dy}px)`;
      keep.add(el);
    };
    for (const b of getBuildings()) {
      if (b.status !== 'complete') {
        const el = marker(bars, b.id, () => Object.assign(document.createElement('progress'), { max: 1 }));
        el.value = progress(b).done;
        move(el, b, 35, 20);
        continue;
      }
      const rule = ruleFor(b);
      if (!rule || pending(b, rule, minutes) < rule.capacity / 4) continue;
      const el = marker(bubbles, b.id, () => {
        const button = document.createElement('button');
        button.textContent = ICONS[rule.resource];
        button.setAttribute('aria-label', `Collect ${rule.resource}`);
        button.onclick = () => one(getBuildings().find(o => o.id === b.id), 'collect');
        return button;
      });
      move(el, b, 23, 46);
    }
    for (const map of [bubbles, bars])
      for (const [id, el] of map) if (!keep.has(el)) { el.remove(); map.delete(id); }
    if (selected && selected.status !== 'complete') {
      const p = progress(selected);
      $('#upBar').value = p.done;
      $('#upText').textContent = p.text;
    }
    finish();
  }

  $('#cancelUp').onclick = () => {
    const b = selected;
    if (b && confirm('Cancel this upgrade? You get 80% of the resources back.'))
      act(() => call('cancel_upgrade', { p_id: b.id }),
        reply => reply.cancelled ? 'Upgrade cancelled. 80% returned.' : 'That upgrade had already finished.');
  };
  $('#potionBtn').onclick = () => {
    const b = selected;
    if (b) askPotion(balance.time_potion, Math.max(0, b.upgradeEnds - estimate())).then(amount => amount &&
      act(() => call('use_potion', { p_kind: 'building', p_id: b.id, p_minutes: amount }), reply => `Used ${formatDuration(reply.used)} of potion.`));
  };
  $('#collect').onclick = () => one(selected, 'collect');
  $('#upgrade').onclick = () => one(selected, 'upgrade');
  $('#collectAll').onclick = () => act(() => call('collect_all'), reply => `Collected ${reply.collected} resources. Anything over your storage limit stays in the buildings.`);
  showBalance(state);
  return {
    frame,
    quote,
    potion: () => balance.time_potion || 0,
    food: () => balance.food,
    // Total price and longest time for upgrading several walls together.
    upgradeQuote(walls) {
      const total = {};
      let time = 0;
      for (const wall of walls) {
        const info = levelFor(wall);
        time = Math.max(time, info?.upgrade_minutes || 0);
        for (const [k, v] of Object.entries(info?.upgrade_cost || {})) total[k] = (total[k] || 0) + v;
      }
      const ok = Object.entries(total).every(([k, v]) => balance[k] >= v);
      const price = Object.entries(total).map(([k, v]) => `${v} ${ICONS[k]}`).join(' ');
      return { ok, text: `${price} · ⏱ ${duration(time)}${ok ? '' : ' (not enough resources)'}` };
    },
    async refresh() {
      try { showBalance((await loadGame()).state); render(); }
      catch { toast('Totals could not be updated. Please refresh.'); }
    },
    select(b) { selected = b; render(); },
    tick(m, isRunning = running) { minutes = m; running = isRunning; at = performance.now(); render(); }
  };
}
