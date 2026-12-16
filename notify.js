/* Tree notifications: a bell in the nav that pops "A new leaf has sprouted!" when a new
   inquiry form is sent. Names come from /api/leaves (a Netlify function that keeps the
   form account key private). "Seen" names are remembered per device. */
(function () {
  'use strict';
  var SEEN_KEY = 'tre-tree-seen', POLL_MS = 60000;
  var DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);

  function getSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || null; } catch (e) { return null; } }
  function setSeen(ids) { try { localStorage.setItem(SEEN_KEY, JSON.stringify(ids)); } catch (e) { /* blocked */ } }

  /* Sample names for local preview only (http://localhost/...?demo) */
  var demoLeaves = [
    { id: 'd1', first: 'Maria', last: 'Santos', date: '2026-12-10T09:12:00Z' },
    { id: 'd2', first: 'Paolo', last: 'Reyes', date: '2026-12-11T14:30:00Z' },
    { id: 'd3', first: 'Angela', last: 'Bautista', date: '2026-12-12T08:05:00Z' },
    { id: 'd4', first: 'Miguel', last: 'Garcia', date: '2026-12-13T19:45:00Z' },
    { id: 'd5', first: 'Kristine', last: 'Villanueva', date: '2026-12-14T11:20:00Z' }
  ];

  function fetchLeaves() {
    if (DEMO) {
      return new Promise(function (res) { setTimeout(function () { res({ leaves: demoLeaves.slice().reverse(), updated: new Date().toISOString() }); }, 300); });
    }
    return TREAuth.token().then(function (t) {
      return fetch('/api/leaves', { headers: t ? { Authorization: 'Bearer ' + t } : {} });
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        if (!r.ok) throw { code: body.error || (r.status === 404 ? 'not_deployed' : 'error'), status: r.status };
        return body;
      });
    }, function () { throw { code: 'offline' }; });
  }

  var bell, badge, panel, list, toast, unseen = [], allIds = [], last = null, lastErr = null, failed = false;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function buildBell() {
    var menuWrap = document.querySelector('.topbar .menu');
    if (!menuWrap || bell) return;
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
    var link = el('a', 'notify-link', 'Open the Tree →'); link.href = 'tree.html' + (DEMO ? '?demo' : ''); panel.appendChild(link);

    toast = el('div', 'notify-toast'); toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite'); toast.hidden = true;

    wrap.append(bell, panel, toast);
    menuWrap.insertBefore(wrap, menuWrap.firstChild);

    bell.addEventListener('click', function (e) { e.stopPropagation(); togglePanel(panel.hidden); });
    toast.addEventListener('click', function (e) { e.stopPropagation(); togglePanel(true); });
    document.addEventListener('click', function (e) { if (!panel.hidden && !e.target.closest('.notify')) togglePanel(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { togglePanel(false); bell.focus(); } });
    renderPanel();
  }

  function togglePanel(open) {
    panel.hidden = !open; bell.setAttribute('aria-expanded', open); toast.hidden = true;
    if (!open && unseen.length) markSeen();
  }

  function renderPanel() {
    list.textContent = '';
    if (!unseen.length) list.appendChild(el('li', 'notify-empty', failed && !last ? 'Notifications will appear here once the Tree is connected.' : 'No new leaves. You are all caught up.'));
    unseen.forEach(function (l) {
      var li = el('li', 'notify-item');
      li.appendChild(el('span', 'notify-leaf', '🌱'));
      var t = el('div');
      t.append(el('strong', null, 'A new leaf has sprouted!'), el('span', null, [l.last, l.first].filter(Boolean).join(', ')));
      li.appendChild(t); list.appendChild(li);
    });
    badge.hidden = !unseen.length;
    badge.textContent = unseen.length > 9 ? '9+' : String(unseen.length);
    bell.setAttribute('aria-label', unseen.length ? 'Notifications, ' + unseen.length + ' new' : 'Notifications');
    bell.classList.toggle('has-new', unseen.length > 0);
  }

  function markSeen(ids) { if (ids) allIds = ids; setSeen(allIds); unseen = []; if (bell) renderPanel(); }

  function showToast(n) {
    toast.textContent = '';
    toast.append(el('span', 'notify-leaf', '🌱'), el('strong', null, 'A new leaf has sprouted!'));
    if (n > 1) toast.appendChild(el('span', 'notify-more', '+' + (n - 1) + ' more'));
    toast.hidden = false;
    clearTimeout(showToast.t); showToast.t = setTimeout(function () { toast.hidden = true; }, 7000);
  }

  function check() {
    return fetchLeaves().then(function (data) {
      failed = false; last = data; lastErr = null;
      var leaves = data.leaves || [];
      allIds = leaves.map(function (l) { return l.id; });
      var seen = getSeen();
      if (!seen) { setSeen(allIds); seen = allIds; } // first visit: nothing counts as new
      var before = unseen.length;
      unseen = leaves.filter(function (l) { return seen.indexOf(l.id) === -1; });
      if (bell) { renderPanel(); if (unseen.length > before) showToast(unseen.length - before); }
      document.dispatchEvent(new CustomEvent('tree:leaves', { detail: data }));
      return data;
    }, function (err) {
      failed = true; lastErr = err; if (bell) renderPanel();
      document.dispatchEvent(new CustomEvent('tree:error', { detail: err }));
      throw err;
    });
  }

  function demoSprout(first, last2) {
    if (!DEMO) return;
    demoLeaves.push({ id: 'd' + Date.now(), first: first || 'Bea', last: last2 || 'Mendoza', date: new Date().toISOString() });
    return check();
  }

  window.TreeNotify = { state: function () { return { data: last, error: lastErr }; }, check: check, markSeen: markSeen, demoSprout: demoSprout, isDemo: DEMO };

  // The Tree is for admins only: no bell and no requests for anyone else (local ?demo preview excepted).
  TREAuth.onReady(function (auth) {
    if (!auth.isAdmin && !DEMO) { document.dispatchEvent(new CustomEvent('tree:error', { detail: { code: 'admins_only' } })); return; }
    buildBell();
    check().catch(function () {});
    setInterval(function () { if (!document.hidden) check().catch(function () {}); }, POLL_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check().catch(function () {}); });
  });
})();
