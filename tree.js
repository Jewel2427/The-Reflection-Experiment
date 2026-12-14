/* The Tree page: passcode gate + list of names (Last, First) from /api/leaves. */
(function () {
  'use strict';
  var T = window.TreeNotify;
  var $ = function (id) { return document.getElementById(id); };
  var gate = $('tree-gate'), card = $('tree-card'), msg = $('gate-msg');
  var leaves = [], firstLoad = true;

  var MESSAGES = {
    wrong_passcode: 'That passcode is not right. Please try again.',
    not_configured: 'The Tree is not connected yet. Add your form account keys in Netlify (see README).',
    not_deployed: 'The Tree only works on the live Netlify site, not in this local preview.',
    offline: 'Could not reach the Tree. Check your internet connection.',
    upstream: 'Your form account did not answer. Check the API key and try again.',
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
    var ol = $('tree-list'); ol.textContent = '';
    var newest = leaves.length ? leaves.reduce(function (a, b) { return String(a.date) > String(b.date) ? a : b; }).id : null;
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
    $('tree-empty').hidden = leaves.length > 0 && shown.length > 0;
    $('tree-empty').textContent = leaves.length ? 'No names match your search.' : 'No leaves yet. They will sprout here when someone sends the form.';
  }

  function showData(data) {
    leaves = data.leaves || [];
    $('tree-updated').textContent = 'Updated ' + new Date(data.updated || Date.now()).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    gate.hidden = true; card.hidden = false;
    render();
    if (firstLoad) { firstLoad = false; T.markSeen(leaves.map(function (l) { return l.id; })); }
  }

  function load(pass) {
    return T.fetchLeaves(pass).then(showData);
  }

  /* updates from the bell's background checks */
  document.addEventListener('tree:leaves', function (e) { if (!card.hidden) showData(e.detail); });

  $('gate-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var pass = $('gate-pass').value;
    msg.textContent = 'Checking...';
    T.fetchLeaves(pass).then(function (data) {
      msg.textContent = '';
      T.setPass(pass, $('gate-remember').checked);
      $('gate-pass').value = '';
      T.start();
      showData(data);
    }, function (err) {
      msg.textContent = MESSAGES[err && err.code] || MESSAGES.error;
    });
  });

  $('tree-refresh').addEventListener('click', function () { T.check(); });
  $('tree-lock').addEventListener('click', function () {
    T.clearPass(); T.stop(); leaves = []; firstLoad = true;
    card.hidden = true; gate.hidden = false; $('gate-pass').focus();
  });
  $('tree-search').addEventListener('input', render);

  var saved = T.getPass();
  if (saved) {
    load(saved).catch(function (err) {
      gate.hidden = false; card.hidden = true;
      msg.textContent = MESSAGES[err && err.code] || MESSAGES.error;
    });
  }
})();
