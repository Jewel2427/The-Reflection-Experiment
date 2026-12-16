/* Home dashboard: this month's summary of Budget, Goals and Schedule.
   Reads the same localStorage data those pages save; nothing leaves the device. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  if (!$('dashboard')) return;

  function load(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function pad(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function r2(n) { return Math.round(n * 100) / 100; }

  var today = new Date(); today.setHours(0, 0, 0, 0);
  var Y = today.getFullYear(), M = today.getMonth();
  var monthKey = Y + '-' + pad(M + 1);
  var daysInMonth = new Date(Y, M + 1, 0).getDate();
  var monthName = today.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  $('dash-title').textContent = monthName;
  var dayOfMonth = today.getDate();
  $('dash-sub').textContent = 'Day ' + dayOfMonth + ' of ' + daysInMonth + '. A quick look at your money, goals and schedule.';

  function empty(text, href, cta) {
    return '<div class="dash-empty"><p>' + text + '</p><a class="dash-cta" href="' + href + '">' + cta + ' <span aria-hidden="true">&rarr;</span></a></div>';
  }

  /* ---------- Money (same rules as budget.js) ---------- */
  (function money() {
    var entries = load('tre-budget-entries', []); if (!Array.isArray(entries)) entries = [];
    var currency = load('tre-currency', 'PHP');
    var fmt;
    try { fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency: currency, maximumFractionDigits: 0 }); }
    catch (e) { fmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }); }
    var m = function (n) { return fmt.format(n); };
    var list = entries.filter(function (e) { return e && e.date && e.date.slice(0, 7) === monthKey; });
    var sum = function (t) { return r2(list.reduce(function (s, e) { return e.type === t ? s + (+e.amount || 0) : s; }, 0)); };
    var income = sum('income'), exp = sum('expense'), debt = sum('debt'), saved = sum('saving'), min = sum('ministry'); // Ministry: admin only
    var left = r2(income - exp - debt - saved - min);

    // self allowance: the chosen % (Budget page, default 10) of every salary ever added, minus Allowance expenses
    var allowPct = parseFloat(load('tre-allowance-rate', 10)); allowPct = isFinite(allowPct) ? Math.min(100, Math.max(1, allowPct)) : 10;
    var earned = r2(entries.reduce(function (s, e) { return e.type === 'income' && e.category === 'Salary' ? s + (+e.amount || 0) : s; }, 0) * allowPct / 100);
    var spentA = r2(entries.reduce(function (s, e) { return e.type === 'expense' && e.category === 'Allowance' ? s + (+e.amount || 0) : s; }, 0));

    if (entries.length) drawChart(entries, m, fmt);
    if (!list.length && !earned) { $('dash-money').innerHTML = empty('No money entries yet for ' + monthName + '.', 'budget.html', 'Add your first entry'); return; }

    // where the money went (biggest expense category)
    var cats = {};
    list.forEach(function (e) { if (e.type === 'expense') cats[e.category || 'Others'] = (cats[e.category || 'Others'] || 0) + (+e.amount || 0); });
    var top = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; })[0];

    var base = Math.max(income, exp + debt + saved + min) || 1;
    var parts = [
      ['Expenses', exp, '#D9773F'], ['Debt payments', debt, '#8C4A72'], ['Savings', saved, '#3A92B8'], ['Left', Math.max(left, 0), '#CFE0C3']
    ].filter(function (p) { return p[1] > 0; });

    var notes = [];
    if (top) notes.push(['Most spent on', esc(top), m(cats[top]) + ' this month', '#D9773F']);
    if (earned) notes.push(['Self allowance left', (earned - spentA < 0 ? '−' : '') + m(Math.abs(r2(earned - spentA))), allowPct + '% of your salary, minus Allowance', '#2E6B2C']);
    if (income) notes.push(['Savings rate', Math.round(saved / income * 100) + '%', m(saved) + ' of ' + m(income) + ' saved', '#3A92B8']);
    var notesHtml = notes.map(function (n) {
      return '<div class="dm-note" style="--c:' + n[3] + '"><span>' + n[0] + '</span><strong>' + n[1] + '</strong><small>' + n[2] + '</small></div>';
    }).join('');
    $('dm-notes-grid').innerHTML = notesHtml;
    $('dm-notes').hidden = !notes.length;
    $('dash-money').innerHTML = ''; $('dash-money').hidden = true; // the donut now shows this month's numbers
    drawDonut(income, exp, debt, saved, left, m, min);
    if ($('dm-donut-wrap').hidden) { // nothing logged this month yet: keep the allowance note visible
      $('dash-money').hidden = false;
      $('dash-money').innerHTML = empty('No money entries yet for ' + monthName + '.', 'budget.html', 'Add an entry');
    }
    if (chartArgs && Math.abs($('dm-plot').clientWidth - chartW) > 4) drawChart.apply(null, chartArgs); // donut changed the layout
  })();

  /* ---------- This month only: donut of where the money went ---------- */
  function drawDonut(income, exp, debt, saved, left, m, min) {
    var segs = [['Expenses', exp, '#D9773F'], ['Debt payments', debt, '#8C4A72'], ['Savings', saved, '#3A92B8'], ['Left', Math.max(left, 0), '#CFE0C3']];
    if (min > 0) segs.splice(2, 0, ['Ministry', min, '#D0B63A']);
    var total = segs.reduce(function (t, p) { return t + p[1]; }, 0);
    var wrap = $('dm-donut-wrap');
    if (!total) { wrap.hidden = true; return; }
    wrap.hidden = false;
    $('dm-donut-title').textContent = today.toLocaleDateString('en-US', { month: 'long' }) + ' only';
    var R = 70, r = 46, C = 90, gap = 0.035, ang = -Math.PI / 2, svg = '';
    var shown = segs.filter(function (p) { return p[1] > 0; });
    function pt(rad, a) { return (C + rad * Math.cos(a)).toFixed(2) + ',' + (C + rad * Math.sin(a)).toFixed(2); }
    shown.forEach(function (p) {
      var sweep = p[1] / total * Math.PI * 2, g = shown.length > 1 ? gap : 0;
      var a0 = ang + g / 2, a1 = ang + sweep - g / 2, big = (a1 - a0) > Math.PI ? 1 : 0;
      if (shown.length === 1) {
        svg += '<circle cx="' + C + '" cy="' + C + '" r="' + ((R + r) / 2) + '" fill="none" stroke="' + p[2] + '" stroke-width="' + (R - r) + '"><title>' + p[0] + ': ' + m(p[1]) + '</title></circle>';
      } else {
        svg += '<path class="dm-seg" fill="' + p[2] + '" d="M' + pt(R, a0) + 'A' + R + ',' + R + ' 0 ' + big + ' 1 ' + pt(R, a1) + 'L' + pt(r, a1) + 'A' + r + ',' + r + ' 0 ' + big + ' 0 ' + pt(r, a0) + 'Z"><title>' + p[0] + ': ' + m(p[1]) + ' (' + Math.round(p[1] / total * 100) + '%)</title></path>';
      }
      ang += sweep;
    });
    var over = left < 0;
    svg += '<text class="dm-dn-l" x="' + C + '" y="' + (C - 6) + '" text-anchor="middle">' + (over ? 'Over by' : 'Left') + '</text>' +
      '<text class="dm-dn-v' + (over ? ' is-neg' : '') + '" x="' + C + '" y="' + (C + 16) + '" text-anchor="middle">' + m(Math.abs(left)) + '</text>';
    $('dm-donut').innerHTML = '<svg viewBox="0 0 180 180" class="dm-dn-svg" role="img" aria-label="' + today.toLocaleDateString('en-US', { month: 'long' }) + ': ' +
      shown.map(function (p) { return p[0] + ' ' + m(p[1]); }).join(', ') + '">' + svg + '</svg>' +
      '<p class="dm-dn-in">' + (income ? 'of <strong>' + m(income) + '</strong> money in' : 'No money in logged yet') + '</p><ul class="dm-dn-key">' + segs.map(function (p) {
        return '<li><span><i style="background:' + p[2] + '"></i>' + p[0] + '</span><b>' + m(p[1]) + '</b><em>' + Math.round(p[1] / total * 100) + '%</em></li>';
      }).join('') + '</ul>';
  }

  /* ---------- Last 6 months: monthly totals as a line graph ---------- */
  var chartArgs, chartTimer, chartW; // no initial values: money() fills these before this line runs
  window.addEventListener('resize', function () {
    clearTimeout(chartTimer);
    chartTimer = setTimeout(function () {
      var w = $('dm-plot') && $('dm-plot').clientWidth;
      if (chartArgs && w && Math.abs(w - chartW) > 20) drawChart.apply(null, chartArgs);
    }, 150);
  });
  function drawChart(entries, m, fmt) {
    chartArgs = [entries, m, fmt];
    $('dm-tip').hidden = true;
    var NS = 'http://www.w3.org/2000/svg';
    var SERIES = [['income', 'Money in', '#2E6B2C'], ['expense', 'Expenses', '#D9773F'], ['debt', 'Debt payments', '#8C4A72'], ['saving', 'Savings', '#3A92B8']];
    var months = [];
    for (var i = 5; i >= 0; i--) {
      var dt = new Date(Y, M - i, 1), key = dt.getFullYear() + '-' + pad(dt.getMonth() + 1);
      var o = { key: key, label: dt.toLocaleDateString('en-US', { month: 'short' }), full: dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), income: 0, expense: 0, debt: 0, saving: 0, ministry: 0, n: 0, current: i === 0 };
      entries.forEach(function (e) { if (e && e.date && e.date.slice(0, 7) === key && o.hasOwnProperty(e.type)) { o[e.type] += +e.amount || 0; o.n++; } });
      o.out = o.expense + o.debt + o.saving + o.ministry;
      months.push(o);
    }
    if (!months.some(function (o) { return o.n; })) { $('dm-chart-wrap').hidden = true; return; }
    $('dm-chart-wrap').hidden = false;
    chartW = $('dm-plot').clientWidth;
    var LINES = [['income', 'Money in', '#2E6B2C'], ['out', 'Money out', '#D9773F']];
    $('dm-legend').innerHTML = LINES.map(function (p) { return '<span><i class="dm-lg-l" style="--c:' + p[2] + '"></i>' + p[1] + '</span>'; }).join('') +
      '<span><i class="dm-lg-a is-up"></i>Left over</span><span><i class="dm-lg-a is-down"></i>Overspent</span>';

    var compact;
    try { compact = new Intl.NumberFormat(undefined, { style: 'currency', currency: fmt.resolvedOptions().currency || 'PHP', notation: 'compact', maximumFractionDigits: 1 }); }
    catch (e) { compact = { format: function (n) { return Math.round(n / 1000) + 'k'; } }; }

    var plot = $('dm-plot');
    var W = Math.max(260, Math.round(plot.clientWidth || 460)), H = W < 420 ? 200 : 220, L = W < 400 ? 44 : 52, R = 14, T = 12, B = 28;
    var max = Math.max.apply(null, months.map(function (o) { return Math.max(o.income, o.out); })) * 1.15 || 1; // headroom for the +/− labels
    var step = Math.pow(10, Math.floor(Math.log10(max / 3)));
    var nice = [1, 2, 2.5, 5, 10].map(function (k) { return k * step; }).filter(function (k) { return max / k <= 4; })[0] || step * 10;
    var top = Math.ceil(max / nice) * nice;
    var y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var edge = Math.min(48, (W - L - R) * 0.12);
    var x = function (i) { return L + edge + (W - L - R - edge * 2) * i / (months.length - 1); };
    var slot = (W - L - R) / months.length;

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'dm-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Last 6 months, money in vs money out: ' + months.map(function (o) { return o.full + ': in ' + m(o.income) + ', out ' + m(o.out) + (o.income - o.out < 0 ? ', overspent by ' : ', left over ') + m(Math.abs(o.income - o.out)); }).join('; '));
    var html = '<defs><linearGradient id="dm-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E6B2C" stop-opacity=".18"/><stop offset="1" stop-color="#2E6B2C" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="dm-area-x" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9773F" stop-opacity=".14"/><stop offset="1" stop-color="#D9773F" stop-opacity="0"/></linearGradient></defs>';
    for (var g = 0; g <= top + 1e-9; g += nice) {
      html += '<line class="' + (g ? 'dm-grid' : 'dm-base') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '"/>' +
        '<text class="dm-axis" x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + (g ? compact.format(g) : '0') + '</text>';
    }
    months.forEach(function (o, i) {
      html += '<text class="dm-x' + (o.current ? ' is-current' : '') + '" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + o.label + '</text>';
    });
    function curve(P, move) { // monotone curve through points: never overshoots the real totals
      var n = P.length, dx = [], m0 = [], t = [];
      for (var i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m0[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
      t[0] = m0[0]; t[n - 1] = m0[n - 2];
      for (i = 1; i < n - 1; i++) t[i] = (m0[i - 1] * m0[i] <= 0) ? 0 : (m0[i - 1] + m0[i]) / 2;
      var p = (move ? 'M' : 'L') + P[0][0] + ',' + P[0][1];
      for (i = 0; i < n - 1; i++) p += 'C' + (P[i][0] + dx[i] / 3) + ',' + (P[i][1] + t[i] * dx[i] / 3) + ' ' + (P[i + 1][0] - dx[i] / 3) + ',' + (P[i + 1][1] - t[i + 1] * dx[i] / 3) + ' ' + P[i + 1][0] + ',' + P[i + 1][1];
      return p;
    }
    var pts = function (key) { return months.map(function (o, i) { return [x(i), y(o[key])]; }); };
    var inPath = curve(pts('income'), true), outPath = curve(pts('out'), true);
    var between = inPath + curve(pts('out').reverse(), false) + 'Z';
    var bottom = y(0), top0 = T - 2;
    html += '<clipPath id="dm-clip-up"><path d="' + outPath + 'L' + x(months.length - 1) + ',' + top0 + 'L' + x(0) + ',' + top0 + 'Z"/></clipPath>' +
      '<clipPath id="dm-clip-down"><path d="' + outPath + 'L' + x(months.length - 1) + ',' + bottom + 'L' + x(0) + ',' + bottom + 'Z"/></clipPath>';
    html += '<path class="dm-gap is-up" clip-path="url(#dm-clip-up)" d="' + between + '"/>';
    html += '<path class="dm-gap is-down" clip-path="url(#dm-clip-down)" d="' + between + '"/>';
    html += '<path class="dm-line" d="' + outPath + '" style="stroke:#D9773F"/>';
    html += '<path class="dm-line is-main" d="' + inPath + '" style="stroke:#2E6B2C"/>';
    LINES.forEach(function (sr) {
      months.forEach(function (o, i) {
        html += '<circle class="dm-dot" cx="' + x(i) + '" cy="' + y(o[sr[0]]) + '" r="' + (sr[0] === 'income' ? 4.5 : 4) + '" style="fill:' + sr[2] + '"/>';
      });
    });
    // small net label above each month: +left / −over
    months.forEach(function (o, i) {
      if (!o.n) return;
      var net = o.income - o.out, yy = Math.min(y(o.income), y(o.out)) - 13;
      html += '<text class="dm-net ' + (net < 0 ? 'is-down' : 'is-up') + '" x="' + x(i) + '" y="' + Math.max(yy, T + 8) + '" text-anchor="middle">' + (net < 0 ? '−' : '+') + compact.format(Math.abs(net)) + '</text>';
    });
    html += '<line class="dm-cross" id="dm-cross" x1="0" x2="0" y1="' + T + '" y2="' + y(0) + '" visibility="hidden"/>';
    months.forEach(function (o, i) {
      html += '<rect class="dm-hit dm-col" data-i="' + i + '" tabindex="0" x="' + (x(i) - slot / 2) + '" y="0" width="' + slot + '" height="' + H + '"/>';
    });
    svg.innerHTML = html;
    plot.textContent = ''; plot.appendChild(svg);
    var tip = $('dm-tip'), cross = svg.querySelector('#dm-cross');
    function show(g) {
      var i = +g.getAttribute('data-i'), o = months[i];
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      var old = svg.querySelector('.dm-hover'); if (old) old.remove();
      var hg = document.createElementNS(NS, 'g'); hg.setAttribute('class', 'dm-hover');
      hg.innerHTML = LINES.map(function (p) { return '<circle cx="' + x(i) + '" cy="' + y(o[p[0]]) + '" r="6" style="fill:' + p[2] + '"/>'; }).join('');
      svg.insertBefore(hg, cross.nextSibling);
      var net = o.income - o.out;
      tip.innerHTML = '<strong>' + o.full + (o.current ? ' (so far)' : '') + '</strong>' + (o.n ?
        '<span><i style="background:#2E6B2C"></i>Money in<b>' + m(o.income) + '</b></span>' +
        '<span><i style="background:#D9773F"></i>Money out<b>' + m(o.out) + '</b></span>' +
        '<span class="dm-tip-part">Expenses<b>' + m(o.expense) + '</b></span><span class="dm-tip-part">Debt payments<b>' + m(o.debt) + '</b></span><span class="dm-tip-part">Savings<b>' + m(o.saving) + '</b></span>' + (o.ministry ? '<span class="dm-tip-part">Ministry<b>' + m(o.ministry) + '</b></span>' : '') +
        '<span class="dm-tip-net">' + (net < 0 ? 'Over by' : 'Left over') + '<b>' + m(Math.abs(net)) + '</b></span>' : '<span>No entries</span>');
      tip.hidden = false;
      var box = plot.getBoundingClientRect();
      var px = x(i) / W * box.width, half = tip.offsetWidth / 2 + 4;
      tip.style.left = Math.min(Math.max(px, half), box.width - half) + 'px';
    }
    function hide() {
      tip.hidden = true; cross.setAttribute('visibility', 'hidden');
      var old = svg.querySelector('.dm-hover'); if (old) old.remove();
    }
    Array.prototype.forEach.call(svg.querySelectorAll('.dm-col'), function (g) {
      g.addEventListener('mouseenter', function () { show(g); });
      g.addEventListener('focus', function () { show(g); });
      g.addEventListener('click', function () { show(g); });
      g.addEventListener('mouseleave', hide);
      g.addEventListener('blur', hide);
    });
  }

  /* ---------- Goals for this year (tre-year-goals-YYYY), editable right here ---------- */
  (function yearGoals() {
    var KEY = 'tre-year-goals-' + Y;
    var goals = load(KEY, []); if (!Array.isArray(goals)) goals = [];
    var list = $('dy-list'), form = $('dy-form'), input = $('dy-input');
    $('dg-title').textContent = 'My goals for ' + Y;
    function save() { try { localStorage.setItem(KEY, JSON.stringify(goals)); } catch (e) {} }
    function render() {
      list.textContent = '';
      goals.forEach(function (g) {
        var li = document.createElement('li');
        li.className = 'dy-item' + (g.done ? ' is-done' : '');
        var label = document.createElement('label');
        var box = document.createElement('input'); box.type = 'checkbox'; box.checked = !!g.done;
        box.addEventListener('change', function () { g.done = box.checked; g.doneAt = g.done ? ymd(new Date()) : null; save(); render(); });
        var text = document.createElement('span'); text.textContent = g.text;
        label.append(box, text);
        var del = document.createElement('button');
        del.type = 'button'; del.className = 'dy-del'; del.setAttribute('aria-label', 'Remove "' + g.text + '"'); del.title = 'Remove'; del.textContent = '\u00D7';
        del.addEventListener('click', function () { goals = goals.filter(function (x) { return x !== g; }); save(); render(); });
        li.append(label, del);
        list.appendChild(li);
      });
      var done = goals.filter(function (g) { return g.done; }).length;
      $('dy-empty').hidden = goals.length > 0;
      $('dy-progress').hidden = !goals.length;
      $('dy-bar').style.width = (goals.length ? Math.round(done / goals.length * 100) : 0) + '%';
      $('dy-count').textContent = goals.length ? done + ' of ' + goals.length + ' done' : '';
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var t = input.value.trim().replace(/\s+/g, ' ');
      if (!t) { input.focus(); return; }
      goals.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text: t.slice(0, 100), done: false, added: ymd(new Date()) });
      input.value = ''; save(); render(); input.focus();
    });
    render();
  })();

  /* ---------- Schedule (same repeat rules as schedule.js) ---------- */
  (function schedule() {
    var events = load('tre-schedule', []); if (!Array.isArray(events)) events = [];
    var KIND = { event: ['Event', '#E0A92A'], task: ['Task', '#3A92B8'], appointment: ['Appointment', '#93B83A'] };
    // same optional details as the Schedule page
    function extra(e) {
      var k = kindOf(e);
      if (k === 'task') return [e.deadline ? 'Due ' + fromKey(e.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + (e.deadlineTime ? ', ' + fmtT(e.deadlineTime) : '') : '', e.desc];
      if (k === 'event') return [e.location, e.note];
      return [e.note];
    }
    var kindOf = function (e) { return KIND[e.kind] ? e.kind : e.cat === 'appointment' ? 'appointment' : ['task', 'assignment', 'deadline'].indexOf(e.cat) > -1 ? 'task' : 'event'; };
    var toMin = function (t) { var p = String(t || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
    var fromKey = function (k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
    var dn = function (k) { var p = k.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; };
    function occurs(e, k) {
      if (!e.date || k < e.date || (e.until && k > e.until) || (e.skip || []).indexOf(k) >= 0) return false;
      var a = fromKey(e.date), b = fromKey(k);
      switch (e.repeat) {
        case 'daily': return true;
        case 'weekdays': return b.getDay() >= 1 && b.getDay() <= 5;
        case 'weekly': return a.getDay() === b.getDay();
        case 'biweekly': return a.getDay() === b.getDay() && ((dn(k) - dn(e.date)) / 7) % 2 === 0;
        case 'monthly': return a.getDate() === b.getDate();
        default: return k === e.date;
      }
    }
    var fmtT = function (t) { var mm = toMin(t), hh = Math.floor(mm / 60); return ((hh + 11) % 12 + 1) + ':' + pad(mm % 60) + (hh < 12 ? ' AM' : ' PM'); };
    var on = function (k) {
      return events.filter(function (e) { return occurs(e, k); })
        .sort(function (a, b) { return (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || toMin(a.start) - toMin(b.start); });
    };
    var view = new Date(Y, M, 1), sel = ymd(today), box = $('dash-sched');

    function draw() {
      var vy = view.getFullYear(), vm = view.getMonth();
      var first = new Date(vy, vm, 1), lead = first.getDay(), dim = new Date(vy, vm + 1, 0).getDate();
      var cells = '';
      for (var i = 0; i < lead; i++) cells += '<span class="dc-cell is-blank" aria-hidden="true"></span>';
      for (var d = 1; d <= dim; d++) {
        var k = ymd(new Date(vy, vm, d)), list = on(k), cls = 'dc-cell';
        if (k === ymd(today)) cls += ' is-today';
        if (k === sel) cls += ' is-sel';
        if (list.length) cls += ' has-items';
        if (list.some(function (e) { return e.important; })) cls += ' is-gold';
        var hol = window.TREHolidays ? TREHolidays.name(k) : '';
        if (hol) cls += ' is-holiday';
        var dots = list.slice(0, 3).map(function (e) { return '<i style="background:' + KIND[kindOf(e)][1] + '"></i>'; }).join('');
        cells += '<button type="button" class="' + cls + '" data-k="' + k + '" aria-pressed="' + (k === sel) + '" aria-label="' +
          new Date(vy, vm, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + ', ' + (list.length ? list.length + (list.length === 1 ? ' item' : ' items') : 'nothing planned') + (cls.indexOf('is-gold') > -1 ? ', important day' : '') + (hol ? ', holiday: ' + esc(hol) : '') + '"' + (hol ? ' title="' + esc(hol) + '"' : '') + '>' +
          '<span>' + d + '</span><span class="dc-dots">' + dots + (list.length > 3 ? '<b>+</b>' : '') + '</span></button>';
      }
      var selList = on(sel), selDate = fromKey(sel);
      var items = selList.length ? '<ul class="dc-list">' + selList.map(function (e) {
        var t = KIND[kindOf(e)];
        return '<li style="--c:' + t[1] + '"><span class="dc-time">' + (e.allDay ? 'All day' : fmtT(e.start)) + '</span><span class="dc-main"><strong>' + esc(e.title) + '</strong><em>' + [t[0], e.important ? 'Important day' : ''].concat(extra(e).map(function (x) { return x && esc(x); })).filter(Boolean).join(' · ') + '</em></span></li>';
      }).join('') + '</ul>' : '<p class="dc-free">' + (events.length ? 'Nothing planned.' : 'Your schedule is empty.') + ' <a href="schedule.html">Add something <span aria-hidden="true">&rarr;</span></a></p>';
      box.innerHTML =
        '<div class="dc-top"><button type="button" class="dc-nav" data-step="-1" aria-label="Previous month">&lsaquo;</button>' +
        '<strong>' + view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) + '</strong>' +
        '<button type="button" class="dc-nav" data-step="1" aria-label="Next month">&rsaquo;</button></div>' +
        '<div class="dc-dow" aria-hidden="true"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>' +
        '<div class="dc-grid">' + cells + '</div>' +
        '<div class="dc-legend">' + Object.keys(KIND).map(function (k) { return '<span><i style="background:' + KIND[k][1] + '"></i>' + KIND[k][0] + '</span>'; }).join('') + '<span class="dc-legend-gold"><b aria-hidden="true"></b>Important</span>' + '<span class="sp-legend-hol"><b aria-hidden="true">25</b>Holiday</span>' + '</div>' +
        '<div class="dc-day"><p class="dc-day-h">' + (sel === ymd(today) ? 'Today, ' : '') + selDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) + (window.TREHolidays && TREHolidays.name(sel) ? ' <span class="sp-hol-badge">' + esc(TREHolidays.name(sel)) + '</span>' : '') + '</p>' + items + '</div>';
    }
    box.addEventListener('click', function (ev) {
      var nav = ev.target.closest('[data-step]');
      if (nav) { view = new Date(view.getFullYear(), view.getMonth() + (+nav.dataset.step), 1); draw(); if (window.TREHolidays) TREHolidays.need([view.getFullYear()], draw); return; }
      var c = ev.target.closest('[data-k]');
      if (c) { sel = c.dataset.k; draw(); var b = box.querySelector('[data-k="' + sel + '"]'); if (b) b.focus({ preventScroll: true }); }
    });
    draw();
    if (window.TREHolidays) TREHolidays.need([Y - 1, Y, Y + 1], draw); // Philippine holidays in red
  })();
})();
