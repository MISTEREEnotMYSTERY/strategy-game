// Draws the worked answer as a number line. Earlier times are always on the left.
import { formatTime, formatDuration } from './time.js';
import { jumps } from './explain.js';

const BLUE = '#2f74d0', PURPLE = '#6a2fc4', PINK = '#c2309f';
const LEFT = 85, RIGHT = 515, LINE = 150, MIN_GAP = 120;
const text = (x, y, words, colour) => `<text x="${x}" y="${y}" fill="${colour}">${words}</text>`;

export function timeline(q) {
  const back = q.type === 'start', steps = jumps(q);
  const ordered = back ? [...steps].reverse() : steps;
  const times = [q.start, ...ordered.map(s => (back ? s.from : s.to))];
  // Longer jumps are drawn wider, but each is wide enough for its labels.
  const spare = RIGHT - LEFT - MIN_GAP * ordered.length;
  const x = [LEFT];
  for (const s of ordered) x.push(x.at(-1) + MIN_GAP + spare * s.minutes / q.duration);

  let out = `<line x1="${LEFT}" y1="${LINE}" x2="${RIGHT}" y2="${LINE}" stroke="${BLUE}" stroke-width="3"/>`;
  x.forEach((at, i) => {
    out += `<line x1="${at}" y1="${LINE - 12}" x2="${at}" y2="${LINE + 12}" stroke="${BLUE}" stroke-width="3"/>`;
    out += text(at, LINE + 42, formatTime(times[i]), BLUE);
  });
  ordered.forEach((s, i) => {
    const [from, to] = back ? [x[i + 1] - 6, x[i] + 6] : [x[i] + 6, x[i + 1] - 6];
    const mid = (from + to) / 2, end = LINE - 22, top = end - 50;
    // Arrow head lines up with the end of the curve.
    const angle = Math.atan2(end - top, to - mid);
    const wing = turn => `${to - 14 * Math.cos(angle + turn)},${end - 14 * Math.sin(angle + turn)}`;
    out += `<g data-direction="${back ? 'back' : 'on'}" fill="none" stroke="${PURPLE}" stroke-width="3" stroke-linecap="round">`;
    out += `<path d="M${from} ${end} Q${mid} ${top} ${to} ${end}"/><polyline points="${wing(0.5)} ${to},${end} ${wing(-0.5)}"/></g>`;
    out += text(mid, top + 14, formatDuration(s.minutes), PURPLE);
  });
  out += text(36, LINE + 7, 'Start', BLUE) + text(564, LINE + 7, 'Finish', BLUE);

  // Pink working: how much is left after the first jump, or the jumps added up.
  if (steps.length > 1) {
    const first = steps[0].minutes;
    const rest = back ? (x[0] + x.at(-2)) / 2 : (x[1] + x.at(-1)) / 2;
    out += q.type === 'duration'
      ? text(300, 36, `(${steps.map(s => formatDuration(s.minutes)).join(' + ')} = ${formatDuration(q.duration)})`, PINK)
      : text(Math.min(Math.max(rest, 150), 450), 36, `(${formatDuration(q.duration)} − ${formatDuration(first)})`, PINK);
  }
  const label = `Timeline from ${formatTime(q.start)} to ${formatTime(q.finish)}, ${formatDuration(q.duration)}`;
  return `<svg viewBox="0 0 600 205" role="img" aria-label="${label}" font-family="'Comic Sans MS','Chalkboard SE',cursive" font-size="22" text-anchor="middle">${out}</svg>`;
}
