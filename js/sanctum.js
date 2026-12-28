// The Arcane Sanctum screen: spell stock, brewing and its starting-time question.
import { call } from './store.js';
import { toast } from './ui.js';
import { askPotion } from './potion.js';
import { SPELLS } from './spells.js';
import { formatTime, formatDuration, wrap } from './maths/time.js';
import { parseTime } from './maths/answers.js';
import { timeline } from './maths/timeline.js';
import { hint } from './maths/attempts.js';

const $ = s => document.querySelector(s);
const ICONS = { gold: '🪙', wood: '🪵', stone: '🪨', food: '🌾' };
export function createSanctum({ minutes, getBuildings, getPotion, onSpend }) {
  let data = null, costs = {}, side = 'defence', checked = 0;
  const level = () => getBuildings().find(b => b.type === 'sanctum' && b.status !== 'constructing')?.level || 0;
  const stock = () => (level() ? data?.stock || {} : {});

  async function run(name, args) {
    try {
      const reply = await call(name, args);
      data = reply.sanctum;
      costs = reply.costs || costs;
      render();
      return reply;
    } catch (e) { if (name !== 'sanctum_status') toast(e.message); return null; }
  }
  const refresh = () => run('sanctum_status');
  const act = (p_action, p_spell, p_value) => run('sanctum_act', { p_action, p_spell, p_value });

  function render() {
    if (!$('#sanctum').open) return;
    const lvl = level(), held = Object.values(stock()).reduce((a, b) => a + b, 0);
    const hall = Math.max(1, ...getBuildings().filter(b => b.type === 'townhall').map(b => b.level));
    document.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
    $('#spellCount').textContent = lvl ? `Spells held: ${held} / ${Math.max(0, hall - 3)}`
      : 'Build an Arcane Sanctum (from Town Hall 4) to brew spells.';
    $('#spellList').replaceChildren(...Object.entries(SPELLS).filter(([, s]) => s.side === side).map(([type, s]) => {
      const card = document.createElement('article'), button = document.createElement('button');
      card.innerHTML = `<div class="orb ${type}">${s.icon}</div><h3>${s.name} ×${stock()[type] || 0}</h3><p>${s.text}</p>`;
      const full = held >= Math.max(0, hall - 3), mine = data?.ready_at && data.next_spell === type;
      const price = Object.entries(costs[type] || {}).map(([k, v]) => `${v} ${ICONS[k]}`).join(' ');
      button.disabled = lvl < s.unlock || full || !!data?.ready_at;
      button.textContent = lvl < s.unlock ? `Needs Sanctum ${s.unlock}` : mine ? '⏳ Brewing' : full ? 'Inventory full' : 'Brew this';
      card.querySelector('p').append(document.createElement('br'), `Cost: ${price}`);
      button.onclick = async () => { button.disabled = true; if (await act('next', type)) onSpend(); };
      card.append(button);
      return card;
    }));
    const brewing = lvl && data?.ready_at;
    $('#brew').hidden = !brewing;
    if (!brewing) return;
    $('#brewText').textContent = `${SPELLS[data.next_spell].name} ready at ${formatTime(data.ready_at)}`;
    $('#brewBar').value = (minutes - data.started) / (data.ready_at - data.started);
    $('#brewAsk').hidden = data.solved || data.attempts >= 3;
    $('#brewPotion').disabled = !getPotion();
  }
  const question = () => ({ type: 'start', duration: data.q_duration, start: data.q_start, finish: wrap(data.q_start + data.q_duration), answer: data.q_start });
  $('#brewAsk').onclick = () => {
    const q = question();
    $('#sqText').textContent = `An apprentice finished a brew at ${formatTime(q.finish)} after ${formatDuration(q.duration)}. What time did she start?`;
    $('#sqMsg').textContent = `Attempts left: ${3 - data.attempts}. A correct answer speeds up your spell.`;
    $('#sqTimeline').innerHTML = $('#sqAnswer').value = '';
    $('#sqForm').hidden = false;
    $('#squiz').showModal();
  };
  $('#sqForm').onsubmit = async e => {
    e.preventDefault();
    const answer = parseTime($('#sqAnswer').value);
    if (!answer.ok) return void ($('#sqMsg').textContent = answer.reason);
    const q = question(), r = await act('answer', null, answer.value);
    if (!r) return;
    // A boost can finish the brew, which starts a new one with fresh attempts.
    const over = r.correct || r.sanctum.attempts >= 3;
    $('#sqMsg').textContent = r.correct ? 'Correct! Your spell will be ready sooner.'
      : over ? `The answer is ${formatTime(q.answer)}` : `Not yet. ${hint(q, answer.value)} Attempts left: ${3 - r.sanctum.attempts}`;
    if (over) { $('#sqForm').hidden = true; $('#sqTimeline').innerHTML = timeline(q); }
  };
  $('#brewPotion').onclick = () => askPotion(getPotion(), data.ready_at - minutes)
    .then(n => n && act('potion', null, n).then(r => r && onSpend()));
  const open = () => { $('#sanctum').showModal(); render(); refresh(); };
  $('#sanctumBtn').onclick = open;
  document.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { side = b.dataset.side; render(); });
  refresh();
  return {
    stock, refresh,
    use: async type => !!(await act('use', type)),
    tick(m) {
      minutes = m;
      if (performance.now() - checked > 9000 && (data?.ready_at <= m || (level() && !data))) { checked = performance.now(); refresh(); }
      else render();
    }
  };
}
