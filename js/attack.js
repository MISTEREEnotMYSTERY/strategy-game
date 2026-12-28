// Spy report, countdown and incoming battles. The database decides every result.
import { call } from './store.js';
import { toast } from './ui.js';
import { runDefence } from './defence.js';
import { formatTime, formatDuration, wrap } from './maths/time.js';
import { parseTime } from './maths/answers.js';
import { timeline } from './maths/timeline.js';
import { hint } from './maths/attempts.js';

const $ = s => document.querySelector(s);
export function createAttacks({ minutes, onSpend, getPicture, sanctum }) {
  let attack = null, at = performance.now(), running = false, busy = false, checked = 0, reported = null, fighting = false;
  const estimate = () => minutes + (running ? Math.min((performance.now() - at) / 1000, 10) : 0);
  // The question uses the arrival before any delay.
  const question = () => {
    const start = wrap(attack.planned - attack.duration);
    return { type: 'start', duration: attack.duration, finish: wrap(attack.planned), start, answer: start };
  };
  // While the report is up, nothing behind it can be tapped or focused.
  const block = on => [...document.body.children].forEach(el => { if (!['intel', 'clock'].includes(el.id)) el.inert = on; });
  function close() {
    block(false);
    $('#intel').hidden = true;
    document.body.classList.remove('intel');
  }
  function report() {
    const incoming = attack.status === 'incoming';
    $('#intelTitle').textContent = incoming ? `🕵️ Spy report: ${attack.enemy} is coming!` : attack.status === 'won' ? '🏆 Your Town Hall stood!' : '💥 Your base was overrun';
    const o = attack.outcome;
    $('#intelBody').textContent = incoming
      ? `Attack strength: ${attack.strength}.\nArrival: ${formatTime(attack.arrival)}${attack.delay ? ` (delayed ${formatDuration(attack.delay)})` : ''}\nJourney: ${formatDuration(attack.duration)}`
      : o.won && !o.forfeit ? `You kept all your resources${o.loot ? ` and won ${o.loot} ${({ gold: '🪙 gold', wood: '🪵 wood', stone: '🪨 stone', food: '🌾 food' })[o.resource]}` : '. Storage was full, so no bonus fitted'}.`
        : `${o.forfeit ? 'The battle was abandoned. ' : ''}Lost: ${o.lost.gold} gold, ${o.lost.wood} wood, ${o.lost.stone} stone, ${o.lost.food} food. Your buildings and creatures are safe.`;
    showArmy();
    if (!incoming) $('#intelMsg').textContent = ''; // clear the question's feedback
    const open = incoming && !attack.solved && attack.attempts < 3;
    $('#intelForm').hidden = !open;
    $('#intelQuestion').textContent = !incoming ? '' : `The enemy arrives at ${formatTime(attack.planned)} after a journey of ${formatDuration(attack.duration)}. What is their setting-off time?`;
    $('#intelTimeline').innerHTML = incoming && !open ? timeline(question()) : '';
    if (open) $('#intelMsg').textContent = `Attempts left: ${3 - attack.attempts}. A correct answer delays the enemy. Get it early to ambush them too.`;
    $('#intelClose').textContent = incoming ? 'Prepare my defences' : 'Close';
    $('#intelClose').hidden = open; // the question must be answered first
    block(true);
    $('#intel').hidden = false;
    document.body.classList.add('intel');
    document.querySelectorAll('dialog[open]').forEach(d => d.close()); // the report blocks everything
  }
  // Enemy creatures by name, highest level first, with pictures.
  function showArmy() {
    let missing = false;
    const cards = (units, ambushed) => {
      const groups = new Map();
      for (const u of [...units].sort((a, b) => a.type.localeCompare(b.type) || b.level - a.level))
        groups.set(`${u.type}:${u.level}`, [...(groups.get(`${u.type}:${u.level}`) || []), u]);
      return [...groups.values()].map(list => {
        const [u] = list, card = document.createElement('figure'), img = new Image(), src = getPicture(u.type, u.level);
        if (src) img.src = src; else missing = true;
        img.alt = '';
        card.append(img, `${u.type[0].toUpperCase()}${u.type.slice(1)} Lv ${u.level} ×${list.length}`);
        if (ambushed) { card.className = 'gone'; card.append(Object.assign(document.createElement('b'), { textContent: '✖ Ambushed' })); }
        return card;
      });
    };
    $('#intelArmy').replaceChildren(...(attack.status === 'incoming' ? [...cards(attack.army), ...cards(attack.removed_army || [], true)] : []));
    if (missing) setTimeout(() => !$('#intel').hidden && showArmy(), 1000); // pictures still being drawn
  }
  async function refresh(name = 'attack_status', args) {
    if (busy) return null;
    busy = true;
    try {
      const reply = await call(name, args);
      attack = reply.attack;
      return reply;
    } catch (e) { if (name !== 'attack_status') toast(e.message); return null; }
    finally { busy = false; }
  }
  async function act() {
    if (!attack || document.body.classList.contains('battling')) return;
    const key = `${attack.id}:${attack.status}`;
    if (attack.status === 'incoming' && reported !== key) { reported = key; $('#intelMsg').textContent = ''; report(); }
    if (attack.status === 'arrived' && !fighting) {
      fighting = true;
      close();
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      await sanctum.refresh();
      const result = await runDefence({ ...attack.outcome, spells: { ...sanctum.stock() } }, sanctum.use);
      for (let tries = 0; tries < 4; tries++) {
        const reply = await refresh(result ? 'finish_attack' : 'attack_status', result ? { p_id: attack.id, p_won: result.won } : undefined);
        if (reply && attack.status !== 'arrived') break;
        await new Promise(r => setTimeout(r, 3000));
      }
      fighting = false;
      if (attack.status !== 'arrived') { reported = `${attack.id}:${attack.status}`; report(); await onSpend(); }
    }
    // A defeat by refreshing is shown once on the next visit.
    if ((attack.status === 'lost') && attack.outcome?.forfeit && reported !== key) {
      let seen; try { seen = localStorage.getItem('kv-forfeit'); } catch { /* show it */ }
      reported = key;
      if (seen !== attack.id) { report(); try { localStorage.setItem('kv-forfeit', attack.id); } catch { /* optional */ } await onSpend(); }
    }
  }
  setInterval(() => {
    const incoming = attack?.status === 'incoming';
    $('#alert').hidden = !incoming;
    if (incoming) $('#alert').textContent = `⚠️ Enemy attack in ${formatDuration(Math.max(0, Math.ceil(attack.arrival - estimate())))}`;
    // Check promptly when the countdown reaches zero.
    if (incoming && estimate() >= attack.arrival && performance.now() - checked > 3000) { checked = performance.now(); refresh().then(act); }
  }, 500);
  $('#alert').onclick = () => attack && report();
  $('#intelClose').onclick = close;
  $('#intelForm').onsubmit = async e => {
    e.preventDefault();
    const answer = parseTime($('#intelAnswer').value);
    if (!answer.ok) return void ($('#intelMsg').textContent = answer.reason);
    const q = question(), r = await refresh('answer_attack', { p_id: attack.id, p_value: answer.value });
    if (!r) { await refresh(); if (attack) report(); return; }
    $('#intelAnswer').value = '';
    report();
    $('#intelMsg').textContent = r.correct ? `Correct! The enemy is delayed by ${formatDuration(r.bonus)}.${r.ambushed ? ` Your ambush removed ${r.ambushed} enemy creature${r.ambushed > 1 ? 's' : ''}!` : ''}`
      : r.attempts >= 3 ? `The answer is ${formatTime(q.answer)}` : `Not yet. ${hint(q, answer.value)} Attempts left: ${3 - r.attempts}`;
  };
  call('is_developer').then(yes => {
    if (!yes) return;
    $('#devAttack').hidden = false;
    document.querySelectorAll('[data-attack]').forEach(b => b.onclick = async () => {
      $('#settings').close();
      reported = null;
      if (await refresh('dev_attack', { p_stage: b.dataset.attack })) act();
    });
  }).catch(() => {});
  refresh().then(act);
  return {
    tick(m, isRunning = running) {
      minutes = m; running = isRunning; at = performance.now();
      if (performance.now() - checked > 8000) { checked = performance.now(); refresh().then(act); }
    }
  };
}
