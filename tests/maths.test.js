import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQuestion, TYPES, LEVELS } from '../js/maths/questions.js';
import { parseTime, parseDuration } from '../js/maths/answers.js';
import { jumps, explain } from '../js/maths/explain.js';
import { createAttempt } from '../js/maths/attempts.js';
import { timeline } from '../js/maths/timeline.js';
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
test('fractional game minutes are never shown', () => assert.equal(formatTime(141.375153), '2.21 am'));
test('noon and midnight examples', () => {
  assert.equal(formatTime(fixed('finish', 705, 30).answer), '12.15 pm');
  assert.equal(formatTime(fixed('finish', 1410, 75).answer), '12.45 am');
  assert.equal(formatTime(fixed('start', 1410, 75).answer), '11.30 pm');
  assert.equal(fixed('duration', 1320, 300).finish, 180);
  assert.match(explain(fixed('finish', 1410, 75)).join(' '), /midnight/);
});
test('accepted time formats', () => {
  for (const s of ['1.30 pm', '1:30 pm', '1.30 p.m.', '1:30p.m.', '1.30pm', '13 30']) assert.deepEqual(parseTime(s), { ok: true, value: 810 }, s);
  for (let m = 0; m < 1440; m++) assert.equal(parseTime(formatTime(m)).value, m);
});
test('whole hours may leave out the minutes', () => {
  for (const s of ['6 pm', '6pm', '6 p.m.', '6.00 pm', '6:00 pm']) assert.equal(parseTime(s).value, 1080, s);
  assert.equal(parseTime('12 am').value, 0);
  assert.equal(parseTime('12 pm').value, 720);
});
test('refused time formats', () => {
  for (const s of ['1330', '930', '9 30', '13 30 pm', '13:30', '13.30', '09.30 am', '01:30 pm', '1 30 pm', '130 pm', '06 pm', '13 pm', '0 am', '6',
    '1.30', '1.30 p.m', '1.30 pm.', '13.30 pm', '24 00', '13 60', 'noon', 'midnight', ''])
    assert.equal(parseTime(s).ok, false, s);
});
test('durations', () => {
  for (const s of ['3 h 44 min', '3h 44min', '3 hours 44 minutes', '3 hour 44 minute', '3 h and 44 min', '224 min'])
    assert.equal(parseDuration(s).value, 224, s);
  for (const s of ['3 hr 44 min', '3 hrs', '3 hs', '44 mins', '44 m', '3:44', '3.5 h', '224', '1 h 75 min', ''])
    assert.equal(parseDuration(s).ok, false, s);
  for (let m = 1; m < 1440; m++) assert.equal(parseDuration(formatDuration(m)).value, m);
});
test('reward tiers, three attempts, one payment', () => {
  const q = fixed('finish', 540, 60);
  [30, 15, 5].forEach((minutes, wrong) => {
    const a = createAttempt(q, createRewardLedger());
    for (let i = 0; i < wrong; i++) assert.equal(a.submit('1.00 am').reward, 0);
    assert.equal(a.submit('10.00 am').reward, minutes);
    assert.equal(a.submit('10.00 am').status, 'closed');
  });
  const ledger = createRewardLedger();
  assert.equal(createAttempt(q, ledger).submit('10.00 am').reward, 30);
  assert.equal(createAttempt(q, ledger).submit('10.00 am').reward, 0);
});
test('answer shown only after the third miss; unclear input is free', () => {
  const a = createAttempt(fixed('finish', 540, 60));
  assert.equal(a.submit('10').attemptsLeft, 3);
  for (let i = 0; i < 2; i++) {
    const r = a.submit('10.00 pm');
    assert.ok(!r.message.includes('10.00') && !r.explanation.length);
  }
  const last = a.submit('1.00 pm');
  assert.equal(last.status, 'failed');
  assert.match(last.message, /10\.00 am/);
  assert.equal(a.submit('10.00 am').reward, 0);
});
test('timeline matches the sketch and counts backwards for starting times', () => {
  const forward = timeline(fixed('finish', 715, 50));
  for (const part of ['11.55 am', '12.00 pm', '12.45 pm', '>5 min<', '>45 min<', '(50 min − 5 min)', 'data-direction="on"'])
    assert.ok(forward.includes(part), part);
  const back = timeline(fixed('start', 715, 50));
  assert.ok(back.includes('data-direction="back"') && !back.includes('data-direction="on"'));
  assert.ok(back.indexOf('11.55 am') < back.indexOf('12.45 pm'));
});
