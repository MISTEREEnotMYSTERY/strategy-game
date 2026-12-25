// Turns typed answers into minutes. Unclear answers are refused, never guessed.
const fail = reason => ({ ok: false, reason });
const good = value => ({ ok: true, value });
const TIME_HELP = 'Use 1.30 pm (12-hour) or 13 30 (24-hour).';

export function parseTime(text) {
  const t = String(text).trim().toLowerCase();
  // 24-hour: exactly four digits with one space, and no am/pm.
  let m = t.match(/^(\d{2}) (\d{2})$/);
  if (m) return Number(m[1]) < 24 && Number(m[2]) < 60 ? good(m[1] * 60 + Number(m[2])) : fail('That is not a real time.');
  // 12-hour: no leading 0, then am, pm, a.m. or p.m. Minutes follow . or : and may be left out on the hour.
  m = t.match(/^([1-9]|1[0-2])(?:[.:]([0-5]\d))? ?(am|pm|a\.m\.|p\.m\.)$/);
  if (m) return good((m[1] % 12) * 60 + Number(m[2] || 0) + (m[3][0] === 'p' ? 720 : 0));
  return fail(TIME_HELP);
}

export function parseDuration(text) {
  const t = String(text).trim().toLowerCase().replace(/\s+/g, ' ');
  const m = t.match(/^(?:(\d{1,2}) ?(?:hours|hour|h))?(?: ?(?:and )?(\d{1,4}) ?(?:minutes|minute|min))?$/);
  if (!m || (m[1] === undefined && m[2] === undefined)) return fail('Write it like 3 h 44 min. Use h, hour or hours, and min, minute or minutes.');
  const minutes = Number(m[2] || 0);
  if (m[1] !== undefined && minutes > 59) return fail('Change 60 or more minutes into hours first.');
  return good(Number(m[1] || 0) * 60 + minutes);
}
export const parseAnswer = (question, text) => (question.type === 'duration' ? parseDuration : parseTime)(text);
