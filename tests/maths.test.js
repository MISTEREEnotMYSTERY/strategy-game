import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQuestion, TYPES, LEVELS } from '../js/maths/questions.js';
import { parseTime, parseDuration } from '../js/maths/answers.js';
import { jumps, explain } from '../js/maths/explain.js';
import { createAttempt } from '../js/maths/attempts.js';
import { createRewardLedger } from '../js/maths/rewards.js';
import { wrap, formatTime, formatDuration } from '../js/maths/time.js';

const fixed = (type, start, duration) => {
  const q = { id: `${type}${start}`, type, start, duration, finish: wrap(start + duration) };
  return { ...q, answer: q[type] };
};
const text = q => (q.type === 'duration' ? formatDuration : formatTime)(q.answer);

for (const type of TYPES) for (const level of Object.keys(LEVELS)) for (const crossing of ['none', 'noon', 'midnight']) {
  test(`${type}, level ${level}, ${crossing}`, () => {
    for (let i = 0; i < 100; i++) {
      const q = generateQuestion({ type, level, crossing });
      assert.ok(q.start >= 0 && q.start < 1440 && q.duration > 0 && q.duration < 1440);
      assert.equal(wrap(q.start + q.duration), q.finish);
      if (crossing === 'midnight') assert.ok(q.start + q.duration > 1440);
      if (crossing === 'noon') assert.ok(q.start < 720 && q.start + q.duration > 720);
      assert.equal(createAttempt(q).submit(text(q)).status, 'correct');
      const steps = jumps(q);
      assert.equal(steps.reduce((sum, s) => sum + s.minutes, 0), q.duration);
      assert.equal(steps.at(-1).to, type === 'start' ? q.start : q.finish);
    }
  });
}
test('noon and midnight examples', () => {
  assert.equal(formatTime(fixed('finish', 705, 30).answer), '12:15 p.m.');
  assert.equal(formatTime(fixed('finish', 1410, 75).answer), '12:45 a.m.');
  assert.equal(formatTime(fixed('start', 1410, 75).answer), '11:30 p.m.');
  assert.equal(fixed('duration', 1320, 300).finish, 180);
  assert.match(explain(fixed('finish', 1410, 75)).join(' '), /midnight/);
});
test('accepted time formats', () => {
  for (const s of ['3:45 p.m.', '3.45 p.m.', '3:45 pm', '3.45 pm', '15 45', '15:45', '1545', ' 3:45PM '])
    assert.deepEqual(parseTime(s), { ok: true, value: 945 }, s);
  for (let m = 0; m < 1440; m++) assert.equal(parseTime(formatTime(m)).value, m);
});
test('ambiguous or invalid times are refused', () => {
  for (const s of ['3:45', '3.45', '11 30', '12:00', '13:00 pm', '0:30 am', '3:75 pm', '3.5 pm', '25 00', 'soon', '', '3:45 p.m. or 4'])
    assert.equal(parseTime(s).ok, false, s);
});
test('durations', () => {
  for (const s of ['2 hours 15 minutes', '2h 15m', '2 hr and 15 min', '135 minutes']) assert.equal(parseDuration(s).value, 135, s);
  for (const s of ['2:15', '2.5 hours', '135', '1 hour 75 minutes', '']) assert.equal(parseDuration(s).ok, false, s);
  for (let m = 1; m < 1440; m++) assert.equal(parseDuration(formatDuration(m)).value, m);
});
test('reward tiers, three attempts, one payment', () => {
  const q = fixed('finish', 540, 60);
  [30, 15, 5].forEach((minutes, wrong) => {
    const a = createAttempt(q, createRewardLedger());
    for (let i = 0; i < wrong; i++) assert.equal(a.submit('1:00 a.m.').reward, 0);
    assert.equal(a.submit('10:00 a.m.').reward, minutes);
    assert.equal(a.submit('10:00 a.m.').status, 'closed');
  });
  const ledger = createRewardLedger();
  assert.equal(createAttempt(q, ledger).submit('10 am').reward, 30);
  assert.equal(createAttempt(q, ledger).submit('10 am').reward, 0);
});
test('answer shown only after the third miss; unclear input is free', () => {
  const a = createAttempt(fixed('finish', 540, 60));
  assert.equal(a.submit('10').attemptsLeft, 3);
  for (let i = 0; i < 2; i++) {
    const r = a.submit('10:00 p.m.');
    assert.ok(!r.message.includes('10:00') && !r.explanation.length);
  }
  const last = a.submit('1:00 p.m.');
  assert.equal(last.status, 'failed');
  assert.match(last.message, /10:00 a\.m\./);
  assert.equal(a.submit('10:00 a.m.').reward, 0);
});
