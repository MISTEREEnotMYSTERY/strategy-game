// Mission board: forest expeditions and attacks. The database decides what is allowed and paid.
import { supabase } from './supabase.js';
import { call } from './store.js';
import { toast } from './ui.js';
import { askPotion } from './potion.js';
import { runBattle } from './battle.js';
import { formatTime, formatDuration, wrap } from './maths/time.js';
import { parseTime, parseDuration } from './maths/answers.js';
import { timeline } from './maths/timeline.js';
import { hint } from './maths/attempts.js';

const $ = s => document.querySelector(s);
const ICONS = { gold: '🪙', wood: '🪵', stone: '🪨', food: '🌾' };
const loot = r => Object.entries(r).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${ICONS[k]}`).join(' ') || 'nothing';

export function createMissions({ minutes, onSpend, getCreatures, getPicture, getPotion, getFood, sanctum }) {
  let data = null, tab = 'forest', busy = false, asking = null, types = [];
  const team = new Set();
  const away = id => !!data?.missions.some(m => m.creature_ids.includes(id) && m.status === 'active' && (m.kind === 'attack' || m.ends > minutes));
  const ready = () => getCreatures().filter(c => !c.job && !away(c.id));
  const stats = c => {
    const y = types.find(t => t.type === c.type), boost = 1 + 0.2 * (c.level - 1);
    return { ...c, name: y.name, img: getPicture(c.type, c.level), speed: y.speed, hp: y.hp * boost, attack: y.attack * boost, defence: y.defence * boost,
      power: Math.round((y.attack + y.defence) * boost) };
  };

  async function send(name, args) {
    if (busy) return null;
    busy = true;
    render();
    try {
      data = await call(name, args);
      await onSpend();
      setTimeout(enforce); // a new trip brings its question straight away
      return data;
    } catch (e) {
      toast(`${e.message} Check before trying again.`);
      call('mission_board').then(d => { data = d; render(); }).catch(() => {});
      return null;
    } finally { busy = false; render(); }
  }
  const node = (html, ...buttons) => {
    const el = document.createElement('article');
    el.innerHTML = html;
    for (const [label, run, off] of buttons) {
      const b = Object.assign(document.createElement('button'), { textContent: label, disabled: busy || !!off });
      b.onclick = run;
      el.append(b);
    }
    return el;
  };

  function forestCard(m) {
    const start = Math.floor(m.started), known = m.solved || m.attempts >= 3, back = m.ends <= minutes;
    const finishText = m.q_type === 'finish' && !known ? '❓' : formatTime(start + m.duration);
    const lengthText = m.q_type === 'duration' && !known ? '❓' : formatDuration(m.duration);
    return node(`<h3>${m.place}</h3><p>Departed ${formatTime(start)}<br>Duration ${lengthText}<br>Expected return ${finishText}</p>
      <p>${back ? '<b>Back!</b> ' : ''}Rewards: ${loot(m.rewards)}</p>${back ? '' : `<progress max="1" data-id="${m.id}"></progress>`}`,
      ...(known ? [] : [['🧪 Answer for potion', () => ask(m)]]),
      back ? ['Collect', () => send('claim_mission', { p_id: m.id }).then(r => r && toast(r.collected ? `Collected ${r.collected}.` : 'Storage is full. It will wait here.'))]
        : ['Use potion', () => askPotion(getPotion(), m.ends - minutes).then(n => n && send('rush_mission', { p_id: m.id, p_minutes: n })), !getPotion()]);
  }
  function render() {
    if (!$('#board').open || !data) return;
    document.querySelectorAll('[data-board]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.board === tab)));
    for (const id of team) if (!ready().some(c => c.id === id)) team.delete(id);
    const chosen = ready().filter(c => team.has(c.id)).map(stats);
    const power = chosen.reduce((n, c) => n + c.power, 0);
    $('#teamInfo').textContent = `Team strength: ${power}. Tick creatures to send:`;
    // One row per creature type, highest level first.
    $('#team').replaceChildren(...types.map(type => {
      const row = document.createElement('div'), mine = ready().filter(c => c.type === type.type).sort((a, b) => b.level - a.level);
      row.append(Object.assign(document.createElement('b'), { textContent: type.name }));
      row.append(...mine.map(c => {
        const label = document.createElement('label'), box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = team.has(c.id);
        box.onchange = () => { box.checked ? team.add(c.id) : team.delete(c.id); render(); };
        label.append(box, ` Lv ${c.level} (${stats(c).power})`);
        return label;
      }));
      if (!mine.length) row.append('none free');
      return row;
    }));
    let cards;
    if (tab === 'forest') {
      const offers = data.offers.map(o => {
        const need = types.find(t => t.type === o.need_type)?.name;
        const hungry = getFood() < o.food_cost;
        const fit = !hungry && power >= o.need_strength && (!o.need_type || chosen.some(c => c.type === o.need_type));
        return node(`<h3>${o.place}</h3><p>Needs strength ${o.need_strength}${need ? ` and a ${need}` : ''}<br>
          Departs when you send the team<br>Trip: about ${Math.max(1, Math.round(o.duration / 60))} h</p><p>Food needed: ${o.food_cost} 🌾${hungry ? ' (not enough)' : ''}<br>Rewards: ${loot(o.rewards)}</p>`,
          ['Send team', () => send('start_expedition', { p_offer: o.id, p_ids: [...team] }).then(r => r && team.clear()), !fit]);
      });
      cards = [...data.missions.filter(m => m.kind === 'forest' && m.status === 'active').map(forestCard), ...offers];
    } else {
      const wait = Math.ceil(data.next_attack - minutes);
      cards = [node(`<h3>Enemy base</h3><p>${wait > 0 ? `Your army rests for ${formatDuration(wait)}.` : 'A new base is ready to attack.'}</p>
        <p>Switching tabs, refreshing or losing internet loses the battle.</p>`, ['⚔️ Attack', attack, wait > 0 || !chosen.length]),
        ...data.missions.filter(m => m.kind === 'attack').slice(0, 4).map(m => node(
          `<h3>${m.status === 'lost' ? 'Battle lost' : `${'⭐'.repeat(m.stars || 0) || 'No stars'} · ${m.percent ?? 0}%`}</h3><p>Loot: ${m.status === 'done' ? loot(m.rewards) : 'nothing'}</p>`,
          ...(m.status === 'done' && Object.values(m.rewards).some(v => v > 0) ? [['Collect', () => send('claim_mission', { p_id: m.id })]] : [])))];
    }
    $('#missionList').replaceChildren(...cards);
    bars();
  }
  const bars = () => document.querySelectorAll('#missionList progress').forEach(p => {
    const m = data.missions.find(o => o.id === p.dataset.id);
    if (m) p.value = 1 - Math.max(0, m.ends - minutes) / m.duration;
  });

  async function attack() {
    const army = ready().filter(c => team.has(c.id)).map(stats);
    const reply = await send('start_battle', { p_ids: army.map(c => c.id) });
    const battle = reply?.missions.find(m => m.id === reply.battle);
    if (!battle) return;
    $('#board').close();
    await sanctum.refresh();
    const percent = await runBattle(battle.base, army, sanctum);
    const result = await send(percent === null ? 'mission_board' : 'finish_battle', percent === null ? undefined : { p_id: battle.id, p_percent: percent });
    showResult(result?.missions.find(o => o.id === battle.id));
  }
  // Unanswered forest questions cannot be skipped, even by refreshing.
  const unanswered = m => m.kind === 'forest' && m.status === 'active' && !m.solved && m.attempts < 3;
  function enforce() {
    const m = data?.missions.find(unanswered);
    if (m && !$('#mquiz').open && $('#result').hidden && $('#intel').hidden && !document.body.classList.contains('battling')) ask(m);
  }
  $('#mquiz').addEventListener('cancel', e => { if (!$('#mqForm').hidden) e.preventDefault(); });
  $('#mquiz').addEventListener('close', () => setTimeout(enforce));
  // Stars and loot, shown until the player confirms.
  function showResult(m) {
    const won = m?.status === 'done';
    $('#resultStars').textContent = won ? '⭐'.repeat(m.stars) + '☆'.repeat(3 - m.stars) : '☆☆☆';
    $('#resultText').textContent = won ? `${m.percent}% destroyed` : 'The battle was lost.';
    $('#resultLoot').textContent = won ? `Resources gained: ${loot(m.rewards)}` : 'No resources gained.';
    $('#resultOk').disabled = false;
    $('#result').hidden = false;
    $('#resultOk').onclick = async () => {
      $('#resultOk').disabled = true;
      if (won && Object.values(m.rewards).some(v => v > 0)) {
        const r = await send('claim_mission', { p_id: m.id });
        const rest = r?.missions.find(o => o.id === m.id);
        if (!r || rest?.status !== 'done') toast('Some loot did not fit or was not collected. Find it under Missions > Attack.');
      }
      $('#result').hidden = true;
    };
  }
  function ask(m) {
    $('#mqClose').hidden = true;
    const start = wrap(Math.floor(m.started)), finish = wrap(start + m.duration);
    const q = { type: m.q_type, start, finish, duration: m.duration, answer: m.q_type === 'finish' ? finish : m.duration };
    asking = { id: m.id, q };
    $('#mqText').textContent = m.q_type === 'finish'
      ? `A team left for ${m.place} at ${formatTime(start)}. The trip takes ${formatDuration(m.duration)}. What time will they return?`
      : `A team left for ${m.place} at ${formatTime(start)} and will return at ${formatTime(finish)}. How long is the mission?`;
    $('#mqAnswer').placeholder = m.q_type === 'finish' ? 'e.g. 1.30 pm or 13 30' : 'e.g. 3 h 44 min';
    $('#mqMsg').textContent = `Attempts left: ${3 - m.attempts}`;
    $('#mqAnswer').value = $('#mqTimeline').innerHTML = '';
    $('#mqForm').hidden = false;
    $('#mquiz').showModal();
  }
  $('#mqForm').onsubmit = async e => {
    e.preventDefault();
    const { q, id } = asking, parsed = (q.type === 'finish' ? parseTime : parseDuration)($('#mqAnswer').value);
    if (!parsed.ok) return void ($('#mqMsg').textContent = parsed.reason);
    const r = await send('answer_mission', { p_id: id, p_value: parsed.value });
    if (!r) {
      $('#mqClose').hidden = !!data.missions.find(m => m.id === id && unanswered(m));
      return void ($('#mqMsg').textContent = 'That could not be checked. Please try again.');
    }
    const over = r.correct || r.attempts >= 3;
    const solution = q.type === 'finish' ? formatTime(q.answer) : formatDuration(q.answer);
    $('#mqMsg').textContent = r.correct ? `Correct! +${r.reward} min of time potion.`
      : over ? `The answer is ${solution}` : `Not yet. ${hint(q, parsed.value)} Attempts left: ${3 - r.attempts}`;
    if (over) { $('#mqClose').hidden = false; $('#mqForm').hidden = true; $('#mqTimeline').innerHTML = timeline(q); }
  };
  async function load() {
    try {
      if (!types.length) types = (await supabase.from('creature_types').select('*')).data || [];
      data = await call('mission_board');
      render();
      enforce();
    } catch (e) { toast('Missions could not be loaded.'); }
  }
  $('#missionBtn').onclick = () => { $('#board').showModal(); render(); load(); };
  document.querySelectorAll('[data-board]').forEach(b => b.onclick = () => { tab = b.dataset.board; render(); });
  load(); // also marks an interrupted battle as lost

  let batch = Math.floor(minutes / 720), shown = 0;
  return {
    away,
    tick(m) {
      minutes = m;
      enforce();
      if (Math.floor(m / 720) !== batch) { batch = Math.floor(m / 720); load(); }
      if (performance.now() - shown > 9000) { shown = performance.now(); if (!$('#mquiz').open) render(); }
      else if (data) bars();
    }
  };
}
