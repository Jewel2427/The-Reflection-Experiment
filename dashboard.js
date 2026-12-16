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
    var income = sum('income'), exp = sum('expense'), debt = sum('debt'), saved = sum('saving');
    var left = r2(income - exp - debt - saved);

    // self allowance: 10% of every salary ever added, minus Allowance expenses
    var earned = r2(entries.reduce(function (s, e) { return e.type === 'income' && e.category === 'Salary' ? s + (+e.amount || 0) : s; }, 0) * 0.10);
    var spentA = r2(entries.reduce(function (s, e) { return e.type === 'expense' && e.category === 'Allowance' ? s + (+e.amount || 0) : s; }, 0));

    if (entries.length) drawChart(entries, m, fmt);
    if (!list.length && !earned) { $('dash-money').innerHTML = empty('No money entries yet for ' + monthName + '.', 'budget.html', 'Add your first entry'); return; }

    // where the money went (biggest expense category)
    var cats = {};
    list.forEach(function (e) { if (e.type === 'expense') cats[e.category || 'Others'] = (cats[e.category || 'Others'] || 0) + (+e.amount || 0); });
    var top = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; })[0];

    var base = Math.max(income, exp + debt + saved) || 1;
    var parts = [
      ['Expenses', exp, '#257de0'], ['Debt payments', debt, '#f47230'], ['Savings', saved, '#00b894'], ['Left', Math.max(left, 0), '#DCE5D8']
    ].filter(function (p) { return p[1] > 0; });

    var html = '<div class="dm-hero"><span>Left this month</span><strong class="' + (left < 0 ? 'is-neg' : '') + '">' + (left < 0 ? '−' : '') + m(Math.abs(left)) + '</strong>' +
      '<small>' + (income ? 'of ' + m(income) + ' money in' : 'No money in logged yet') + '</small></div>';
    if (parts.length) {
      html += '<div class="dm-bar" role="img" aria-label="' + parts.map(function (p) { return p[0] + ' ' + m(p[1]); }).join(', ') + '">' +
        parts.map(function (p) { return '<span style="flex:' + p[1] + ';background:' + p[2] + '" title="' + p[0] + ': ' + m(p[1]) + '"></span>'; }).join('') + '</div>';
    }
    html += '<ul class="dm-list">' +
      [['Money in', income, '#2E6B2C'], ['Expenses', exp, '#257de0'], ['Debt payments', debt, '#f47230'], ['Savings', saved, '#00b894']].map(function (r) {
        return '<li><span><i style="background:' + r[2] + '"></i>' + r[0] + '</span><strong>' + m(r[1]) + '</strong></li>';
      }).join('') + '</ul>';
    var foot = [];
    if (top) foot.push('Most spent on <strong>' + esc(top) + '</strong> (' + m(cats[top]) + ')');
    if (earned) foot.push('Self allowance left: <strong>' + (earned - spentA < 0 ? '−' : '') + m(Math.abs(r2(earned - spentA))) + '</strong>');
    if (income) foot.push('Savings rate: <strong>' + Math.round(saved / income * 100) + '%</strong>');
    if (foot.length) html += '<p class="dash-foot">' + foot.join('<br>') + '</p>';
    $('dash-money').innerHTML = html;
  })();

  /* ---------- 6-month chart: where each month's money went ---------- */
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
    var SERIES = [['income', 'Money in', '#2E6B2C'], ['expense', 'Expenses', '#257de0'], ['debt', 'Debt payments', '#f47230'], ['saving', 'Savings', '#00b894']];
    // one point per day of this month: what came in / went out that day, plus running totals
    var days = [], run = { income: 0, expense: 0, debt: 0, saving: 0 }, any = false;
    for (var dd = 1; dd <= daysInMonth; dd++) {
      var k = monthKey + '-' + pad(dd);
      var o = { d: dd, date: new Date(Y, M, dd), day: { income: 0, expense: 0, debt: 0, saving: 0 }, n: 0, future: dd > dayOfMonth };
      entries.forEach(function (e) { if (e && e.date === k && o.day.hasOwnProperty(e.type)) { o.day[e.type] += +e.amount || 0; o.n++; any = true; } });
      SERIES.forEach(function (sr) { run[sr[0]] += o.day[sr[0]]; o[sr[0]] = run[sr[0]]; });
      days.push(o);
    }
    if (!any) { $('dm-chart-wrap').hidden = true; return; }
    $('dm-chart-wrap').hidden = false;
    $('dm-chart-title').textContent = today.toLocaleDateString('en-US', { month: 'long' }) + ', day by day (running total)';
    chartW = $('dm-plot').clientWidth;
    $('dm-legend').innerHTML = SERIES.map(function (p) { return '<span><i class="dm-lg-l" style="--c:' + p[2] + '"></i>' + p[1] + '</span>'; }).join('');

    var compact;
    try { compact = new Intl.NumberFormat(undefined, { style: 'currency', currency: fmt.resolvedOptions().currency || 'PHP', notation: 'compact', maximumFractionDigits: 1 }); }
    catch (e) { compact = { format: function (n) { return Math.round(n / 1000) + 'k'; } }; }

    var plot = $('dm-plot');
    var W = Math.max(280, Math.round(plot.clientWidth || 560)), H = W < 480 ? 210 : 240, L = W < 400 ? 44 : 52, R = 14, T = 12, B = 28;
    var max = Math.max(run.income, run.expense, run.debt, run.saving) || 1;
    var step = Math.pow(10, Math.floor(Math.log10(max / 3)));
    var nice = [1, 2, 2.5, 5, 10].map(function (k) { return k * step; }).filter(function (k) { return max / k <= 4; })[0] || step * 10;
    var top = Math.ceil(max / nice) * nice;
    var y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var x = function (d) { return L + 6 + (W - L - R - 12) * (d - 1) / (daysInMonth - 1); };
    var slot = (W - L - R) / daysInMonth;
    var shown = days.filter(function (o) { return !o.future; });
    var lastD = shown.length ? shown[shown.length - 1].d : 1;

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('class', 'dm-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'This month so far: money in ' + m(run.income) + ', expenses ' + m(run.expense) + ', debt payments ' + m(run.debt) + ', savings ' + m(run.saving));
    var html = '<defs><linearGradient id="dm-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E6B2C" stop-opacity=".18"/><stop offset="1" stop-color="#2E6B2C" stop-opacity="0"/></linearGradient></defs>';
    for (var g = 0; g <= top + 1e-9; g += nice) {
      html += '<line class="' + (g ? 'dm-grid' : 'dm-base') + '" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '"/>' +
        '<text class="dm-axis" x="' + (L - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + (g ? compact.format(g) : '0') + '</text>';
    }
    // rest of the month (not yet reached), lightly shaded
    if (lastD < daysInMonth) html += '<rect class="dm-future" x="' + (x(lastD) + slot / 2) + '" y="' + T + '" width="' + (W - R - x(lastD) - slot / 2) + '" height="' + (y(0) - T) + '"/>';
    var ticks = W < 480 ? [1, 8, 15, 22, daysInMonth] : [1, 5, 10, 15, 20, 25, daysInMonth];
    ticks.forEach(function (d) {
      html += '<text class="dm-x' + (d === dayOfMonth ? ' is-current' : '') + '" x="' + x(d) + '" y="' + (H - 8) + '" text-anchor="middle">' + days[d - 1].date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + '</text>';
    });
    // smooth curves (monotone, so a running total never appears to dip or overshoot)
    function smoothPath(key) {
      var P = shown.map(function (o) { return [x(o.d), y(o[key])]; });
      if (P.length < 2) return 'M' + P[0][0] + ',' + P[0][1];
      var n = P.length, dx = [], m0 = [], t = [];
      for (var i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; m0[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
      t[0] = m0[0]; t[n - 1] = m0[n - 2];
      for (i = 1; i < n - 1; i++) t[i] = (m0[i - 1] * m0[i] <= 0) ? 0 : (m0[i - 1] + m0[i]) / 2;
      for (i = 0; i < n - 1; i++) {
        if (m0[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
        var a1 = t[i] / m0[i], b1 = t[i + 1] / m0[i], h = a1 * a1 + b1 * b1;
        if (h > 9) { var k3 = 3 / Math.sqrt(h); t[i] = k3 * a1 * m0[i]; t[i + 1] = k3 * b1 * m0[i]; }
      }
      var p = 'M' + P[0][0] + ',' + P[0][1];
      for (i = 0; i < n - 1; i++) {
        p += 'C' + (P[i][0] + dx[i] / 3) + ',' + (P[i][1] + t[i] * dx[i] / 3) + ' ' + (P[i + 1][0] - dx[i] / 3) + ',' + (P[i + 1][1] - t[i + 1] * dx[i] / 3) + ' ' + P[i + 1][0] + ',' + P[i + 1][1];
      }
      return p;
    }
    var endX = x(lastD);
    html += '<defs><linearGradient id="dm-area-x" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#257de0" stop-opacity=".14"/><stop offset="1" stop-color="#257de0" stop-opacity="0"/></linearGradient></defs>';
    html += '<path class="dm-area" d="' + smoothPath('income') + 'L' + endX + ',' + y(0) + 'L' + x(1) + ',' + y(0) + 'Z"/>';
    html += '<path class="dm-area-x" d="' + smoothPath('expense') + 'L' + endX + ',' + y(0) + 'L' + x(1) + ',' + y(0) + 'Z"/>';
    SERIES.slice(1).concat([SERIES[0]]).forEach(function (sr) {
      html += '<path class="dm-line' + (sr[0] === 'income' ? ' is-main' : '') + '" d="' + smoothPath(sr[0]) + '" style="stroke:' + sr[2] + '"/>';
    });
    // dots only on days something happened for that line, plus today's end point
    SERIES.forEach(function (sr) {
      shown.forEach(function (o) {
        var end = o.d === lastD;
        if (!end) return;
        html += '<circle class="dm-dot' + (end ? ' is-end' : '') + '" data-i="' + (o.d - 1) + '" cx="' + x(o.d) + '" cy="' + y(o[sr[0]]) + '" r="' + (sr[0] === 'income' ? 4.5 : 3.5) + '" style="fill:' + sr[2] + '"/>';
      });
    });
    html += '<line class="dm-cross" id="dm-cross" x1="0" x2="0" y1="' + T + '" y2="' + y(0) + '" visibility="hidden"/>';
    shown.forEach(function (o) {
      html += '<rect class="dm-hit dm-col" data-i="' + (o.d - 1) + '" tabindex="' + (o.n || o.d === lastD ? 0 : -1) + '" x="' + (x(o.d) - slot / 2) + '" y="0" width="' + slot + '" height="' + H + '"/>';
    });
    svg.innerHTML = html;
    plot.textContent = ''; plot.appendChild(svg);

    var tip = $('dm-tip'), cross = svg.querySelector('#dm-cross');
    function show(g) {
      var i = +g.getAttribute('data-i'), o = days[i];
      cross.setAttribute('x1', x(o.d)); cross.setAttribute('x2', x(o.d)); cross.setAttribute('visibility', 'visible');
      var old = svg.querySelector('.dm-hover'); if (old) old.remove();
      var hg = document.createElementNS(NS, 'g'); hg.setAttribute('class', 'dm-hover');
      hg.innerHTML = SERIES.map(function (p) { return '<circle cx="' + x(o.d) + '" cy="' + y(o[p[0]]) + '" r="' + (p[0] === 'income' ? 5.5 : 4.5) + '" style="fill:' + p[2] + '"/>'; }).join('');
      svg.insertBefore(hg, cross.nextSibling);
      var todayLines = SERIES.filter(function (p) { return o.day[p[0]]; }).map(function (p) { return '<span><i style="background:' + p[2] + '"></i>' + p[1] + '<b>+' + m(o.day[p[0]]) + '</b></span>'; }).join('');
      var net = o.income - o.expense - o.debt - o.saving;
      tip.innerHTML = '<strong>' + o.date.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric' }) + '</strong>' +
        (todayLines ? '<em class="dm-tip-sub">That day</em>' + todayLines : '<em class="dm-tip-sub">Nothing logged that day</em>') +
        '<em class="dm-tip-sub">Month so far</em>' +
        SERIES.map(function (p) { return '<span><i style="background:' + p[2] + '"></i>' + p[1] + '<b>' + m(o[p[0]]) + '</b></span>'; }).join('') +
        '<span class="dm-tip-net">' + (net < 0 ? 'Over by' : 'Left') + '<b>' + m(Math.abs(net)) + '</b></span>';
      tip.hidden = false;
      var box = plot.getBoundingClientRect();
      var px = x(o.d) / W * box.width, half = tip.offsetWidth / 2 + 4;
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
    var GROUP = { class: 'school', study: 'school', assignment: 'school', shift: 'work', meeting: 'work', task: 'work', personal: 'life', exercise: 'life', rest: 'life', exam: 'important', deadline: 'important', appointment: 'important' };
    var G = [['school', 'School', '#3a78c2'], ['work', 'Work', '#d99a2b'], ['life', 'Life', '#2f7a3a'], ['important', 'Important', '#b0457f']];
    var LABEL = { class: 'Class', study: 'Study time', assignment: 'Assignment', shift: 'Work shift', meeting: 'Meeting', task: 'Work task', personal: 'Personal', exercise: 'Exercise', rest: 'Rest / family', exam: 'Exam', deadline: 'Deadline', appointment: 'Appointment' };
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
    if (!events.length) { $('dash-sched').innerHTML = empty('Your schedule is empty. Add your classes, shifts or plans.', 'schedule.html', 'Plan your week'); return; }

    var mins = { school: 0, work: 0, life: 0, important: 0 }, count = 0, upcomingImportant = [], left = 0;
    for (var d = 1; d <= daysInMonth; d++) {
      var k = ymd(new Date(Y, M, d));
      events.forEach(function (e) {
        if (!occurs(e, k)) return;
        count++;
        var g = GROUP[e.cat] || 'life';
        if (!e.allDay) mins[g] += Math.max(0, toMin(e.end) - toMin(e.start));
        if (d >= dayOfMonth) { left++; if (g === 'important') upcomingImportant.push([k, e]); }
      });
    }
    var totalMin = mins.school + mins.work + mins.life + mins.important;
    var h = function (n) { var v = Math.round(n / 6) / 10; return (v % 1 ? v : Math.round(v)) + 'h'; };
    var html = '<div class="ds-top"><div><strong>' + count + '</strong><span>' + (count === 1 ? 'thing' : 'things') + ' planned</span></div>' +
      '<div><strong>' + h(totalMin) + '</strong><span>scheduled</span></div><div><strong>' + left + '</strong><span>still ahead</span></div></div>';
    html += '<p class="dash-mini-l">Hours by type</p><ul class="ds-bars">' + G.map(function (g) {
      var w = totalMin ? Math.round(mins[g[0]] / totalMin * 100) : 0;
      return '<li><span class="ds-name"><i style="background:' + g[2] + '"></i>' + g[1] + '</span><span class="ds-track"><span style="width:' + w + '%;background:' + g[2] + '"></span></span><strong>' + h(mins[g[0]]) + '</strong></li>';
    }).join('') + '</ul>';
    if (upcomingImportant.length) {
      html += '<p class="dash-mini-l">Coming up</p><ul class="ds-up">' + upcomingImportant.slice(0, 3).map(function (x) {
        var dt = fromKey(x[0]);
        return '<li><span>' + dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + '</span><strong>' + esc(x[1].title) + '</strong><em>' + (LABEL[x[1].cat] || '') + '</em></li>';
      }).join('') + '</ul>';
    } else {
      html += '<p class="dash-foot">No exams, deadlines or appointments left this month.</p>';
    }
    $('dash-sched').innerHTML = html;
  })();
})();
