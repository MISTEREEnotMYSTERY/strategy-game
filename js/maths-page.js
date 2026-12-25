import { generateQuestion, LEVELS } from './maths/questions.js';
import { timeline } from './maths/timeline.js';
import { createAttempt } from './maths/attempts.js';
import { createRewardLedger, DEFAULT_TIERS } from './maths/rewards.js';

const $ = s => document.querySelector(s);
let attempt, question, total = 0;
for (const [value, level] of Object.entries(LEVELS)) $('#level').add(new Option(`${value}: ${level.name}`, value));

function next() {
  const typed = $('#tiers').value.split(',').map(Number);
  const tiers = typed.length === 3 && typed.every(n => n >= 0) ? typed : DEFAULT_TIERS;
  question = generateQuestion({ level: $('#level').value, type: $('#type').value || undefined, crossing: $('#crossing').value || undefined });
  attempt = createAttempt(question, createRewardLedger(tiers));
  $('#prompt').textContent = question.prompt;
  $('#answer').placeholder = question.type === 'duration' ? 'e.g. 3 h 44 min' : 'e.g. 1.30 pm or 13 30';
  $('#answer').value = $('#msg').textContent = '';
  $('#timeline').innerHTML = $('#explain').textContent = '';
}
$('#new').onclick = next;
$('#form').onsubmit = e => {
  e.preventDefault();
  const r = attempt.submit($('#answer').value);
  total += r.reward;
  $('#total').textContent = total;
  $('#msg').textContent = r.status === 'incorrect' ? `${r.message} (${r.attemptsLeft} left)` : r.message;
  $('#msg').className = r.status === 'correct' ? 'good' : '';
  if (r.explanation.length) {
    $('#timeline').innerHTML = timeline(question);
    $('#explain').textContent = r.explanation.at(-1);
  }
};
next();
