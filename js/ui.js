import { BUILDINGS } from './buildings.js';
const $ = s => document.querySelector(s);
let timer;
export function toast(text) {
  $('#toast').textContent = text;
  $('#toast').style.display = 'block';
  clearTimeout(timer);
  timer = setTimeout(() => $('#toast').style.display = 'none', 2500);
}

export function setupUI({ onZoom, onReset, onShadows, onMotion, getPlacement, getQuote }) {
  const open = show => {
    $('#buildList').hidden = !show;
    $('#buildToggle').setAttribute('aria-expanded', String(show));
  };
  $('#buildToggle').onclick = () => {
    [...$('#buildList').children].forEach((button, i) => { // show how many are built
      const type = Object.keys(BUILDINGS)[i], { used, max } = getPlacement().count(type);
      button.innerHTML = `<span>${BUILDINGS[type].icon}</span>${BUILDINGS[type].name}<br>${used}/${max}<br><small>${getQuote(type).text}</small>`;
      button.disabled = used >= max;
    });
    open($('#buildList').hidden);
  };
  for (const [type, def] of Object.entries(BUILDINGS)) {
    const b = document.createElement('button');
    b.innerHTML = `<span>${def.icon}</span>${def.name}`;
    b.onclick = () => { open(false); getPlacement().start(type); };
    $('#buildList').append(b);
  }
  $('#multi').onclick = () => { open(false); getPlacement().multiMove(); };
  $('#multiUp').onclick = () => { open(false); getPlacement().multiUpgrade(); };
  let current = null;
  const rotate = () => { if (!getPlacement().rotate()) toast('No room to rotate here. Move it first.'); };
  $('#ok').onclick = () => getPlacement().confirm();
  $('#cancel').onclick = $('#close').onclick = () => getPlacement().cancel();
  $('#turn').onclick = $('#rotate').onclick = rotate;
  $('#move').onclick = () => getPlacement().move();
  $('#remove').onclick = () => {
    $('#confirmText').textContent = `Remove this ${BUILDINGS[current.type].name}?${current.status === 'constructing' ? ' You get 80% of the cost back.' : ''}`;
    $('#confirmRemove').returnValue = '';
    $('#confirmRemove').showModal();
  };
  $('#confirmRemove').onclose = e => { if (e.target.returnValue === 'yes') getPlacement().remove(current.id); };
  addEventListener('keydown', e => {
    if ($('dialog[open]')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') getPlacement().cancel();
    else if (k === 'r') rotate();
    else if (k === 'enter' && e.target.tagName !== 'BUTTON') getPlacement().confirm();
  });
  document.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => onZoom(+b.dataset.zoom));
  $('#settingsBtn').onclick = () => $('#settings').showModal();
  $('#recentre').onclick = () => { onReset(); $('#settings').close(); };
  $('#shadows').onchange = e => onShadows(e.target.checked);
  $('#motion').onchange = e => onMotion(e.target.checked);

  return function showState({ draft, selected, issue }) {
    current = selected;
    $('#placebar').hidden = !draft;
    $('#panel').hidden = !selected;
    if (draft) {
      // A draft with a level is an existing building being moved, which is free.
      const price = draft.level ? null : getQuote(draft.type);
      $('#placeMsg').textContent = issue ? `✖ ${issue}` : `✔ ${BUILDINGS[draft.type].name}${price ? `: ${price.text}` : ''}`;
      $('#ok').textContent = price ? 'Start construction' : 'Confirm move';
      $('#ok').disabled = !!issue || price?.ok === false;
    }
    if (selected) {
      const def = BUILDINGS[selected.type];
      $('#pName').textContent = `${def.icon} ${def.name}`;
      $('#pDesc').textContent = def.desc;
      $('#pProd').textContent = def.production;
      $('#pLevel').textContent = `Level ${selected.level}`;
      $('#pStatus').textContent = selected.status === 'complete' ? 'Built' : selected.status;
    }
  };
}
