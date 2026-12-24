// Shows server results. Amounts are previews from the server-confirmed clock only.
import * as THREE from 'three';
import { supabase } from './supabase.js';
import { call, loadGame, toBuilding } from './store.js';
import { centre } from './grid.js';
import { toast } from './ui.js';

const $ = s => document.querySelector(s);
const ICONS = { gold: '🪙', wood: '🪵', stone: '🪨', food: '🌾' }; // same as the top bar
export function pending(b, rule, minutes) {
  const cycles = Math.floor(Math.max(0, minutes - b.from) / rule.interval_minutes);
  return Math.min(rule.capacity, b.stored + cycles * rule.amount);
}

export async function createEconomy({ state, update, getBuildings }) {
  let minutes = state.clock_minutes, balance = state, selected = null, busy = false;
  const { data, error } = await supabase.from('production_levels').select('*');
  if (error) toast('Production details could not be loaded. Please refresh.');
  const ruleFor = b => data?.find(r => r.type === b.type && r.level === b.level);
  const bubbles = new Map(), point = new THREE.Vector3();

  function showBalance(s) {
    balance = s;
    ['gold', 'wood', 'stone', 'food'].forEach((k, i) => document.querySelectorAll('#resources b')[i].textContent = s[k]);
  }
  function render() {
    $('#collectAll').disabled = busy || !getBuildings().some(b => ruleFor(b) && pending(b, ruleFor(b), minutes));
    const rule = selected && ruleFor(selected);
    $('#econ').hidden = !rule;
    if (!rule) return;
    const ready = pending(selected, rule, minutes);
    $('#pProd').textContent = `${rule.amount} ${rule.resource} every ${rule.interval_minutes} game minutes`;
    $('#ready').textContent = `Ready: ${ready} / ${rule.capacity}${ready >= rule.capacity ? ' (full)' : ''}`;
    $('#collect').disabled = busy || !ready;
    const cost = rule.upgrade_cost;
    const short = cost && Object.entries(cost).some(([k, v]) => balance[k] < v);
    $('#upgrade').disabled = busy || !cost || short;
    $('#upgrade').textContent = cost ? 'Upgrade' : 'Top level';
    $('#cost').textContent = cost
      ? `Upgrade cost: ${Object.entries(cost).map(([k, v]) => `${v} ${ICONS[k]}`).join(', ')}${short ? ' (not enough yet)' : ''}` : '';
  }
  // Runs one server action, then shows what the database returned.
  async function act(request, done) {
    if (busy) return;
    busy = true;
    document.body.classList.add('busy');
    render();
    const apply = (s, rows) => {
      showBalance(s);
      document.body.classList.remove('busy');
      rows.forEach(update);
    };
    try {
      const reply = await request();
      apply(reply.state, (reply.buildings || [reply.building]).map(toBuilding));
      toast(done(reply));
    } catch (e) {
      try {
        const game = await loadGame();
        apply(game.state, game.buildings);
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
    reply => action === 'collect' ? `Collected ${reply.collected}.` : 'Building upgraded!');

  // Keeps a bubble floating above each producer that is at least a quarter full.
  function frame(camera) {
    const wanted = new Set();
    for (const b of getBuildings()) {
      const rule = ruleFor(b);
      if (!rule || pending(b, rule, minutes) < rule.capacity / 4) continue;
      wanted.add(b.id);
      let el = bubbles.get(b.id);
      if (!el) {
        el = document.createElement('button');
        el.textContent = ICONS[rule.resource];
        el.setAttribute('aria-label', `Collect ${rule.resource}`);
        el.onclick = () => one(getBuildings().find(o => o.id === b.id), 'collect');
        $('#callouts').append(el);
        bubbles.set(b.id, el);
      }
      const c = centre(b);
      point.set(c.x, 7, c.z).project(camera);
      el.style.transform = `translate(${(point.x + 1) / 2 * innerWidth - 23}px, ${(1 - point.y) / 2 * innerHeight - 46}px)`;
    }
    for (const [id, el] of bubbles) if (!wanted.has(id)) { el.remove(); bubbles.delete(id); }
  }

  $('#collect').onclick = () => one(selected, 'collect');
  $('#upgrade').onclick = () => one(selected, 'upgrade');
  $('#collectAll').onclick = () => act(() => call('collect_all'), reply => `Collected ${reply.collected} resources.`);
  showBalance(state);
  return {
    frame,
    select(b) { selected = b; render(); },
    tick(m) { minutes = m; render(); }
  };
}
