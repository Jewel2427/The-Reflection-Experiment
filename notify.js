/* Tree notifications (owner only).
   Nothing shows for visitors: the bell and the Tree link appear only on a device
   where the owner unlocked the Tree page with their passcode.
   Names come from /api/leaves (a private Netlify function); the passcode is checked there. */
(function () {
  'use strict';
  var PASS_KEY = 'tre-tree-pass', SEEN_KEY = 'tre-tree-seen', POLL_MS = 60000;
  var DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);

  function getPass() { return localStorage.getItem(PASS_KEY) || sessionStorage.getItem(PASS_KEY) || ''; }
  function setPass(p, remember) {
    localStorage.removeItem(PASS_KEY); sessionStorage.removeItem(PASS_KEY);
    (remember ? localStorage : sessionStorage).setItem(PASS_KEY, p);
  }
  function clearPass() { localStorage.removeItem(PASS_KEY); sessionStorage.removeItem(PASS_KEY); }
  function getSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || null; } catch (e) { return null; } }
  function setSeen(ids) { localStorage.setItem(SEEN_KEY, JSON.stringify(ids)); }

  /* Sample names for local preview only (http://localhost/...?demo) */
  var demoLeaves = [
    { id: 'd1', first: 'Maria', last: 'Santos', date: '2026-12-10T09:12:00Z' },
    { id: 'd2', first: 'Paolo', last: 'Reyes', date: '2026-12-11T14:30:00Z' },
    { id: 'd3', first: 'Angela', last: 'Bautista', date: '2026-12-12T08:05:00Z' },
    { id: 'd4', first: 'Miguel', last: 'Garcia', date: '2026-12-13T19:45:00Z' },
    { id: 'd5', first: 'Kristine', last: 'Villanueva', date: '2026-12-14T11:20:00Z' }
  ];

  function fetchLeaves(pass) {
    if (DEMO) {
      return new Promise(function (res, rej) {
        setTimeout(function () { pass === 'demo' ? res({ leaves: demoLeaves.slice().reverse(), updated: new Date().toISOString() }) : rej({ code: 'wrong_passcode' }); }, 300);
      });
    }
    return fetch('/api/leaves', { headers: { 'x-tree-passcode': pass }, cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) throw { code: body.error || (r.status === 404 ? 'not_deployed' : 'error'), status: r.status };
        return body;
      });
    }, function () { throw { code: 'offline' }; });
  }

  /* ---------- bell ---------- */
  var bell, badge, panel, list, toast, timer, unseen = [];

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function addTreeLinks() {
    var nav = document.querySelector('.nav'), menu = document.getElementById('menu-panel');
    var onTree = /tree\.html$/.test(location.pathname);
    if (nav && !nav.querySelector('[href="tree.html"]')) {
      var a = el('a', 'nav-link' + (onTree ? ' is-active' : ''), 'Tree'); a.href = 'tree.html';
      var inq = nav.querySelector('[href*="#inquiry"]'); nav.insertBefore(a, inq);
    }
    if (menu && !menu.querySelector('[href="tree.html"]')) {
      var m = el('a', null, 'Tree'); m.href = 'tree.html';
      var inq2 = menu.querySelector('[href*="#inquiry"]'); menu.insertBefore(m, inq2);
    }
  }

  function buildBell() {
    if (bell) return;
    var menuWrap = document.querySelector('.topbar .menu');
    if (!menuWrap) return;
    var wrap = el('div', 'notify');
    bell = el('button', 'notify-btn'); bell.type = 'button';
    bell.setAttribute('aria-label', 'Notifications'); bell.title = 'Notifications';
    bell.setAttribute('aria-expanded', 'false'); bell.setAttribute('aria-controls', 'notify-panel');
    bell.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-1.7 1.7A1 1 0 0 0 4 19.4h16a1 1 0 0 0 .7-1.7Z"/></svg>';
    badge = el('span', 'notify-badge'); badge.hidden = true; bell.appendChild(badge);

    panel = el('div', 'notify-panel'); panel.id = 'notify-panel'; panel.hidden = true;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'New leaves');
    panel.appendChild(el('strong', 'notify-title', 'Notifications'));
    list = el('ul', 'notify-list'); panel.appendChild(list);
    var link = el('a', 'notify-link', 'Open the Tree →'); link.href = 'tree.html'; panel.appendChild(link);

    toast = el('div', 'notify-toast'); toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite'); toast.hidden = true;

    wrap.append(bell, panel, toast);
    menuWrap.insertBefore(wrap, menuWrap.firstChild);

    bell.addEventListener('click', function (e) { e.stopPropagation(); togglePanel(panel.hidden); });
    toast.addEventListener('click', function () { togglePanel(true); });
    document.addEventListener('click', function (e) { if (!panel.hidden && !e.target.closest('.notify')) togglePanel(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { togglePanel(false); bell.focus(); } });
  }

  function togglePanel(open) {
    panel.hidden = !open; bell.setAttribute('aria-expanded', open); toast.hidden = true;
    if (!open && unseen.length) { markSeen(); }
  }

  function renderPanel() {
    list.textContent = '';
    if (!unseen.length) { list.appendChild(el('li', 'notify-empty', 'No new leaves. You are all caught up.')); }
    unseen.forEach(function (l) {
      var li = el('li', 'notify-item');
      li.append(el('span', 'notify-leaf', '🌱'));
      var t = el('div');
      t.append(el('strong', null, 'A new leaf has sprouted!'), el('span', null, [l.last, l.first].filter(Boolean).join(', ')));
      li.appendChild(t); list.appendChild(li);
    });
    badge.hidden = !unseen.length;
    badge.textContent = unseen.length > 9 ? '9+' : String(unseen.length);
    bell.setAttribute('aria-label', unseen.length ? 'Notifications, ' + unseen.length + ' new' : 'Notifications');
    bell.classList.toggle('has-new', unseen.length > 0);
  }

  var allIds = [];
  function markSeen(ids) { if (ids) allIds = ids; setSeen(allIds); unseen = []; if (bell) renderPanel(); }

  function showToast(n) {
    toast.textContent = '';
    toast.append(el('span', 'notify-leaf', '🌱'), el('strong', null, 'A new leaf has sprouted!'));
    if (n > 1) toast.appendChild(el('span', 'notify-more', '+' + (n - 1) + ' more'));
    toast.hidden = false;
    clearTimeout(showToast.t); showToast.t = setTimeout(function () { toast.hidden = true; }, 7000);
  }

  function check() {
    var pass = getPass(); if (!pass) return Promise.resolve();
    return fetchLeaves(pass).then(function (data) {
      var leaves = data.leaves || [];
      allIds = leaves.map(function (l) { return l.id; });
      var seen = getSeen();
      if (!seen) { setSeen(allIds); seen = allIds; } // first time: nothing counts as new
      var before = unseen.length;
      unseen = leaves.filter(function (l) { return seen.indexOf(l.id) === -1; });
      renderPanel();
      if (unseen.length > before) showToast(unseen.length - before);
      document.dispatchEvent(new CustomEvent('tree:leaves', { detail: data }));
    }, function (err) {
      if (err && err.code === 'wrong_passcode') { clearPass(); stop(); }
    });
  }

  function start() {
    if (!getPass()) return;
    addTreeLinks(); buildBell();
    check();
    clearInterval(timer);
    timer = setInterval(function () { if (!document.hidden) check(); }, POLL_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  }
  function stop() {
    clearInterval(timer);
    var n = document.querySelector('.notify'); if (n) n.remove(); bell = null;
    document.querySelectorAll('.nav [href="tree.html"], #menu-panel [href="tree.html"]').forEach(function (a) { a.remove(); });
  }

  /* demo helper: simulate a new submission in local preview */
  function demoSprout(first, last) {
    if (!DEMO) return;
    demoLeaves.push({ id: 'd' + Date.now(), first: first || 'Bea', last: last || 'Mendoza', date: new Date().toISOString() });
    return check();
  }

  window.TreeNotify = { getPass: getPass, setPass: setPass, clearPass: clearPass, fetchLeaves: fetchLeaves, start: start, stop: stop, check: check, markSeen: function (ids) { markSeen(ids); }, demoSprout: demoSprout, isDemo: DEMO };
  start();
})();
