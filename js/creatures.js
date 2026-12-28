// Creature collection, training and the Type 2 maths question. Supabase decides every result.
import * as THREE from 'three';
import { supabase } from './supabase.js';
import { call, newId } from './store.js';
import { toast } from './ui.js';
import { isLand, CELL, PLOT, maxLevel, hallNeeded, creatureLimit } from './grid.js';
import { askPotion } from './potion.js';
import { makeCreature, animate, stageOf } from './creature-models.js';
import { formatTime, formatDuration, wrap } from './maths/time.js';
import { parseDuration } from './maths/answers.js';
import { timeline } from './maths/timeline.js';
import { hint } from './maths/attempts.js';

const $ = s => document.querySelector(s);
const ICONS = { gold: '🪙', wood: '🪵', stone: '🪨', food: '🌾' };
const price = (cost, times = 1) => Object.entries(cost).map(([k, v]) => `${v * times} ${ICONS[k]}`).join(' ');

function portraits(types) {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(200, 200);
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-2.5, 2.5, 2.5, -2.5, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2.6));
  camera.position.set(6, 6, 10);
  camera.lookAt(0, 1.4, 0);
  const out = {};
  for (const t of types) for (const level of [1, 3, 5]) {
    const model = makeCreature(t.type, level);
    scene.add(model); r.render(scene, camera); scene.remove(model);
    out[t.type + stageOf(level)] = r.domElement.toDataURL();
  }
  r.dispose(); r.forceContextLoss();
  return out;
}

