import { DAY, NOON, wrap, formatTime, formatDuration, sentence } from './time.js';

// Jumps: to the nearest whole hour, then whole hours, then the minutes left over.
export function jumps({ type, start, finish, duration }) {
  const back = type === 'start', from = back ? finish : start;
  const toHour = back ? from % 60 : (60 - (from % 60)) % 60;
  const first = Math.min(duration, toHour);
  const hours = Math.floor((duration - first) / 60) * 60;
  let at = from;
  return [first, hours, duration - first - hours].filter(Boolean).map(minutes => {
    const step = { from: at, to: wrap(at + (back ? -minutes : minutes)), minutes };
    at = step.to;
    return step;
  });
}
export function explain(q) {
  const back = q.type === 'start';
  const lines = [sentence(back ? `Count backwards from ${formatTime(q.finish)}` : `Count on from ${formatTime(q.start)}`)];
  for (const s of jumps(q)) lines.push(`From ${formatTime(s.from)}, count ${back ? 'back' : 'on'} ${formatDuration(s.minutes)} → ${formatTime(s.to)}`);
  const end = q.start + q.duration;
  if ((q.start < NOON && end > NOON) || end > NOON + DAY) lines.push('This passes noon, where a.m. changes to p.m.');
  if (end > DAY) lines.push('This passes midnight, where p.m. changes to a.m. and a new day begins.');
  lines.push(q.type === 'duration'
    ? `Add the jumps: ${jumps(q).map(s => formatDuration(s.minutes)).join(' + ')} = ${formatDuration(q.duration)}.`
    : sentence(`The ${back ? 'starting' : 'finishing'} time is ${formatTime(q.answer)}`));
  return lines;
}
