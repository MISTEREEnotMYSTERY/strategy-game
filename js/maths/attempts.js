import { parseAnswer } from './answers.js';
import { explain } from './explain.js';
import { wrap, formatTime, formatDuration, sentence } from './time.js';
import { createRewardLedger } from './rewards.js';

export const MAX_ATTEMPTS = 3;
export function hint(q, value) {
  if (q.type === 'duration') {
    if (value % 60 === q.answer % 60) return 'The minutes look right. Count the whole hours again.';
    if (Math.floor(value / 60) === Math.floor(q.answer / 60)) return 'The hours look right. Check the minutes.';
    return 'Count on in jumps: to the next hour, then whole hours, then minutes.';
  }
  if (wrap(value - q.answer) === 720) return 'Check am and pm.';
  if (value % 60 === q.answer % 60) return 'The minutes look right. Check the hour.';
  if (Math.floor(value / 60) === Math.floor(q.answer / 60)) return 'The hour looks right. Check the minutes.';
  return q.type === 'start' ? 'Count backwards: minutes first, then whole hours.' : 'Count on: to the next hour first, then keep going.';
}
export function createAttempt(question, ledger = createRewardLedger()) {
  let used = 0, closed = false;
  return {
    submit(text) {
      const result = (status, message, extra = {}) =>
        ({ status, message, reward: 0, attemptsLeft: MAX_ATTEMPTS - used, explanation: [], ...extra });
      if (closed) return result('closed', 'This question is finished.');
      const answer = parseAnswer(question, text);
      if (!answer.ok) return result('invalid', answer.reason); // no attempt used
      used++;
      if (answer.value === question.answer) {
        closed = true;
        const reward = ledger.grant(question.id, used);
        return result('correct', `Correct! ${reward} minutes off.`, { reward, explanation: explain(question) });
      }
      if (used < MAX_ATTEMPTS) return result('incorrect', `Not yet. ${hint(question, answer.value)}`);
      closed = true;
      const solution = question.type === 'duration' ? formatDuration(question.answer) : formatTime(question.answer);
      return result('failed', sentence(`The answer is ${solution}`), { explanation: explain(question) });
    }
  };
}
