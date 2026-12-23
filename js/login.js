import { supabase, currentUser, setupProblem, linkType, linkError } from './supabase.js';

const $ = s => document.querySelector(s);
const MODES = {
  login: ['Log in', 'Log in'], register: ['Create account', 'Create account'],
  forgot: ['Reset password', 'Email me a reset link'], newpass: ['Choose a new password', 'Save password']
};
const ERRORS = {
  invalid_credentials: 'That email or password is not right.',
  email_not_confirmed: 'Confirm your email first. Check your inbox.',
  user_already_exists: 'That email already has an account. Try logging in.',
  weak_password: 'Choose a stronger password.',
  same_password: 'Choose a password you have not just used.',
  email_address_invalid: 'That email address cannot be used.',
  email_address_not_authorized: 'Supabase cannot email this address yet. Ask your teacher.',
  over_email_send_rate_limit: 'Too many emails were sent. Try again later.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes.',
  signup_disabled: 'New accounts are turned off.'
};
let mode = 'login';

function say(text, good = false) {
  $('#msg').textContent = text;
  $('#msg').className = good ? 'good' : '';
}
function show(next) {
  mode = next;
  const [title, action] = MODES[mode];
  $('#title').textContent = title;
  $('#submit').textContent = action;
  const fields = { email: mode !== 'newpass', password: mode !== 'forgot', again: mode === 'register' || mode === 'newpass' };
  for (const [id, on] of Object.entries(fields)) {
    $(`#${id === 'password' ? 'pass' : id}Row`).hidden = !on;
    $(`#${id}`).disabled = !on;
    $(`#${id}`).required = on;
    if (id !== 'email') $(`#${id}`).value = '';
  }
  const fresh = fields.again;
  $('#password').autocomplete = fresh ? 'new-password' : 'current-password';
  $('#password').minLength = fresh ? 8 : 0;
  $('#passLabel').textContent = fresh ? 'Password (at least 8 characters)' : 'Password';
  say('');
}
const enter = () => location.replace('index.html');

async function send(email, password) {
  const redirect = new URL('login.html', location.href).href;
  if (mode === 'login') return supabase.auth.signInWithPassword({ email, password });
  if (mode === 'register') return supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
  if (mode === 'forgot') return supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect });
  return supabase.auth.updateUser({ password });
}

document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => show(b.dataset.mode));
$('#auth').onsubmit = async e => {
  e.preventDefault();
  if (setupProblem) return say(setupProblem);
  const password = $('#password').value;
  if (!$('#again').disabled && password !== $('#again').value) return say('The passwords do not match.');
  $('#submit').disabled = true;
  say('Please wait…', true);
  try {
    const { data, error } = await send($('#email').value.trim(), password);
    if (error) say(ERRORS[error.code] || (error.name === 'AuthRetryableFetchError' ? 'Cannot reach the server. Check your internet.' : error.message));
    else if (mode === 'forgot') say('If that email has an account, a reset link is on its way.', true);
    else if (mode === 'register' && !data.session) say('Check your email to confirm your account.', true);
    else enter();
  } catch {
    say('Something went wrong. Please try again.');
  } finally {
    $('#submit').disabled = false;
  }
};

show('login');
if (setupProblem) say(setupProblem);
else {
  supabase.auth.onAuthStateChange(event => { if (event === 'PASSWORD_RECOVERY' && mode !== 'newpass') show('newpass'); });
  if (linkError) say(`${linkError}. Request a new link.`);
  else {
    const user = await currentUser();
    if (user && linkType === 'recovery') { if (mode !== 'newpass') show('newpass'); }
    else if (user) enter();
  }
}
