// Displays server time. The browser never decides or sends a time.
import { call } from './store.js';
import { beforeLogout } from './supabase.js';

export function format(total) {
  const m = Math.floor(total), day = Math.floor(m / 1440) + 1;
  const hour = Math.floor(m / 60) % 24, minute = String(m % 60).padStart(2, '0');
  return `${hour >= 6 && hour < 18 ? '☀️' : '🌙'} Day ${day}, ${hour % 12 || 12}:${minute} ${hour < 12 ? 'a.m.' : 'p.m.'}`;
}

export function startClock(savedMinutes, onMinutes = () => {}) {
  let session = null, stopped = false, running = false, note = 'Connecting';
  let base = savedMinutes, at = performance.now(), shown = savedMinutes;
  let queue = Promise.resolve(), waiting = false;
  const label = document.querySelector('#clock'), resume = document.querySelector('#resume');

  function render() {
    const age = (performance.now() - at) / 1000;
    const live = running && age < 15; // freeze if the server has gone quiet
    const value = base + (running ? Math.min(age, 15) : 0);
    // Hide tiny backwards jitter, but accept real corrections.
    shown = live && value < shown && shown - value < 5 ? shown : value;
    label.textContent = `${format(shown)} · ${live ? '▶ Running' : `⏸ Paused${note ? `: ${note}` : ''}`}`;
  }
  function apply(reply) {
    base = reply.minutes;
    at = performance.now();
    onMinutes(base, reply.running);
    running = reply.running;
    note = '';
    render();
  }
  async function beat() {
    if (stopped || document.hidden) return;
    try {
      let reply = session ? await call('clock_beat', { p_session: session }) : await call('clock_start');
      if (!reply.running && reply.reason !== 'replaced') reply = await call('clock_start'); // expired: begin again
      apply(reply);
      session = reply.session_id;
      if (!reply.running) { // another tab or device took over
        stopped = true;
        note = 'playing elsewhere';
        resume.hidden = false;
      }
    } catch {
      running = false;
      base = shown;
      note = 'reconnecting';
    }
    render();
  }
  async function end() {
    if (!session || stopped) return;
    const id = session;
    session = null;
    running = false;
    base = shown;
    note = 'away';
    try { apply(await call('clock_beat', { p_session: id, p_end: true })); note = 'away'; }
    catch { /* the server expires it by itself */ }
    render();
  }
  // One request at a time, in order.
  const run = task => queue = queue.then(task);
  const tick = () => {
    if (waiting) return;
    waiting = true;
    run(beat).finally(() => waiting = false);
  };
  setInterval(tick, 10000);
  setInterval(render, 250);
  // A hidden tab is not "actively playing". This is a courtesy; expiry is the safety net.
  document.addEventListener('visibilitychange', () => run(document.hidden ? end : beat));
  addEventListener('online', tick);
  resume.onclick = () => { stopped = false; session = null; resume.hidden = true; run(beat); };
  beforeLogout.push(async () => { await run(end); stopped = true; });
  tick();

  call('is_developer').then(yes => {
    if (!yes) return;
    const tools = document.querySelector('#devClock');
    tools.hidden = false;
    tools.querySelectorAll('button').forEach(b => b.onclick = () => run(async () => {
      try {
        base = await call('dev_advance_clock', { p_minutes: Number(b.dataset.minutes) });
        onMinutes(base);
        at = performance.now();
        render();
      } catch { note = 'developer tool failed'; }
    }));
  }).catch(() => {});
}
