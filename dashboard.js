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

  /* ---------- Goals (tre-goals-YYYY-MM-DD) ---------- */
  (function goals() {
    var total = 0, done = 0, active = 0, perfect = 0, streak = 0, bars = '';
    for (var d = 1; d <= daysInMonth; d++) {
      var date = new Date(Y, M, d), key = 'tre-goals-' + ymd(date);
      var list = load(key, []); if (!Array.isArray(list)) list = [];
      var t = list.length, c = list.filter(function (g) { return g && g.done; }).length;
      total += t; done += c;
      if (t) active++;
      if (t && c === t) perfect++;
      var future = date > today, rate = t ? c / t : 0;
      var label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ': ' + (future ? 'coming up' : t ? c + ' of ' + t + ' done' : 'no goals');
      bars += '<span class="dg-day' + (future ? ' is-future' : '') + (d === dayOfMonth ? ' is-today' : '') + (t ? '' : ' is-none') + '" title="' + label + '"><i style="height:' + (t ? Math.max(rate * 100, 8) : 0) + '%"></i></span>';
    }
    // current streak: days in a row (ending today or yesterday) with every goal done
    for (var s = 0; s < 366; s++) {
      var day = new Date(today); day.setDate(today.getDate() - s);
      var l = load('tre-goals-' + ymd(day), []);
      if (!Array.isArray(l) || !l.length) { if (s === 0) continue; break; }
      if (l.every(function (g) { return g && g.done; })) streak++; else if (s === 0) continue; else break;
    }
    if (!total) { $('dash-goals').innerHTML = empty('No goals yet this month. Small steps add up.', 'goals.html', 'Set today\'s goals'); return; }
    var pct = Math.round(done / total * 100);
    var C = 2 * Math.PI * 40;
    $('dash-goals').innerHTML =
      '<div class="dg-top"><svg class="dg-ring" viewBox="0 0 100 100" role="img" aria-label="' + pct + '% of goals done">' +
      '<circle cx="50" cy="50" r="40" class="dg-track"/><circle cx="50" cy="50" r="40" class="dg-fill" stroke-dasharray="' + (C * pct / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 50 50)"/>' +
      '<text x="50" y="50" text-anchor="middle" dominant-baseline="central">' + pct + '%</text></svg>' +
      '<div class="dg-nums"><p><strong>' + done + '</strong> of ' + total + ' goals done</p><p><strong>' + active + '</strong> ' + (active === 1 ? 'day' : 'days') + ' with goals</p>' +
      '<p><strong>' + perfect + '</strong> perfect ' + (perfect === 1 ? 'day' : 'days') + '</p>' + (streak ? '<p class="dg-streak">' + streak + '-day streak</p>' : '') + '</div></div>' +
      '<p class="dash-mini-l">Each day this month</p><div class="dg-strip" role="img" aria-label="Daily goal completion for ' + monthName + '">' + bars + '</div>';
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
