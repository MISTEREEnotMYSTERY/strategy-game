// Times are whole minutes after midnight (0-1439). A finish on the next day wraps around.
export const DAY = 1440, NOON = 720;
export const wrap = m => ((m % DAY) + DAY) % DAY;
export function formatTime(m) {
  const t = wrap(m), h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}
// "a.m." already ends with a full stop.
export const sentence = text => (text.endsWith('.') ? text : `${text}.`);
export function formatDuration(m) {
  const h = Math.floor(m / 60), min = m % 60, say = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return [h && say(h, 'hour'), (min || !h) && say(min, 'minute')].filter(Boolean).join(' ');
}
