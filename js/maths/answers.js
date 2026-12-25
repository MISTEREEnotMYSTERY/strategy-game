// Turns typed answers into minutes. Unclear answers are refused, never guessed.
const fail = reason => ({ ok: false, reason });
const good = value => ({ ok: true, value });
const NEED_SUFFIX = 'Add a.m. or p.m. so the time is clear.';

export function parseTime(text) {
  let t = String(text).trim().toLowerCase().replace(/\s+/g, ' ');
  if (/^(12 )?(noon|midday)$/.test(t)) return good(720);
  if (/^(12 )?midnight$/.test(t)) return good(0);
  const suffix = t.match(/ ?(a\.?m\.?|p\.?m\.?)$/);
  if (suffix) t = t.slice(0, suffix.index).trim();
  const m = t.match(/^(\d{1,2})(?: ?[:.] ?| )(\d{2})$/) || t.match(/^(\d{1,2})(\d{2})$/) || (suffix && t.match(/^(\d{1,2})$/));
  if (!m) return fail('Write a time like 3:45 p.m. or 15 45.');
  const hour = Number(m[1]), minute = Number(m[2] || 0);
  if (minute > 59) return fail('Minutes must be from 00 to 59.');
  if (suffix) {
    if (hour < 1 || hour > 12) return fail('With a.m. or p.m., the hour must be from 1 to 12.');
    return good((hour % 12) * 60 + minute + (suffix[1][0] === 'p' ? 720 : 0));
  }
  if (hour > 23) return fail('There is no such hour.');
  // Without a.m./p.m. only clear 24-hour times count: 00-09 written with two digits, or 13-23.
  if (m[1].length < 2 || (hour >= 10 && hour <= 12)) return fail(NEED_SUFFIX);
  return good(hour * 60 + minute);
}

export function parseDuration(text) {
  const t = String(text).trim().toLowerCase().replace(/\s+/g, ' ');
  const m = t.match(/^(?:(\d{1,2}) ?(?:hours?|hrs?|h))?(?: ?(?:and|,)? ?(\d{1,4}) ?(?:minutes?|mins?|m))?$/);
  if (!m || (m[1] === undefined && m[2] === undefined)) return fail('Write it like 2 hours 15 minutes or 135 minutes.');
  const minutes = Number(m[2] || 0);
  if (m[1] !== undefined && minutes > 59) return fail('Change 60 or more minutes into hours first.');
  return good(Number(m[1] || 0) * 60 + minutes);
}
export const parseAnswer = (question, text) => (question.type === 'duration' ? parseDuration : parseTime)(text);
