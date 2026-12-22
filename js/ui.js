const BUILDINGS = [['🏠', 'House'], ['🌾', 'Farm'], ['🪚', 'Sawmill'], ['⛏️', 'Quarry'], ['📚', 'Academy']];
const $ = s => document.querySelector(s);

export function setupUI({ onZoom, onReset, onShadows, onMotion }) {
  let timer;
  const toast = text => {
    $('#toast').textContent = text;
    $('#toast').style.display = 'block';
    clearTimeout(timer);
    timer = setTimeout(() => $('#toast').style.display = 'none', 2500);
  };
  BUILDINGS.forEach(([icon, name]) => {
    const b = document.createElement('button');
    b.innerHTML = `<span>${icon}</span>${name}`;
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      document.querySelectorAll('#buildings button').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      toast(`${name} selected. Building comes in a later stage.`);
    };
    $('#buildings').append(b);
  });
  document.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => onZoom(+b.dataset.zoom));
  $('#settingsBtn').onclick = () => $('#settings').showModal();
  $('#recentre').onclick = () => { onReset(); $('#settings').close(); };
  $('#shadows').onchange = e => onShadows(e.target.checked);
  $('#motion').onchange = e => onMotion(e.target.checked);
}
