/* Accounts (Supabase): sign in / sign out in the nav, and sync of everything this site saves
   (localStorage keys that start with "tre-") to the signed-in person's account.
   Settings come from the Netlify function auth-config (private env vars), or, for local testing
   only, from auth-config.local.json (git-ignored). Without settings the site still works on-device. */
(function () {
  'use strict';
  var SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/dist/umd/supabase.js';
  var PREFIX = 'tre-', SKIP = { 'tre-schedule-view': 1 };
  var TABLE = 'user_data';
  var state = { client: null, user: null, ready: false, pushTimer: null, applying: false };
  var listeners = [];

  function syncKeys() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(PREFIX) === 0 && !SKIP[k]) out[k] = localStorage.getItem(k);
    }
    return out;
  }
  function clearLocal() {
    Object.keys(syncKeys()).forEach(function (k) { localStorage.removeItem(k); });
  }

  /* ---------- watch local saves and push them (debounced) ---------- */
  var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;
  function touched(key) {
    if (state.applying || !state.user || typeof key !== 'string' || key.indexOf(PREFIX) !== 0 || SKIP[key]) return;
    clearTimeout(state.pushTimer);
    state.pushTimer = setTimeout(push, 1200);
  }
  Storage.prototype.setItem = function (k, v) { rawSet.call(this, k, v); if (this === window.localStorage) touched(k); };
  Storage.prototype.removeItem = function (k) { rawRemove.call(this, k); if (this === window.localStorage) touched(k); };

  function push() {
    if (!state.client || !state.user) return Promise.resolve();
    clearTimeout(state.pushTimer);
    return state.client.from(TABLE).upsert({ user_id: state.user.id, data: syncKeys(), updated_at: new Date().toISOString() })
      .then(function (r) { if (r.error) console.warn('[account] save failed:', r.error.message); });
  }

  /* first sign-in on this device: account data wins if it has any; otherwise upload what is here */
  function pull() {
    return state.client.from(TABLE).select('data').eq('user_id', state.user.id).maybeSingle().then(function (r) {
      if (r.error) { console.warn('[account] load failed:', r.error.message); return; }
      var cloud = r.data && r.data.data;
      var mark = 'tre-sync-' + state.user.id;
      if (cloud && Object.keys(cloud).length) {
        var local = syncKeys(), changed = false;
        state.applying = true;
        Object.keys(local).forEach(function (k) { if (!(k in cloud)) { localStorage.removeItem(k); changed = true; } });
        Object.keys(cloud).forEach(function (k) { if (local[k] !== cloud[k]) { localStorage.setItem(k, cloud[k]); changed = true; } });
        state.applying = false;
        // newer data from the account (another device): reload once so the page shows it
        var last = +sessionStorage.getItem(mark) || 0;
        if (changed && Date.now() - last > 5000) { sessionStorage.setItem(mark, String(Date.now())); location.reload(); return; }
      } else {
        return push();
      }
    });
  }

  /* ---------- nav: Sign in link, or the account button + menu ---------- */
  function initials(u) {
    var n = (u.user_metadata && u.user_metadata.full_name) || u.email || '?';
    return n.trim().split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase();
  }
  function renderNav() {
    var hero = document.getElementById('hero-account'); // home page button: Sign in / My profile
    if (hero) { hero.href = state.user ? 'profile.html' : 'login.html'; hero.querySelector('.hero-account-text').textContent = state.user ? 'My profile' : 'Sign in'; }
    var u = state.user;
    document.querySelectorAll('.acct-nav, .acct-menu').forEach(function (n) { n.remove(); });
    var nav = document.querySelector('.topbar .nav'), panel = document.getElementById('menu-panel');
    var here = location.pathname.split('/').pop() === 'login.html';
    if (!u) {
      if (nav) nav.insertAdjacentHTML('beforeend', '<a class="nav-link acct-nav acct-signin' + (here ? ' is-active' : '') + '" href="login.html">Sign in</a>');
      if (panel) panel.insertAdjacentHTML('afterbegin', '<a class="acct-menu" href="login.html">Sign in / Create account</a>');
      return;
    }
    var name = (u.user_metadata && u.user_metadata.full_name) || u.email;
    if (nav) {
      nav.insertAdjacentHTML('beforeend',
        '<div class="acct-nav acct-wrap"><button type="button" class="acct-btn" aria-haspopup="true" aria-expanded="false" title="Your account">' +
        (u.user_metadata && u.user_metadata.avatar_url ? '<img class="acct-img" src="' + esc(u.user_metadata.avatar_url) + '" alt="">' : '<span class="acct-av">' + esc(initials(u)) + '</span>') + '</button>' +
        '<div class="acct-pop" hidden><p class="acct-who"><strong>' + esc(name) + '</strong><span>' + esc(u.email) + '</span></p>' +
        '<p class="acct-sync">Your data is saved to your account.</p>' +
        '<a class="acct-prof" href="profile.html">My profile</a>' +
        '<button type="button" class="acct-out">Sign out</button></div></div>');
      var wrap = nav.querySelector('.acct-wrap'), btn = wrap.querySelector('.acct-btn'), pop = wrap.querySelector('.acct-pop');
      btn.addEventListener('click', function (e) { e.stopPropagation(); pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); });
      document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
    }
    if (panel) panel.insertAdjacentHTML('afterbegin', '<p class="acct-menu acct-menu-who">Signed in as <strong>' + esc(name) + '</strong></p><a class="acct-menu" href="profile.html">My profile</a>');
    if (panel) panel.insertAdjacentHTML('beforeend', '<button type="button" class="acct-menu acct-out">Sign out</button>');
    document.querySelectorAll('.acct-out').forEach(function (b) { b.addEventListener('click', signOut); });
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function signOut() {
    if (!state.client) return;
    push().then(function () { return state.client.auth.signOut(); }).then(function () {
      state.applying = true; clearLocal(); state.applying = false; // nothing personal stays on a shared device
      sessionStorage.clear();
      location.href = 'index.html';
    });
  }

  /* ---------- start ---------- */
  function getConfig() {
    return fetch('/.netlify/functions/auth-config', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (c) { if (!c.url || !c.key) throw 0; return c; })
      .catch(function () {
        if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return null;
        return fetch('auth-config.local.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      });
  }
  function loadSdk() {
    if (window.supabase) return Promise.resolve();
    return new Promise(function (ok, fail) { var s = document.createElement('script'); s.src = SDK; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  }
  function isAdmin() { return !!(state.user && state.user.app_metadata && state.user.app_metadata.role === 'admin'); }
  function markAdmin() { document.documentElement.classList.toggle('is-admin', isAdmin()); markMember(!!state.user); }

  /* Members only: signed-out visitors can use the first section of Home and the Leaf form.
     Goals, Budget and Schedule show a sign-in card instead. */
  var LOCKED = { 'goals.html': 'Goals', 'budget.html': 'Budget', 'schedule.html': 'Schedule' };
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  function markMember(on) {
    var root = document.documentElement;
    root.classList.toggle('is-signed-in', on);
    root.classList.toggle('is-locked', !on && !!LOCKED[page]);
    if (!on && LOCKED[page] && !document.getElementById('members-lock')) {
      var main = document.querySelector('main');
      if (main) main.insertAdjacentHTML('beforeend',
        '<section class="frost members-lock" id="members-lock" aria-labelledby="members-lock-title">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>' +
        '<h1 id="members-lock-title">Sign in to use <span class="h-script">' + LOCKED[page] + '</span></h1>' +
        '<p>Create a free account to plan your goals, budget and schedule. Everything you add is saved to your account.</p>' +
        '<div class="members-lock-btns"><a class="b-btn" href="login.html">Sign in</a><a class="b-btn b-btn-ghost" href="login.html?mode=up">Create account</a></div>' +
        '</section>');
    }
  }
  // first guess before Supabase answers: a saved session means "probably signed in" (avoids a flash)
  (function () {
    var has = false;
    try { for (var i = 0; i < localStorage.length; i++) if (/^sb-.+-auth-token$/.test(localStorage.key(i))) { has = true; break; } } catch (e) { /* blocked */ }
    markMember(has);
  })();
  function done() { state.ready = true; markAdmin(); renderNav(); listeners.splice(0).forEach(function (f) { f(api); }); }

  var api = window.TREAuth = {
    get client() { return state.client; }, get user() { return state.user; }, get ready() { return state.ready; },
    get isAdmin() { return isAdmin(); },
    token: function () { return state.client ? state.client.auth.getSession().then(function (r) { return r.data.session ? r.data.session.access_token : ''; }) : Promise.resolve(''); },
    configured: false,
    onReady: function (f) { if (state.ready) f(api); else listeners.push(f); },
    push: push, signOut: signOut
  };

  renderNav();
  getConfig().then(function (cfg) {
    if (!cfg || !cfg.url || !cfg.key) return done();
    return loadSdk().then(function () {
      api.configured = true;
      state.client = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      return state.client.auth.getSession().then(function (r) {
        state.user = r.data.session ? r.data.session.user : null;
        state.client.auth.onAuthStateChange(function (ev, session) {
          var was = state.user && state.user.id;
          state.user = session ? session.user : null;
          markAdmin();
          if ((state.user && state.user.id) !== was) { renderNav(); if (state.user) pull(); }
          else if (ev === 'USER_UPDATED') renderNav(); // new name or photo
        });
        return state.user ? pull() : null;
      });
    }).catch(function (e) { console.warn('[account] sign-in unavailable:', e && e.message || e); }).then(done);
  });
  window.addEventListener('pagehide', function () { if (state.pushTimer) push(); });
})();
