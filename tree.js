/* The Tree page: everyone who sent the inquiry form, listed as Last name, First name.
   Loads after notify.js, which fetches the names and fires tree:leaves / tree:error. */
(function () {
  'use strict';
  var T = window.TreeNotify;
  var $ = function (id) { return document.getElementById(id); };
  var leaves = [], loaded = false;

  var MESSAGES = {
    not_configured: 'The Tree is not connected to the form yet. Add the form account keys in Netlify (see README).',
    not_deployed: 'The Tree fills in on the live Netlify site. In a local preview, add ?demo to the address to see sample names.',
    offline: 'Could not reach the Tree. Check your internet connection.',
    upstream: 'The form account did not answer. Please try again in a moment.',
    error: 'Something went wrong. Please try again.'
  };

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fullName(l) { return [l.last, l.first].filter(Boolean).join(', '); }

  function render() {
    var q = $('tree-search').value.trim().toLowerCase();
    var sorted = leaves.slice().sort(function (a, b) {
      return (a.last || a.first).localeCompare(b.last || b.first, undefined, { sensitivity: 'base' }) ||
             (a.first || '').localeCompare(b.first || '', undefined, { sensitivity: 'base' });
    });
    var shown = sorted.filter(function (l) { return !q || fullName(l).toLowerCase().indexOf(q) !== -1; });
    var newest = leaves.length ? leaves.reduce(function (a, b) { return String(a.date) > String(b.date) ? a : b; }).id : null;
    var ol = $('tree-list'); ol.textContent = '';
    shown.forEach(function (l) {
      var li = el('li', 'tree-leaf' + (l.id === newest ? ' is-newest' : ''));
      li.appendChild(el('span', 'tree-leaf-icon', '🍃'));
      var name = el('span', 'tree-name');
      if (l.last) { name.appendChild(el('strong', null, l.last)); if (l.first) name.appendChild(document.createTextNode(', ' + l.first)); }
      else name.appendChild(el('strong', null, l.first));
      li.appendChild(name);
      if (l.date) li.appendChild(el('span', 'tree-date', new Date(l.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })));
      ol.appendChild(li);
    });
    $('tree-count').textContent = leaves.length + (leaves.length === 1 ? ' leaf' : ' leaves');
    $('tree-empty').hidden = shown.length > 0;
    $('tree-empty').textContent = leaves.length ? 'No names match your search.' : 'No leaves yet. They will sprout here when someone sends the form.';
  }

  function onLeaves(data) {
    leaves = data.leaves || [];
    $('tree-msg').hidden = true;
    $('tree-updated').textContent = 'Updated ' + new Date(data.updated || Date.now()).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    render();
    if (!loaded) { loaded = true; T.markSeen(leaves.map(function (l) { return l.id; })); }
  }
  function onError(err) {
    if (loaded || (err && err.code === 'admins_only')) return;
    var code = err && err.code;
    $('tree-msg').textContent = MESSAGES[code] || MESSAGES.error;
    $('tree-msg').hidden = false;
    $('tree-count').textContent = 'The Tree';
    $('tree-empty').hidden = true;
  }
  /* admins only: everyone else sees a private notice and no names */
  function lockOut(auth) {
    $('tree-card').hidden = true;
    var head = document.querySelector('.tree-wrap .goals-head'); if (head) head.hidden = true;
    var box = $('tree-private'); box.hidden = false;
    $('tree-private-text').textContent = auth.user
      ? 'This page is only for the site admin.'
      : 'This page is only for the site admin. If that\u2019s you, please sign in.';
    $('tree-private-signin').hidden = !!auth.user;
  }
  TREAuth.onReady(function (auth) { if (!auth.isAdmin && !T.isDemo) lockOut(auth); });

  document.addEventListener('tree:leaves', function (e) { onLeaves(e.detail); });
  document.addEventListener('tree:error', function (e) { onError(e.detail); });
  /* in case the first check finished before this script ran */
  var st = T.state();
  if (st.data) onLeaves(st.data); else if (st.error) onError(st.error);

  $('tree-refresh').addEventListener('click', function () { T.check().catch(function () {}); });
  $('tree-search').addEventListener('input', render);
})();
