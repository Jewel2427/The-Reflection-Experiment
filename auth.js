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
  // "goals.html", "/goals" and "/goals/" all mean the Goals page (Netlify serves short addresses too)
  function pageName() { return ((location.pathname.replace(/\/+$/, '').split('/').pop()) || 'index').toLowerCase().replace(/\.html$/, ''); }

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
    try { rawSet.call(localStorage, dirtyKey(), '1'); } catch (e) { /* blocked */ } // not yet saved to the account
    clearTimeout(state.pushTimer);
    state.pushTimer = setTimeout(push, 1200);
  }
  function dirtyKey() { return 'acct-unsaved-' + (state.user ? state.user.id : ''); }
  // leaving the page before the 1.2s timer fires: save right away
  function flush() { if (state.pushTimer) push(); }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  Storage.prototype.setItem = function (k, v) { rawSet.call(this, k, v); if (this === window.localStorage) touched(k); };
  Storage.prototype.removeItem = function (k) { rawRemove.call(this, k); if (this === window.localStorage) touched(k); };

  function push() {
    if (!state.client || !state.user) return Promise.resolve();
    clearTimeout(state.pushTimer); state.pushTimer = null;
    var payload = syncKeys();
    return state.client.from(TABLE).upsert({ user_id: state.user.id, data: payload, updated_at: new Date().toISOString() })
      .then(function (r) {
        if (r.error) { console.warn('[account] save failed:', r.error.message); return; }
        // clear the "unsaved" mark only if nothing changed while saving
        if (JSON.stringify(syncKeys()) === JSON.stringify(payload)) { try { rawRemove.call(localStorage, dirtyKey()); } catch (e) { /* blocked */ } }
      });
  }

  /* first sign-in on this device: account data wins if it has any; otherwise upload what is here */
  function pull() {
    // this device has changes that never reached the account (page closed mid-save): keep them and save now
    if (localStorage.getItem(dirtyKey())) return push();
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
    var here = pageName() === 'login';
    if (!u) {
      if (nav) nav.insertAdjacentHTML('beforeend', '<a class="nav-link acct-nav acct-signin' + (here ? ' is-active' : '') + '" href="login.html">Sign in</a>');
      if (panel) panel.insertAdjacentHTML('afterbegin', '<a class="acct-menu" href="login.html">Sign in / Create account</a>');
      return;
    }
    var name = (u.user_metadata && u.user_metadata.full_name) || u.email;
    var pic = u.user_metadata && u.user_metadata.avatar_url
      ? '<img class="acct-img" src="' + esc(u.user_metadata.avatar_url) + '" alt="">'
      : '<span class="acct-av">' + esc(initials(u)) + '</span>';
    // profile lives in the side menu: photo, name, email -> My profile
    if (panel) panel.insertAdjacentHTML('afterbegin',
      '<a class="acct-menu acct-card' + (pageName() === 'profile' ? ' is-here' : '') + '" href="profile.html">' +
      '<span class="acct-card-pic">' + pic + '</span>' +
      '<span class="acct-card-txt"><strong>' + esc(name) + '</strong><span>' + esc(u.email) + '</span><em>My profile &rsaquo;</em></span></a>');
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
  /* Supabase project address + PUBLISHABLE key. Both are public by design (every visitor's browser
     receives them); data is protected by row-level security. Never put a secret key (sb_secret_...) here. */
  var PUBLIC_CONFIG = { url: 'https://wmbxfsvltjbtbsrxtdrh.supabase.co', key: 'sb_publishable_-0uomVv0bhrDBfFMB62CoA_NfEQiQIP' };
  function getConfig() { return Promise.resolve(PUBLIC_CONFIG); }

  function loadSdk() {
    if (window.supabase) return Promise.resolve();
    return new Promise(function (ok, fail) { var s = document.createElement('script'); s.src = SDK; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  }
  function isAdmin() { return !!(state.user && state.user.app_metadata && state.user.app_metadata.role === 'admin'); }
  function markAdmin() { document.documentElement.classList.toggle('is-admin', isAdmin()); markMember(!!state.user); }

  /* Members only: signed-out visitors can use the first section of Home and the Leaf form.
     Goals, Budget and Schedule show a sign-in card instead. */
  var LOCKED = { goals: 'Goals', budget: 'Budget', schedule: 'Schedule' };
  var page = pageName();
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