export function createCreatures({ scene, minutes, onSpend, getPotion, getBuildings, isAway = () => false }) {
  let types = [], list = [], pictures = {}, tab = 'owned', kind = null, busy = false, asking = null, retryAt = 0;
  const actors = new Map();
  const typeOf = c => types.find(t => t.type === c.type);
  const left = c => Math.max(0, c.ends - minutes);

  function spot() {
    for (;;) {
      const cx = PLOT.x0 + Math.floor(Math.random() * (PLOT.x1 - PLOT.x0)), cz = PLOT.z0 + Math.floor(Math.random() * (PLOT.z1 - PLOT.z0));
      if (isLand(cx, cz)) return new THREE.Vector3(cx * CELL + 1, 0, cz * CELL + 1);
    }
  }
  function setList(rows) {
    list = rows;
    for (const [id, actor] of actors) if (!rows.some(c => c.id === id)) { scene.remove(actor.model); actors.delete(id); }
    // Trained creatures appear in the world. New recruits appear when training ends.
    for (const c of list) {
      const old = actors.get(c.id);
      if (c.job === 'recruit' || old?.stage === stageOf(c.level)) continue;
      const model = makeCreature(c.type, c.level);
      model.position.copy(old?.model.position ?? spot());
      if (old) scene.remove(old.model);
      scene.add(model);
      actors.set(c.id, { model, stage: stageOf(c.level), target: spot(), wait: Math.random() * 3 });
    }
    render();
  }
  async function send(name, args, spent) {
    if (busy) return null;
    busy = true;
    render();
    try {
      const reply = await call(name, args);
      setList(reply.creatures || reply);
      if (spent) await onSpend(); // the cards need the new potion balance
      return reply;
    } catch (e) {
      toast(`${e.message} Check before trying again.`);
      call('creature_list').then(setList).catch(() => {});
      return null;
    } finally { busy = false; render(); }
  }

  function card(t, c) {
    const el = document.createElement('article'), level = c?.level || 1, boost = 1 + 0.2 * (level - 1);
    const stat = v => Math.round(v * boost);
    let html = `<img src="${pictures[t.type + stageOf(level)]}" alt="${t.name}"><h3>${t.name}${c ? ` · Level ${level}` : ''}</h3>
      <p><b>${t.role}</b>. ${t.description}</p>
      <p>❤️ ${stat(t.hp)} ⚔️ ${stat(t.attack)} 🛡️ ${stat(t.defence)} 👟 ${t.speed}</p><p>✨ ${t.ability}</p>`;
    if (!c) html += `<p>Cost: ${price(t.cost)}<br>Training: ${formatDuration(t.train_minutes)}</p><button data-act="recruit">Recruit</button>`;
    else if (c.job) html += `<p><b>${c.job === 'recruit' ? 'Training' : 'Upgrading'}</b> · not available for missions<br>
      Started ${formatTime(c.started)}<br>Finishes ${formatTime(c.ends)}</p>
      <progress max="1" data-id="${c.id}"></progress>
      <button data-act="potion">🧪 Use potion</button>`;
    else {
      const mins = t.train_minutes + 65 * level;
      const locked = level >= Math.min(5, maxLevel(getBuildings(), 'farm')); // same caps as resource buildings
      html += `<p><b>${isAway(c.id) ? '🗺️ Away on a mission' : '✔ Ready for missions'}</b></p>` + (level < 5 && locked
        ? `<p>Needs Town Hall ${hallNeeded('farm', level)} to upgrade</p>` : level < 5
        ? `<p>Upgrade: ${price(t.cost, level)}<br>Training: ${formatDuration(mins)}</p><button data-act="upgrade">Upgrade</button>` : '<p>Top level</p>');
    }
    // One question for each training job; it stays until answered.
    if (c && c.q_duration && !c.solved && c.attempts < 3) html += '<button data-act="ask">🧪 Earn potion: answer a question</button>';
    if (c && !isAway(c.id)) html += '<button data-act="dismiss">👋 Send away</button>';
    el.innerHTML = html;
    el.querySelectorAll('button').forEach(button => {
      const act = button.dataset.act;
      button.disabled = busy || (act === 'potion' && !getPotion());
      button.onclick = () => {
        if (act === 'recruit') send('recruit_creature', { p_id: newId(), p_type: t.type }, true).then(ok => { if (ok) { tab = 'owned'; kind = t.type; render(); } });
        else if (act === 'upgrade') send('upgrade_creature', { p_id: c.id, p_level: c.level }, true);
        else if (act === 'potion') askPotion(getPotion(), left(c)).then(amount => amount &&
          send('use_potion', { p_kind: 'creature', p_id: c.id, p_minutes: amount }, true).then(r => r && toast(`Used ${formatDuration(r.used)} of potion.`)));
        else if (act === 'dismiss') {
          if (confirm(`Send ${t.name} (level ${c.level}) away for good? No resources are refunded.`))
            send('dismiss_creature', { p_id: c.id }).then(r => r && toast(`${t.name} has left your kingdom.`));
        } else ask(c);
      };
    });
    return el;
  }
  function render() {
    if (!$('#zoo').open) return;
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    const limit = creatureLimit(getBuildings()), full = list.length >= limit;
    $('#zooCount').textContent = `Creatures: ${list.length} / ${limit}${full ? '. Upgrade your Town Hall for more.' : ''}`;
    kind ??= types[0]?.type;
    $('#kindTabs').hidden = tab !== 'owned';
    $('#kindTabs').replaceChildren(...types.map(t => {
      const b = document.createElement('button');
      b.textContent = `${t.name} (${list.filter(c => c.type === t.type).length})`;
      b.setAttribute('aria-pressed', String(t.type === kind));
      b.onclick = () => { kind = t.type; render(); };
      return b;
    }));
    // One type at a time, highest level first.
    const cards = tab === 'recruit' ? types.map(t => card(t))
      : list.filter(c => c.type === kind && typeOf(c)).sort((a, b) => b.level - a.level).map(c => card(typeOf(c), c));
    if (tab === 'recruit' && full) cards.forEach(el => el.querySelector('button').disabled = true);
    $('#zooGrid').replaceChildren(...cards);
    if (!cards.length) $('#zooGrid').textContent = 'None of this creature yet. Open Recruit to train one.';
    bars();
  }
  function bars() {
    document.querySelectorAll('#zooGrid progress').forEach(p => {
      const c = list.find(o => o.id === p.dataset.id);
      if (c) p.value = 1 - left(c) / c.duration;
    });
  }

  // Type 2 question about the creature's day. The database saved it, so a refresh shows the same one.
  function ask(c) {
    const start = c.q_start, duration = c.q_duration;
    asking = { id: c.id, job: c.job_no, done: false, q: { type: 'duration', start, duration, finish: wrap(start + duration), answer: duration } };
    const q = asking.q, name = typeOf(c).name;
    $('#qText').textContent = `${name} started ${c.q_activity} at ${formatTime(q.start)} and stopped at ${formatTime(q.finish)}${start + duration >= 1440 ? ' the next day' : ''}. How long was ${name} ${c.q_activity}?`;
    $('#qMsg').textContent = `Attempts left: ${3 - c.attempts}`;
    $('#qTimeline').innerHTML = $('#qAnswer').value = '';
    $('#qForm').hidden = false;
    $('#quiz').showModal();
  }
  $('#qForm').onsubmit = async e => {
    e.preventDefault();
    const answer = parseDuration($('#qAnswer').value);
    if (!answer.ok) return void ($('#qMsg').textContent = answer.reason); // no attempt used
    const current = asking;
    const r = await send('answer_training', { p_id: current.id, p_job: current.job, p_minutes: answer.value }, true);
    if (!r) return void ($('#qMsg').textContent = 'That could not be checked. Close this and try again.');
    current.done = r.correct || r.attempts >= 3;
    $('#qMsg').textContent = r.correct ? `Correct! +${r.reward} min of time potion.`
      : current.done ? `The answer is ${formatDuration(current.q.duration)}.` : `Not yet. ${hint(current.q, answer.value)} Attempts left: ${3 - r.attempts}`;
    if (current.done) {
      $('#qForm').hidden = true;
      $('#qTimeline').innerHTML = timeline(current.q);
    }
  };

  $('#zooBtn').onclick = () => { $('#zoo').showModal(); render(); if (types.length) send('creature_list'); };
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
  (async () => {
    try {
      const { data, error } = await supabase.from('creature_types').select('*');
      if (error) throw error;
      types = data;
      pictures = portraits(types);
      setList(await call('creature_list'));
    } catch (e) { console.error(e); toast('Creatures could not be loaded.'); }
  })();

  return {
    list: () => list,
    picture: (type, level) => pictures[type + stageOf(level)],
    tick(m) {
      minutes = m;
      bars();
      // Ask the database to finish training that is due.
      if (!busy && performance.now() > retryAt && list.some(c => c.job && c.ends <= m)) {
        retryAt = performance.now() + 5000;
        send('creature_list').then(ok => ok && toast('Creature training complete!'));
      }
    },
    frame(dt, t) {
      for (const c of list) {
        const a = actors.get(c.id);
        if (!a) continue;
        let walking = false;
        if (!c.job && (a.wait -= dt) <= 0) {
          const step = a.target.clone().sub(a.model.position), pace = (typeOf(c)?.speed || 4) * 0.35 * dt;
          if (step.length() <= pace) { a.target = spot(); a.wait = 1 + Math.random() * 3; }
          else {
            walking = true;
            a.model.position.addScaledVector(step.normalize(), pace);
            a.model.rotation.y = Math.atan2(step.x, step.z);
          }
        }
        animate(a.model, t, walking);
      }
    }
  };
}
