// Shows server results. Amounts are previews from the server-confirmed clock only.
import { supabase } from './supabase.js';
import { call, loadGame, toBuilding } from './store.js';
import { toast } from './ui.js';

const $ = s => document.querySelector(s);
export function pending(b, rule, minutes) {
  const cycles = Math.floor(Math.max(0, minutes - b.from) / rule.interval_minutes);
  return Math.min(rule.capacity, b.stored + cycles * rule.amount);
}

export async function createEconomy({ state, update }) {
  let minutes = state.clock_minutes, balance = state, selected = null, busy = false;
  const { data, error } = await supabase.from('production_levels').select('*');
  if (error) toast('Production details could not be loaded. Please refresh.');
  const ruleFor = b => data?.find(r => r.type === b.type && r.level === b.level);

  function showBalance(s) {
    balance = s;
    ['gold', 'wood', 'stone', 'food'].forEach((k, i) => document.querySelectorAll('#resources b')[i].textContent = s[k]);
  }
  function render() {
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
      ? `Upgrade cost: ${Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(', ')}${short ? ' (not enough yet)' : ''}` : '';
  }
  async function act(action) {
    if (busy || !selected) return;
    const target = selected;
    busy = true;
    document.body.classList.add('busy');
    render();
    try {
      const reply = await call('economy', { p_id: target.id, p_action: action, p_level: target.level });
      showBalance(reply.state);
      document.body.classList.remove('busy');
      update(toBuilding(reply.building));
      if (action === 'collect') toast(`Collected ${reply.collected}.`);
      else toast('Building upgraded!');
    } catch (e) {
      try { // Show what the database really holds.
        const game = await loadGame();
        showBalance(game.state);
        document.body.classList.remove('busy');
        const fresh = game.buildings.find(b => b.id === target.id);
        if (fresh) update(fresh);
        toast(`${e.message} Check your totals before trying again.`);
      } catch { toast('Could not confirm that action. Check your internet, then refresh.'); }
    } finally {
      busy = false;
      document.body.classList.remove('busy');
      render();
    }
  }
  $('#collect').onclick = () => act('collect');
  $('#upgrade').onclick = () => act('upgrade');
  showBalance(state);
  return {
    select(b) { selected = b; render(); },
    tick(m) { minutes = m; render(); }
  };
}
