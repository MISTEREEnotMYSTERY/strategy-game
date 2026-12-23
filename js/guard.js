import { supabase, currentUser, logout } from './supabase.js';

const user = await currentUser();
if (!user) location.replace('login.html');
else {
  document.documentElement.dataset.user = user.id;
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') location.replace('login.html');
    else if (session && session.user.id !== user.id) location.reload();
  });
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  document.querySelector('#who').textContent = `Signed in as ${user.email}`;
  document.querySelector('#logout').onclick = logout;
  await import('./main.js');
}
