import { DAY, NOON, wrap, formatTime, formatDuration } from './time.js';

export const TYPES = ['finish', 'duration', 'start'];
// Edit to tune difficulty. Steps and limits are in minutes.
export const LEVELS = {
  1: { name: 'Whole hours', step: 60, min: 60, max: 300, crossings: ['none'] },
  2: { name: 'Hours and quarter hours', step: 15, min: 30, max: 240, crossings: ['none', 'noon'] },
  3: { name: 'Hours and minutes', step: 5, min: 35, max: 360, crossings: ['none', 'noon', 'midnight'] },
  4: { name: 'Long multi-hour', step: 1, min: 300, max: 900, crossings: ['noon', 'midnight'] }
};
const passes = (start, duration, crossing) => {
  const end = start + duration;
  const noon = (start < NOON && end > NOON) || (start < NOON + DAY && end > NOON + DAY);
  const midnight = end > DAY;
  if (crossing === 'noon') return noon && !midnight;
  if (crossing === 'midnight') return midnight;
  return end < DAY && !noon;
};
let count = 0;

export function generateQuestion({ type, level = 1, crossing, random = Math.random } = {}) {
  const config = LEVELS[level];
  if (!config) throw new Error(`Unknown level ${level}`);
  const pick = list => list[Math.floor(random() * list.length)];
  type ??= pick(TYPES);
  crossing ??= pick(config.crossings);
  if (!TYPES.includes(type) || !['none', 'noon', 'midnight'].includes(crossing)) throw new Error('Unknown question option');

  const range = (from, to) => Array.from({ length: Math.floor((to - from) / config.step) + 1 }, (_, i) => from + i * config.step);
  // Crossing needs at least two steps; not crossing needs less than 12 hours.
  const fits = d => (crossing === 'none' ? d < NOON : d >= 2 * config.step);
  const duration = pick(range(Math.ceil(config.min / config.step) * config.step, config.max).filter(fits));
  // Choose only from start times that fit, so every question is valid.
  const start = pick(range(0, DAY - config.step).filter(s => passes(s, duration, crossing)));
  const finish = wrap(start + duration);
  const next = start + duration >= DAY ? ' the next day' : '';
  const prompt = {
    finish: `A job starts at ${formatTime(start)} and takes ${formatDuration(duration)}. What time does it finish?`,
    duration: `A job starts at ${formatTime(start)} and finishes at ${formatTime(finish)}${next}. How long does it take?`,
    start: `A job took ${formatDuration(duration)} and finished at ${formatTime(finish)}${next ? ' today' : ''}.${next ? ' It began the day before.' : ''} What time did it start?`
  }[type];
  return { id: `q${Date.now()}-${++count}`, type, level, crossing, start, finish, duration, prompt,
    answer: { finish, duration, start }[type] };
}
