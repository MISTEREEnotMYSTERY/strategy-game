// Times are whole minutes after midnight (0-1439). A finish on the next day wraps around.
export const DAY = 1440, NOON = 720;
export const wrap = m => ((m % DAY) + DAY) % DAY;
export function formatTime(m) {
  const t = wrap(Math.floor(m)), h = Math.floor(t / 60);
  return `${h % 12 || 12}.${String(t % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
// "a.m." already ends with a full stop.
export const sentence = text => (text.endsWith('.') ? text : `${text}.`);
export function formatDuration(m) {
  const h = Math.floor(m / 60), min = m % 60;
  return [h && `${h} h`, (min || !h) && `${min} min`].filter(Boolean).join(' ');
}
