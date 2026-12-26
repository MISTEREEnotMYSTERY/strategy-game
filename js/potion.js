// Asks how much time potion to use, in 5-minute steps.
import { formatDuration } from './maths/time.js';
const $ = s => document.querySelector(s);

export function askPotion(owned, remaining) {
  const max = Math.min(owned, Math.ceil(remaining / 5) * 5);
  if (max <= 0) return Promise.resolve(null);
  let amount = Math.min(5, max);
  const show = () => {
    $('#potionAmount').textContent = formatDuration(amount);
    $('#potionInfo').textContent = `You have ${formatDuration(owned)}. Time left: ${formatDuration(Math.ceil(remaining))}.`;
    $('#potionLess').disabled = amount <= 5;
    $('#potionMore').disabled = amount >= max;
  };
  $('#potionLess').onclick = () => { amount = Math.max(5, Math.ceil(amount / 5) * 5 - 5); show(); };
  $('#potionMore').onclick = () => { amount = Math.min(max, amount + 5); show(); };
  show();
  const dialog = $('#potionDialog');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(done => dialog.addEventListener('close', () => done(dialog.returnValue === 'use' ? amount : null), { once: true }));
}
