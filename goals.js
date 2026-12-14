/* Today's Goals: a simple daily task tracker saved in this browser (localStorage).
   Each day gets its own list; unfinished goals from yesterday can be brought over. */
(function () {
  var PREFIX = 'tre-goals-';

  function dayKey(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return PREFIX + d.getFullYear() + '-' + m + '-' + day;
  }
  function load(key) {
    try { var v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : []; }
    catch (e) { return []; }
  }
  function save(key, items) {
    try { localStorage.setItem(key, JSON.stringify(items)); } catch (e) { /* storage full or blocked */ }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  var today = new Date();
  var yesterday = new Date(today); yesterday.setDate(today.getDate() - 1);
  var KEY = dayKey(today), YKEY = dayKey(yesterday);
  var goals = load(KEY);

  var $ = function (id) { return document.getElementById(id); };
  var list = $('goals-list'), form = $('goals-form'), input = $('goals-input');
  var empty = $('goals-empty'), foot = $('goals-foot'), carry = $('goals-carry');

  $('goals-date').textContent = today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

  function render() {
    list.textContent = '';
    goals.forEach(function (g) {
      var li = document.createElement('li');
      li.className = 'goal' + (g.done ? ' is-done' : '');

      var label = document.createElement('label');
      var box = document.createElement('input');
      box.type = 'checkbox'; box.checked = g.done;
      box.addEventListener('change', function () { g.done = box.checked; commit(); });
      var mark = document.createElement('span'); mark.className = 'goal-check'; mark.setAttribute('aria-hidden', 'true');
      var text = document.createElement('span'); text.className = 'goal-text'; text.textContent = g.text;
      label.append(box, mark, text);

      var del = document.createElement('button');
      del.type = 'button'; del.className = 'goal-del';
      del.setAttribute('aria-label', 'Delete goal: ' + g.text); del.title = 'Delete';
      del.innerHTML = '&times;';
      del.addEventListener('click', function () {
        goals = goals.filter(function (x) { return x.id !== g.id; }); commit(); input.focus();
      });

      li.append(label, del);
      list.appendChild(li);
    });

    var total = goals.length, done = goals.filter(function (g) { return g.done; }).length;
    var pct = total ? Math.round(done / total * 100) : 0;
    $('goals-count').textContent = total === 0 ? 'No goals yet'
      : (done === total ? 'All ' + total + ' done. Well done!' : done + ' of ' + total + ' done');
    $('goals-pct').textContent = pct + '%';
    $('goals-bar-fill').style.width = pct + '%';
    document.querySelector('.goals-bar').setAttribute('aria-valuenow', pct);
    empty.hidden = total > 0;
    foot.hidden = total === 0;
    $('goals-clear').disabled = done === 0;

    var leftover = load(YKEY).filter(function (g) { return !g.done; })
      .filter(function (g) { return !goals.some(function (x) { return x.text === g.text; }); });
    carry.hidden = leftover.length === 0;
    if (leftover.length) carry.textContent = 'Bring over ' + leftover.length + ' unfinished goal' + (leftover.length > 1 ? 's' : '') + ' from yesterday';
    carry.onclick = function () {
      leftover.forEach(function (g) { goals.push({ id: uid(), text: g.text, done: false }); });
      commit();
    };
  }
  function commit() { save(KEY, goals); render(); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    goals.push({ id: uid(), text: text, done: false });
    input.value = '';
    commit();
    input.focus();
  });
  $('goals-clear').addEventListener('click', function () {
    goals = goals.filter(function (g) { return !g.done; }); commit();
  });

  render();
})();
