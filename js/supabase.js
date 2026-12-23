import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY as KEY } from './config.js';

// Read email-link details before the client clears them from the address bar.
const hash = new URLSearchParams(location.hash.slice(1));
export const linkType = hash.get('type');
export const linkError = hash.get('error_description');

function isSecret(key) {
  if (key.startsWith('sb_secret_')) return true;
  try { return JSON.parse(atob(key.split('.')[1])).role === 'service_role'; } catch { return false; }
}
export const setupProblem =
  SUPABASE_URL.includes('YOUR-') || KEY.includes('YOUR-') ? 'Supabase is not set up yet. Add your details to js/config.js.' :
  isSecret(KEY) ? 'js/config.js holds a secret key. Remove it, revoke it in Supabase and use the publishable key.' : '';

export const supabase = setupProblem ? null :
  createClient(SUPABASE_URL, KEY, { auth: { storageKey: 'kv-auth', persistSession: true, autoRefreshToken: true } });

// getUser checks the session with the server, not just browser storage.
export async function currentUser() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
}

export const beforeLogout = [];
export async function logout() {
  try { await Promise.all(beforeLogout.map(task => task())); } catch { /* log out anyway */ }
  try { await supabase.auth.signOut({ scope: 'local' }); }
  finally {
    localStorage.removeItem('kv-auth'); // clear this device even if offline
    location.replace('login.html');
  }
}
