// Creature collection, training and the Type 2 maths question. Supabase decides every result.
import * as THREE from 'three';
import { supabase } from './supabase.js';
import { call, newId } from './store.js';
import { toast } from './ui.js';
import { isLand, CELL, PLOT } from './grid.js';
import { makeCreature, animate } from './creature-models.js';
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
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 50);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666666, 2.6));
  camera.position.set(6, 6, 10);
  camera.lookAt(0, 1, 0);
  const out = Object.fromEntries(types.map(t => {
    const model = makeCreature(t.type);
    scene.add(model); r.render(scene, camera); scene.remove(model);
    return [t.type, r.domElement.toDataURL()];
  }));
  r.dispose(); r.forceContextLoss();
  return out;
}

export function createCreatures({ scene, minutes, onSpend }) {
  let types = [], list = [], pictures = {}, tab = 'owned', busy = false, asking = null, retryAt = 0;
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
    // Trained creatures appear in the world. New recruits appear when training ends.
    for (const c of list) if (!(c.job === 'recruit') && !actors.has(c.id)) {
      const model = makeCreature(c.type);
      model.position.copy(spot());
      scene.add(model);
      actors.set(c.id, { model, target: spot(), wait: Math.random() * 3 });
    }
    render();
    if (asking && !asking.done && !list.find(c => c.id === asking.id)?.job) {
      $('#qMsg').textContent = 'Training has finished!';
      $('#qForm').hidden = true;
    }
  }
  async function send(name, args, spent) {
    if (busy) return null;
    busy = true;
    render();
    try {
      const reply = await call(name, args);
      setList(reply.creatures || reply);
      if (spent) onSpend();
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
    let html = `<img src="${pictures[t.type]}" alt="${t.name}"><h3>${t.name}${c ? ` · Level ${level}` : ''}</h3>
      <p><b>${t.role}</b>. ${t.description}</p>
      <p>❤️ ${stat(t.hp)} ⚔️ ${stat(t.attack)} 🛡️ ${stat(t.defence)} 👟 ${t.speed}</p><p>✨ ${t.ability}</p>`;
    const times = mins => `Starts ${formatTime(minutes)}, finishes ${formatTime(minutes + mins)}`;
    if (!c) html += `<p>Cost: ${price(t.cost)}<br>Training: ${formatDuration(t.train_minutes)}<br>${times(t.train_minutes)}</p><button data-act="recruit">Recruit</button>`;
    else if (c.job) html += `<p><b>${c.job === 'recruit' ? 'Training' : 'Upgrading'}</b> · not available for missions<br>
      Started ${formatTime(c.started)}<br>Finishes ${formatTime(c.ends)}</p>
      <progress max="1" data-id="${c.id}"></progress>
      ${c.solved || c.attempts >= 3 ? '<p>Question used for this training.</p>' : '<button data-act="ask">⏱ Speed up: answer a question</button>'}`;
    else {
      const mins = t.train_minutes + 65 * level;
      html += '<p><b>✔ Ready for missions</b></p>' + (level < 5
        ? `<p>Upgrade: ${price(t.cost, level)}<br>Training: ${formatDuration(mins)}<br>${times(mins)}</p><button data-act="upgrade">Upgrade</button>` : '<p>Top level</p>');
    }
    el.innerHTML = html;
    const button = el.querySelector('button');
    if (button) {
      button.disabled = busy;
      button.onclick = () => {
        if (button.dataset.act === 'recruit') send('recruit_creature', { p_id: newId(), p_type: t.type }, true).then(ok => { if (ok) { tab = 'owned'; render(); } });
        else if (button.dataset.act === 'upgrade') send('upgrade_creature', { p_id: c.id, p_level: c.level }, true);
        else ask(c);
      };
    }
    return el;
  }
  function render() {
    if (!$('#zoo').open) return;
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
    const cards = tab === 'recruit' ? types.map(t => card(t)) : list.filter(typeOf).map(c => card(typeOf(c), c));
    $('#zooGrid').replaceChildren(...cards);
    if (!cards.length) $('#zooGrid').textContent = 'No creatures yet. Open Recruit to train your first one.';
    bars();
  }
  function bars() {
    document.querySelectorAll('#zooGrid progress').forEach(p => {
      const c = list.find(o => o.id === p.dataset.id);
      if (c) p.value = 1 - left(c) / c.duration;
    });
  }

  // Type 2 question: the planned start and finish stay the same however often the page reloads.
  function ask(c) {
    const start = wrap(Math.floor(c.started));
    asking = { id: c.id, job: c.job_no, done: false,
      q: { type: 'duration', start, duration: c.duration, finish: wrap(start + c.duration), answer: c.duration } };
    const q = asking.q;
    $('#qText').textContent = `${typeOf(c).name}'s training starts at ${formatTime(q.start)} and should finish at ${formatTime(q.finish)}. How long is the training?`;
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
    const r = await send('answer_training', { p_id: current.id, p_job: current.job, p_minutes: answer.value });
    if (!r) return void ($('#qMsg').textContent = 'That could not be checked. Close this and try again.');
    current.done = r.correct || r.attempts >= 3;
    $('#qMsg').textContent = r.correct ? `Correct! Training is ${r.reward} min shorter.`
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
