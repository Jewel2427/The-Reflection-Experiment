/* Sign in / create account / forgot password / set a new password (Supabase Auth). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var mode = 'in'; // in | up | forgot | reset
  var form = $('auth-form'), msg = $('auth-msg'), submit = $('auth-submit');

  function say(text, kind) { msg.textContent = text; msg.className = 'auth-msg' + (kind ? ' is-' + kind : ''); msg.hidden = !text; }
  function setMode(m) {
    mode = m; say('');
    var up = m === 'up', forgot = m === 'forgot', reset = m === 'reset';
    $('tab-in').setAttribute('aria-selected', String(m === 'in'));
    $('tab-up').setAttribute('aria-selected', String(up));
    document.querySelector('.auth-tabs').hidden = forgot || reset;
    $('row-name').hidden = !up;
    $('row-email').hidden = reset;
    $('row-pass').hidden = forgot;
    $('auth-forgot').hidden = m !== 'in';
    $('a-pass').autocomplete = up || reset ? 'new-password' : 'current-password';
    $('auth-title').innerHTML = up ? 'Create your <span class="h-script">account</span>' : forgot ? 'Reset your <span class="h-script">password</span>' : reset ? 'Choose a new <span class="h-script">password</span>' : 'Welcome <span class="h-script">back</span>';
    $('auth-lead').textContent = up ? 'Free and private. Your budget, goals and schedule will follow you to any device.'
      : forgot ? "Enter your email and we'll send you a link to set a new password."
      : reset ? 'Type a new password for your account.'
      : 'Sign in to keep your budget, goals and schedule saved to your account, on any device.';
    submit.textContent = up ? 'Create account' : forgot ? 'Send reset link' : reset ? 'Save new password' : 'Sign in';
  }
  $('tab-in').addEventListener('click', function () { setMode('in'); });
  $('tab-up').addEventListener('click', function () { setMode('up'); });
  if (/[?&]mode=up\b/.test(location.search)) setMode('up');
  $('auth-forgot').addEventListener('click', function () { setMode('forgot'); $('a-email').focus(); });
  $('a-eye').addEventListener('click', function () {
    var show = $('a-pass').type === 'password';
    $('a-pass').type = show ? 'text' : 'password';
    this.textContent = show ? 'Hide' : 'Show'; this.setAttribute('aria-pressed', String(show));
    this.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  });

  function friendly(e) {
    var t = (e && e.message) || 'Something went wrong. Please try again.';
    if (/invalid login/i.test(t)) return 'That email and password don\u2019t match. Try again or reset your password.';
    if (/email not confirmed/i.test(t)) return 'Please confirm your email first. Check your inbox for the link we sent.';
    if (/already registered|already been registered/i.test(t)) return 'There\u2019s already an account with this email. Sign in instead.';
    if (/rate limit|too many/i.test(t)) return 'Too many tries. Please wait a minute and try again.';
    if (/failed to fetch|network/i.test(t)) return 'Can\u2019t reach the server. Check your internet and try again.';
    return t;
  }
  function finish(text) { form.hidden = true; document.querySelector('.auth-tabs').hidden = true; $('auth-done-text').textContent = text; $('auth-done').hidden = false; }

  TREAuth.onReady(function (auth) {
    if (!auth.configured) { form.hidden = true; document.querySelector('.auth-tabs').hidden = true; $('auth-off').hidden = false; return; }
    var sb = auth.client;
    if (/type=recovery/.test(location.hash)) setMode('reset');
    sb.auth.onAuthStateChange(function (ev) { if (ev === 'PASSWORD_RECOVERY') setMode('reset'); });
    if (auth.user && mode !== 'reset') finish('You\u2019re signed in as ' + auth.user.email + '.');

    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); say('');
      var email = $('a-email').value.trim(), pass = $('a-pass').value, name = $('a-name').value.trim();
      if (mode !== 'reset' && !/^\S+@\S+\.\S+$/.test(email)) { say('Please enter a valid email.', 'err'); $('a-email').focus(); return; }
      if (mode !== 'forgot' && pass.length < 8) { say('Your password needs at least 8 characters.', 'err'); $('a-pass').focus(); return; }
      if (mode === 'up' && !name) { say('Please tell us your name.', 'err'); $('a-name').focus(); return; }
      submit.disabled = true; var label = submit.textContent; submit.textContent = 'Please wait\u2026';
      var back = location.origin + location.pathname;
      var job = mode === 'in' ? sb.auth.signInWithPassword({ email: email, password: pass })
        : mode === 'up' ? sb.auth.signUp({ email: email, password: pass, options: { data: { full_name: name }, emailRedirectTo: back } })
        : mode === 'forgot' ? sb.auth.resetPasswordForEmail(email, { redirectTo: back })
        : sb.auth.updateUser({ password: pass });
      job.then(function (r) {
        if (r.error) throw r.error;
        if (mode === 'in') { location.href = 'index.html'; return; }
        if (mode === 'up') return r.data.session ? (location.href = 'index.html') : finish('Almost there! We sent a confirmation link to ' + email + '. Open it to finish creating your account.');
        if (mode === 'forgot') return finish('If there\u2019s an account for ' + email + ', a reset link is on its way. Check your inbox.');
        finish('Your new password is saved. You\u2019re signed in.');
      }).catch(function (e) { say(friendly(e), 'err'); })
        .then(function () { submit.disabled = false; submit.textContent = label; });
    });
  });
})();
