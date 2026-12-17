/* My Budget: income, daily expenses, savings and debts, saved in this browser (localStorage).
   The pie shows how this month's money in is split: expenses, debt payments, savings and what's left. */
(function () {
  'use strict';

  /* ---------- storage ---------- */
  var K = { entries: 'tre-budget-entries', limits: 'tre-budget-limits', debts: 'tre-debts', currency: 'tre-currency', allowRate: 'tre-allowance-rate', ffGoal: 'tre-firstfruit-goal' };
  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* blocked or full */ } }

  var entries = load(K.entries, []);  if (!Array.isArray(entries)) entries = [];
  var limits = load(K.limits, {});    if (typeof limits !== 'object' || !limits) limits = {};
  var debts = load(K.debts, []);      if (!Array.isArray(debts)) debts = [];
  var currency = load(K.currency, 'PHP');

  /* ---------- constants ---------- */
  var TYPES = {
    expense: { label: 'Expense', plural: 'Expenses', color: '#D9773F' },
    debt:    { label: 'Debt payment', plural: 'Debt payments', color: '#8C4A72' },
    saving:  { label: 'Savings', plural: 'Savings', color: '#3A92B8' },
    ministry: { label: 'Ministry', plural: 'Ministry', color: '#D0B63A' }, // admin only
    income:  { label: 'Income', plural: 'Money in', color: '#2E6B2C' }
  };
  var LEFT_COLOR = '#DCE5D8';
  var CATS = {
    expense: ['Groceries', 'Transportation', 'Bills & Utility', 'Health', 'Allowance', 'Others'],
    income: ['Salary', 'Pocket Money', 'Bonus', 'Side hustle'],
    ministry: ['Tithes', 'Offering', 'First fruit', 'Church', 'Sow'],
    saving: ['Emergency fund', 'Health Insurance', 'Business Funds', 'Parents Savings', 'Travel Funds', 'Ministry Funds']
  };

  /* ---------- helpers ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ym(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function parseYmd(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function round2(n) { return Math.round(n * 100) / 100; }
  var fmtCache = {};
  function money(n) {
    if (!fmtCache[currency]) {
      try { fmtCache[currency] = new Intl.NumberFormat(undefined, { style: 'currency', currency: currency }); }
      catch (e) { fmtCache[currency] = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    }
    return fmtCache[currency].format(n);
  }
  function pct(part, whole) { return whole > 0 ? Math.round(part / whole * 100) : 0; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var today = new Date();
  var view = new Date(today.getFullYear(), today.getMonth(), 1);
  var entryType = 'expense', listFilter = 'all';

  function monthEntries() { var key = ym(view); return entries.filter(function (e) { return e.date.slice(0, 7) === key; }); }
  function sum(list, type) { return round2(list.reduce(function (s, e) { return e.type === type ? s + e.amount : s; }, 0)); }
  // self allowance: the user picks what percent of each salary goes to it (default 10%)
  function cleanRate(v) { v = parseFloat(v); return isFinite(v) ? Math.min(100, Math.max(1, Math.round(v * 10) / 10)) : 10; }
  var allowPct = cleanRate(load(K.allowRate, 10));
  function salary(list) { return round2(list.reduce(function (s, e) { return e.type === 'income' && e.category === 'Salary' ? s + e.amount : s; }, 0)); }
  // Ministry (Tithes, Offering, First fruit, Church, Sow) is money out, only for the admin
  function isAdmin() { return !!(window.TREAuth && TREAuth.isAdmin); }
  var ffGoals = load(K.ffGoal, {}); if (typeof ffGoals !== 'object' || !ffGoals) ffGoals = {};
  function debtPaid(id) { return round2(entries.reduce(function (s, e) { return e.type === 'debt' && e.debtId === id ? s + e.amount : s; }, 0)); }

  /* ---------- pie chart ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var CX = 100, CY = 100, R_OUT = 92, R_IN = 62;
  function polar(r, a) { return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; }
  function arcPath(a0, a1) {
    var large = a1 - a0 > Math.PI ? 1 : 0;
    var p0 = polar(R_OUT, a0), p1 = polar(R_OUT, a1), p2 = polar(R_IN, a1), p3 = polar(R_IN, a0);
    return 'M' + p0 + 'A' + R_OUT + ',' + R_OUT + ' 0 ' + large + ' 1 ' + p1 +
           'L' + p2 + 'A' + R_IN + ',' + R_IN + ' 0 ' + large + ' 0 ' + p3 + 'Z';
  }
  function drawPie(slices, total) {
    var svg = $('pie');
    Array.prototype.slice.call(svg.querySelectorAll('path,circle')).forEach(function (n) { n.remove(); });
    var shown = slices.filter(function (s) { return s.value > 0; });
    if (!shown.length || total <= 0) {
      var ring = document.createElementNS(SVGNS, 'circle');
      ring.setAttribute('cx', CX); ring.setAttribute('cy', CY); ring.setAttribute('r', (R_OUT + R_IN) / 2);
      ring.setAttribute('fill', 'none'); ring.setAttribute('stroke', LEFT_COLOR); ring.setAttribute('stroke-width', R_OUT - R_IN);
      svg.appendChild(ring);
      return;
    }
    var a = 0;
    shown.forEach(function (s) {
      var span = s.value / total * Math.PI * 2;
      var parts = span >= Math.PI * 2 - 1e-6 ? [[0, Math.PI], [Math.PI, Math.PI * 2]] : [[a, a + span]];
      parts.forEach(function (p) {
        var path = document.createElementNS(SVGNS, 'path');
        path.setAttribute('d', arcPath(p[0], p[1]));
        path.setAttribute('fill', s.color);
        path.setAttribute('class', 'b-slice');
        path.setAttribute('data-key', s.key);
        path.setAttribute('tabindex', '0');
        path.setAttribute('role', 'img');
        path.setAttribute('aria-label', s.name + ': ' + money(s.value) + ', ' + pct(s.value, total) + '%');
        path.addEventListener('mouseenter', function (ev) { showTip(s, total, ev); });
        path.addEventListener('mousemove', function (ev) { moveTip(ev); });
        path.addEventListener('mouseleave', hideTip);
        path.addEventListener('focus', function () { showTip(s, total); });
        path.addEventListener('blur', hideTip);
        svg.appendChild(path);
      });
      a += span;
    });
  }
  var tip = $('pie-tip');
  function showTip(s, total, ev) {
    tip.textContent = '';
    var t = el('strong', null, s.name); var sw = el('i'); sw.style.background = s.color; t.prepend(sw);
    tip.append(t, el('span', null, money(s.value) + ' · ' + pct(s.value, total) + '%'));
    tip.hidden = false; highlight(s.key);
    if (ev) moveTip(ev); else { tip.style.left = '50%'; tip.style.top = '8px'; }
  }
  function moveTip(ev) {
    var box = $('pie').parentNode.getBoundingClientRect();
    var x = ev.clientX - box.left, y = ev.clientY - box.top;
    tip.style.left = Math.min(Math.max(x, 70), box.width - 70) + 'px';
    tip.style.top = Math.max(y - 64, 0) + 'px';
  }
  function hideTip() { tip.hidden = true; highlight(null); }
  function highlight(key) {
    Array.prototype.forEach.call(document.querySelectorAll('.b-slice'), function (p) {
      p.classList.toggle('is-dim', key != null && p.getAttribute('data-key') !== key);
    });
    Array.prototype.forEach.call(document.querySelectorAll('#legend tr'), function (r) {
      r.classList.toggle('is-dim', key != null && r.getAttribute('data-key') !== key);
    });
  }

  /* ---------- render ---------- */
  function render() {
    var list = monthEntries();
    var income = sum(list, 'income'), exp = sum(list, 'expense'), debt = sum(list, 'debt'), saved = sum(list, 'saving'), min = sum(list, 'ministry');
    var showMin = isAdmin() || min > 0;
    var out = round2(exp + debt + saved + min), left = round2(income - out);
    var isCurrent = ym(view) === ym(today);

    $('month-label').textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    $('month-next').disabled = isCurrent;

    /* pie slices */
    var slices = [
      { key: 'expense', name: 'Expenses', value: exp, color: TYPES.expense.color },
      { key: 'debt', name: 'Debt payments', value: debt, color: TYPES.debt.color },
      { key: 'saving', name: 'Savings', value: saved, color: TYPES.saving.color }
    ];
    if (showMin) slices.splice(2, 0, { key: 'ministry', name: 'Ministry', value: min, color: TYPES.ministry.color });
    var total;
    if (income > 0 && left >= 0) { slices.push({ key: 'left', name: 'Left to spend', value: left, color: LEFT_COLOR }); total = income; }
    else total = out;
    drawPie(slices, total);

    if (income > 0 && left >= 0) { $('pie-center-label').textContent = 'Left'; $('pie-center-value').textContent = money(left); }
    else if (income > 0) { $('pie-center-label').textContent = 'Over by'; $('pie-center-value').textContent = money(-left); }
    else if (out > 0) { $('pie-center-label').textContent = 'Spent'; $('pie-center-value').textContent = money(out); }
    else { $('pie-center-label').textContent = 'No entries'; $('pie-center-value').textContent = money(0); }
    $('pie').parentNode.classList.toggle('is-over', income > 0 && left < 0);

    /* legend table (also the accessible data view) */
    var lg = $('legend'); lg.textContent = '';
    slices.forEach(function (s) {
      var tr = el('tr'); tr.setAttribute('data-key', s.key);
      var name = el('td', 'b-lg-name'); var sw = el('i', 'b-sw'); sw.style.background = s.color; name.append(sw, document.createTextNode(s.name));
      tr.append(name, el('td', 'b-lg-val', money(s.value)), el('td', 'b-lg-pct', (total > 0 ? pct(s.value, total) : 0) + '%'));
      tr.addEventListener('mouseenter', function () { highlight(s.key); });
      tr.addEventListener('mouseleave', function () { highlight(null); });
      lg.appendChild(tr);
    });

    /* score */
    var limit = +limits[ym(view)] || 0;
    var level = 'none', icon = 'i', title, text;
    if (income === 0 && out === 0) { title = 'Add your income to start'; text = 'Your money health score appears once you add money coming in this month.'; }
    else if (income === 0) { level = 'warning'; icon = '!'; title = 'No money in yet'; text = 'You have spending this month but no income recorded. Add it to see your score.'; }
    else if (left < 0) { level = 'critical'; icon = '!'; title = 'Overspending'; text = 'You used ' + money(-left) + ' more than came in. Try to cut back on expenses.'; }
    else {
      var rate = saved / income;
      if (limit > 0 && exp > limit) { level = 'warning'; icon = '!'; title = 'Over your budget'; text = 'Expenses are ' + money(round2(exp - limit)) + ' over your ' + money(limit) + ' limit, but you are saving ' + pct(saved, income) + '%.'; }
      else if (rate >= 0.2) { level = 'good'; icon = '✓'; title = 'Excellent'; text = 'You are saving ' + pct(saved, income) + '% of your money. Keep it up!'; }
      else if (rate >= 0.1) { level = 'good'; icon = '✓'; title = 'On track'; text = 'You are saving ' + pct(saved, income) + '%. Aim for 20% to build a strong cushion.'; }
      else { level = 'warning'; icon = '!'; title = 'Watch out'; text = 'Only ' + pct(saved, income) + '% saved so far. Try to save at least 10 to 20% of what comes in.'; }
    }
    $('score').setAttribute('data-level', level);
    $('score-icon').textContent = icon; $('score-title').textContent = title; $('score-text').textContent = text;

    /* stat tiles */
    var todayExp = sum(entries.filter(function (e) { return e.date === ymd(today); }), 'expense');
    var stats = [
      ['Money in', income, 'income'], ['Expenses', exp, 'expense'], ['Debt paid', debt, 'debt'], ['Saved', saved, 'saving']
    ];
    if (showMin) stats.splice(3, 0, ['Ministry', min, 'ministry']);
    if (isCurrent) stats.push(['Spent today', todayExp, 'expense']);
    var st = $('stats'); st.textContent = '';
    stats.forEach(function (s) {
      var d = el('div', 'b-stat'); var lab = el('span', 'b-stat-label'); var sw = el('i', 'b-sw'); sw.style.background = TYPES[s[2]].color;
      lab.append(sw, document.createTextNode(s[0]));
      d.append(lab, el('strong', null, money(s[1]))); st.appendChild(d);
    });

    /* budget meter */
    $('f-limit').value = limit || '';
    $('limit-meter').hidden = !limit;
    if (limit) {
      var used = pct(exp, limit);
      $('limit-used').textContent = money(exp) + ' spent';
      $('limit-left').textContent = exp > limit ? money(round2(exp - limit)) + ' over' : money(round2(limit - exp)) + ' left';
      $('limit-fill').style.width = Math.min(used, 100) + '%';
      $('limit-meter').classList.toggle('is-over', exp > limit);
      document.querySelector('.b-meter').setAttribute('aria-valuenow', Math.min(used, 100));
      $('limit-hint').textContent = used + '% of your ' + money(limit) + ' budget used.';
    } else $('limit-hint').textContent = 'Set how much you want to spend this month on expenses.';

    renderDebts();
    renderDebtSelect();

    /* savings */
    $('save-month').textContent = money(saved);
    $('save-all').textContent = money(sum(entries, 'saving'));

    /* self allowance: the chosen % of every Salary entry, minus expenses logged as "Allowance".
       The orb's liquid level shows how much of what you earned is still left. */
    var earned = round2(salary(entries) * allowPct / 100);
    var spentAllow = round2(entries.reduce(function (t, e) { return e.type === 'expense' && e.category === 'Allowance' ? t + e.amount : t; }, 0));
    var allowLeft = round2(earned - spentAllow);
    var level = earned > 0 && allowLeft > 0 ? Math.max(8, Math.min(100, Math.round(allowLeft / earned * 88))) : 0;
    var allowText = money(Math.abs(allowLeft));
    var orb = $('allow-orb');
    $('allow-all').textContent = allowText;
    $('allow-all').style.fontSize = allowText.length <= 10 ? '' : allowText.length <= 12 ? '19px' : allowText.length <= 14 ? '16px' : '14px';
    $('allow-label').textContent = allowLeft < 0 ? 'Over by' : 'Left';
    orb.style.setProperty('--level', level + '%');
    orb.classList.toggle('is-empty', level === 0);
    orb.classList.toggle('is-low', level > 0 && level < 72);
    orb.classList.toggle('is-over', allowLeft < 0);
    orb.setAttribute('aria-label', 'Self allowance ' + (allowLeft < 0 ? 'over by ' : 'left: ') + money(Math.abs(allowLeft)) + ' of ' + money(earned) + ' earned');
    $('allow-hint').textContent = earned > 0 || spentAllow > 0
      ? money(earned) + ' earned (' + allowPct + '% of salary) \u00B7 ' + money(spentAllow) + ' spent as Allowance'
      : allowPct + '% of every salary you add goes here, just for you. Log spending as an Allowance expense.';
    if (document.activeElement !== $('f-allow')) $('f-allow').value = allowPct;

    renderFirstFruit();
    renderList(list);
  }

  /* First fruit: First fruit given this year vs the budget the admin set, shown like the Self Allowance orb (gold) */
  function renderFirstFruit() {
    if (!$('ff-orb')) return;
    var year = String(view.getFullYear());
    var goal = +ffGoals[year] || 0;
    var given = round2(entries.reduce(function (t, e) { return e.type === 'ministry' && e.category === 'First fruit' && e.date.slice(0, 4) === year ? t + e.amount : t; }, 0));
    var p = goal > 0 ? Math.round(given / goal * 100) : 0;
    var level = goal > 0 && given > 0 ? Math.max(8, Math.min(100, Math.round(Math.min(given / goal, 1) * 88))) : 0;
    var orb = $('ff-orb');
    $('ff-year').textContent = year;
    $('ff-top').hidden = !goal;
    $('ff-given').textContent = money(given) + ' given';
    $('ff-left').textContent = given > goal ? money(round2(given - goal)) + ' above' : money(round2(goal - given)) + ' left';
    $('ff-label').textContent = goal > 0 && given >= goal ? 'Complete' : 'Given';
    $('ff-pct').textContent = p + '%'; // always a percentage (0% until a budget is set)
    orb.style.setProperty('--level', level + '%');
    orb.classList.toggle('is-empty', level === 0);
    orb.classList.toggle('is-low', level > 0 && level < 72);
    orb.setAttribute('aria-label', 'First fruit ' + year + ': ' + money(given) + ' given' + (goal > 0 ? ' of ' + money(goal) + ' (' + p + '%)' : ''));
    if (document.activeElement !== $('f-ff')) $('f-ff').value = goal || '';
  }

  function renderDebts() {
    var ul = $('debts'); ul.textContent = '';
    $('debts-empty').hidden = debts.length > 0;
    debts.forEach(function (d) {
      var paid = debtPaid(d.id), remaining = round2(Math.max(d.total - paid, 0)), p = Math.min(pct(paid, d.total), 100);
      var li = el('li', 'b-debt' + (remaining === 0 ? ' is-paid' : ''));
      var top = el('div', 'b-debt-top');
      top.append(el('strong', null, d.name), el('span', null, remaining === 0 ? 'Paid off' : money(remaining) + ' left'));
      var bar = el('div', 'b-meter'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', d.name + ' paid');
      bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-valuenow', p);
      var fill = el('span'); fill.style.width = p + '%'; bar.appendChild(fill);
      var foot = el('div', 'b-debt-foot');
      foot.appendChild(el('span', null, money(paid) + ' of ' + money(d.total) + ' paid (' + p + '%)'));
      var acts = el('span', 'b-debt-acts');
      if (remaining > 0) {
        var pay = el('button', 'b-link', 'Add payment'); pay.type = 'button';
        pay.addEventListener('click', function () { setType('debt'); $('f-debt').value = d.id; $('f-amount').focus(); $('entry-form').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
        acts.appendChild(pay);
      }
      var del = el('button', 'b-x', '×'); del.type = 'button'; del.title = 'Remove'; del.setAttribute('aria-label', 'Remove ' + d.name);
      del.addEventListener('click', function () {
        if (!confirm('Remove "' + d.name + '" from your debts and loans? Payments you recorded stay in your entries.')) return;
        debts = debts.filter(function (x) { return x.id !== d.id; }); save(K.debts, debts); render();
      });
      acts.appendChild(del); foot.appendChild(acts);
      li.append(top, bar, foot); ul.appendChild(li);
    });
  }
  function renderDebtSelect() {
    var sel = $('f-debt'), cur = sel.value; sel.textContent = '';
    var open = debts.filter(function (d) { return debtPaid(d.id) < d.total; });
    if (!open.length) { var o = el('option', null, 'Add a debt or loan first'); o.value = ''; sel.appendChild(o); }
    open.forEach(function (d) { var o = el('option', null, d.name); o.value = d.id; sel.appendChild(o); });
    if (cur && open.some(function (d) { return d.id === cur; })) sel.value = cur;
  }

  function renderList(list) {
    var box = $('days'); box.textContent = '';
    // running balance over the whole month (cash in adds, everything else is cash out), oldest first
    var ordered = list.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.created || 0) - (b.created || 0); });
    var bal = 0, balOf = {};
    ordered.forEach(function (e) { bal = round2(bal + (e.type === 'income' ? e.amount : -e.amount)); balOf[e.id] = bal; });
    var shown = ordered.filter(function (e) { return listFilter === 'all' || e.type === listFilter; });
    $('list-empty').hidden = shown.length > 0;
    $('list-empty').textContent = list.length ? 'Nothing to show for this filter.' : 'No entries this month yet. Add your income and first expense above.';
    if (!shown.length) return;
    var table = el('table', 'b-ledger');
    var thead = el('thead'), hr = el('tr');
    ['Date', 'Type', 'Description', 'Cash in', 'Cash out', 'Balance', ''].forEach(function (h, i) {
      var th = el('th', i >= 3 && i <= 5 ? 'is-num' : null, h); th.scope = 'col';
      if (i === 6) th.appendChild(el('span', 'sr-only', 'Actions'));
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    var tbody = el('tbody');
    shown.forEach(function (e) {
      if (e.id === editingId) { tbody.appendChild(editRow(e)); return; }
      var tr = el('tr', 'b-lrow');
      var isIn = e.type === 'income';
      var dateLabel = e.date === ymd(today) ? 'Today' : parseYmd(e.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      var tdDate = el('td', 'b-l-date', dateLabel); tdDate.setAttribute('data-label', 'Date');
      var tdType = el('td', 'b-l-type'); tdType.setAttribute('data-label', 'Type');
      var sw = el('i', 'b-sw'); sw.style.background = TYPES[e.type].color; sw.title = TYPES[e.type].label;
      tdType.title = TYPES[e.type].label + ': ' + e.category;
      tdType.append(sw, el('span', null, e.category), el('span', 'sr-only', ' (' + TYPES[e.type].label + ')'));
      var tdDesc = el('td', 'b-l-desc' + (e.note ? '' : ' is-empty'), e.note || '—'); tdDesc.setAttribute('data-label', 'Description');
      var tdIn = el('td', 'is-num b-l-in', isIn ? money(e.amount) : ''); tdIn.setAttribute('data-label', 'Cash in');
      var tdOut = el('td', 'is-num b-l-out', isIn ? '' : money(e.amount)); tdOut.setAttribute('data-label', 'Cash out');
      var b = balOf[e.id];
      var tdBal = el('td', 'is-num b-l-bal' + (b < 0 ? ' is-neg' : ''), (b < 0 ? '−' : '') + money(Math.abs(b))); tdBal.setAttribute('data-label', 'Balance');
      var tdAct = el('td', 'b-l-act');
      var edit = el('button', 'b-edit', 'Edit'); edit.type = 'button'; edit.setAttribute('aria-label', 'Edit ' + e.category + ' ' + money(e.amount));
      edit.addEventListener('click', function () { editingId = e.id; renderList(monthEntries()); var f = $('ed-amount'); if (f) f.focus(); });
      tdAct.appendChild(edit);
      tr.append(tdDate, tdType, tdDesc, tdIn, tdOut, tdBal, tdAct);
      tbody.appendChild(tr);
    });
    table.append(thead, tbody);
    var wrap = el('div', 'b-ledger-wrap'); wrap.appendChild(table); box.appendChild(wrap);
  }

  /* ---------- edit an entry (delete lives here, behind a confirm step) ---------- */
  var editingId = null;
  function editRow(e) {
    var li = el('tr', 'b-lrow-edit'); var cell = el('td'); cell.colSpan = 7; var card = el('div', 'b-entry b-entry-edit'); cell.appendChild(card); li.appendChild(cell);
    var form = el('form', 'b-edit-form'); form.setAttribute('autocomplete', 'off');
    function field(label, input, wide) { var l = el('label', 'b-field' + (wide ? ' b-field-wide' : '')); l.append(el('span', null, label), input); return l; }
    var amt = el('input'); amt.id = 'ed-amount'; amt.type = 'number'; amt.inputMode = 'decimal'; amt.min = '0.01'; amt.step = '0.01'; amt.required = true; amt.value = e.amount;
    var date = el('input'); date.type = 'date'; date.required = true; date.value = e.date;
    var note = el('input'); note.type = 'text'; note.maxLength = 80; note.value = e.note || ''; note.placeholder = 'Optional';
    var cat = null;
    form.append(field('Amount', amt));
    if (e.type !== 'debt' && CATS[e.type]) {
      cat = el('select');
      var opts = CATS[e.type].slice(); if (opts.indexOf(e.category) < 0) opts.unshift(e.category);
      opts.forEach(function (c) { var o = el('option', null, c); o.value = c; cat.appendChild(o); });
      cat.value = e.category; form.append(field('Category', cat));
    } else form.append(field('Debt', (function () { var s = el('span', 'b-edit-fixed', e.category); return s; })()));
    form.append(field('Date', date), field('Note', note, true));
    var msg = el('p', 'b-edit-msg'); msg.setAttribute('role', 'status');
    var bar = el('div', 'b-edit-bar');
    var del = el('button', 'b-edit-del', 'Delete'); del.type = 'button';
    var right = el('div', 'b-edit-right');
    var cancel = el('button', 'b-btn b-btn-ghost b-btn-sm', 'Cancel'); cancel.type = 'button';
    var saveBtn = el('button', 'b-btn b-btn-sm', 'Save'); saveBtn.type = 'submit';
    right.append(cancel, saveBtn); bar.append(del, right);
    form.append(bar, msg); card.appendChild(form);

    cancel.addEventListener('click', function () { editingId = null; renderList(monthEntries()); });
    var armed = false;
    del.addEventListener('click', function () {
      if (!armed) { armed = true; del.textContent = 'Yes, delete it'; del.classList.add('is-armed'); msg.textContent = 'Tap "Yes, delete it" to remove this entry for good.'; return; }
      entries = entries.filter(function (x) { return x.id !== e.id; }); save(K.entries, entries); editingId = null; render();
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var a = round2(parseFloat(amt.value));
      if (!(a > 0) || !date.value) { msg.textContent = 'Enter an amount and a date.'; return; }
      entries = entries.map(function (x) {
        if (x.id !== e.id) return x;
        var y = Object.assign({}, x, { amount: a, date: date.value, note: note.value.trim() });
        if (cat) y.category = cat.value;
        return y;
      });
      save(K.entries, entries); editingId = null;
      if (date.value.slice(0, 7) !== ym(view)) { var dd = parseYmd(date.value); view = new Date(dd.getFullYear(), dd.getMonth(), 1); $('f-date').value = defaultDate(); }
      render();
    });
    form.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cancel.click(); });
    return li;
  }

  /* ---------- entry form ---------- */
  function setType(type) {
    entryType = type;
    Array.prototype.forEach.call(document.querySelectorAll('#type-chips button'), function (b) { b.setAttribute('aria-checked', b.getAttribute('data-type') === type); });
    var isDebt = type === 'debt';
    $('f-debt-wrap').hidden = !isDebt; $('f-cat-wrap').hidden = isDebt;
    if (!isDebt) {
      var sel = $('f-cat'); sel.textContent = '';
      CATS[type].forEach(function (c) { var o = el('option', null, c); o.value = c; sel.appendChild(o); });
    }
    $('form-msg').textContent = '';
  }
  document.querySelectorAll('#type-chips button').forEach(function (b) { b.addEventListener('click', function () { setType(b.getAttribute('data-type')); }); });
  document.querySelectorAll('#filter-chips button').forEach(function (b) {
    b.addEventListener('click', function () {
      listFilter = b.getAttribute('data-filter');
      document.querySelectorAll('#filter-chips button').forEach(function (x) { x.setAttribute('aria-checked', x === b); });
      renderList(monthEntries());
    });
  });

  function defaultDate() {
    if (ym(view) === ym(today)) return ymd(today);
    return ymd(view);
  }
  $('entry-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var amount = round2(parseFloat($('f-amount').value));
    var date = $('f-date').value;
    if (!(amount > 0) || !date) return;
    var entry = { id: uid(), created: Date.now(), date: date, type: entryType, amount: amount, note: $('f-note').value.trim() };
    if (entryType === 'debt') {
      var d = debts.filter(function (x) { return x.id === $('f-debt').value; })[0];
      if (!d) { $('form-msg').textContent = 'Add a debt or loan first in the Debts & loans box.'; return; }
      entry.debtId = d.id; entry.category = d.name;
    } else entry.category = $('f-cat').value;
    entries.push(entry); save(K.entries, entries);
    if (date.slice(0, 7) !== ym(view)) { var dd = parseYmd(date); view = new Date(dd.getFullYear(), dd.getMonth(), 1); }
    $('f-amount').value = ''; $('f-note').value = '';
    $('form-msg').textContent = TYPES[entryType].label + ' of ' + money(amount) + ' added.';
    render(); $('f-amount').focus();
  });

  function setAllow(v) { allowPct = cleanRate(v); save(K.allowRate, allowPct); render(); }
  $('allow-form').addEventListener('submit', function (ev) { ev.preventDefault(); setAllow($('f-allow').value); $('f-allow').blur(); });
  $('f-allow').addEventListener('change', function () { setAllow(this.value); });

  $('ff-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var v = round2(parseFloat($('f-ff').value)), year = String(view.getFullYear());
    if (v > 0) ffGoals[year] = v; else delete ffGoals[year];
    save(K.ffGoal, ffGoals); $('f-ff').blur(); render();
  });

  $('limit-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var v = round2(parseFloat($('f-limit').value));
    if (v > 0) limits[ym(view)] = v; else delete limits[ym(view)];
    save(K.limits, limits); render();
  });

  $('debt-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var name = $('d-name').value.trim(), total = round2(parseFloat($('d-total').value));
    if (!name || !(total > 0)) return;
    debts.push({ id: uid(), name: name, total: total }); save(K.debts, debts);
    $('d-name').value = ''; $('d-total').value = ''; render();
  });

  $('month-prev').addEventListener('click', function () { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); $('f-date').value = defaultDate(); render(); });
  $('month-next').addEventListener('click', function () { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); $('f-date').value = defaultDate(); render(); });

  var cur = $('currency'); cur.value = currency;
  if (cur.value !== currency) { cur.value = 'PHP'; currency = 'PHP'; }
  cur.addEventListener('change', function () { currency = cur.value; save(K.currency, currency); render(); });

  setType('expense');
  $('f-date').value = defaultDate();
  render();
  // admin status is known once sign-in loads: redraw so Ministry shows (or a non-admin never picks it)
  if (window.TREAuth) TREAuth.onReady(function () {
    if (!isAdmin() && entryType === 'ministry') setType('expense');
    if (!isAdmin() && listFilter === 'ministry') listFilter = 'all';
    render();
  });
})();
