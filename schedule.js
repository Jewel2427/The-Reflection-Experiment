// My Schedule: a personal planner for students and workers.
// Everything is saved in this browser only (localStorage "tre-schedule"), like Goals and Budget.
(function () {
  const KEY = 'tre-schedule';
  const LEAF_SVG = '<svg class="sp-leaf" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19l7-7"/></svg>';
  const KINDS = { event: 'Event', task: 'Task', appointment: 'Appointment' };
  const KIND_COLOR = { event: '#E0A92A', task: '#3A92B8', appointment: '#93B83A' }; // yellow, blue, yellow-green
  // items saved before "Type" existed: guess from their old category
  const kindOf = (e) => (KINDS[e.kind] ? e.kind : e.cat === 'appointment' ? 'appointment' : ['task', 'assignment', 'deadline'].includes(e.cat) ? 'task' : 'event');
  const colorOf = (e) => KIND_COLOR[kindOf(e)];
  const gold = (e) => (e.important ? LEAF_SVG : '');
  // the optional details for each type: Event = location + notes, Task = deadline + description, Appointment = notes
  const dueText = (e) => {
    if (!e.deadline) return '';
    const d = fromKey(e.deadline).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    return `Due ${d}${e.deadlineTime ? ', ' + fmtT(e.deadlineTime) : ''}`;
  };
  const details = (e) => {
    const t = kindOf(e);
    if (t === 'task') return [dueText(e), e.desc];
    if (t === 'event') return [e.location ? '\u{1F4CD} ' + e.location : '', e.note];
    return [e.note];
  };
  const REPEAT_LABEL = { daily: 'Every day', weekdays: 'Weekdays', weekly: 'Weekly', biweekly: 'Every 2 weeks', monthly: 'Monthly' };
  const HOUR_PX = 48;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const dayNum = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const weekStartOf = (d) => addDays(d, -d.getDay()); // weeks run Sunday to Saturday
  const toMin = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
  const fmtT = (t) => { const m = toMin(t), h = Math.floor(m / 60); return `${((h + 11) % 12) + 1}:${pad(m % 60)} ${h < 12 ? 'AM' : 'PM'}`; };
  const fmtRange = (e) => (e.allDay ? 'All day' : `${fmtT(e.start)} – ${fmtT(e.end)}`);
  const isMobile = () => window.matchMedia('(max-width: 760px)').matches;

  let events = load();
  let view = localStorage.getItem(KEY + '-view') === 'month' ? 'month' : 'week';
  let cursor = new Date(); cursor.setHours(0, 0, 0, 0);
  let selected = keyOf(cursor);
  let editing = null; // { id, day }

  function load() { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(events)); } catch (e) {} }

  function occursOn(e, k) {
    if (k < e.date || (e.until && k > e.until) || (e.skip || []).includes(k)) return false;
    const a = fromKey(e.date), b = fromKey(k);
    switch (e.repeat) {
      case 'daily': return true;
      case 'weekdays': return b.getDay() >= 1 && b.getDay() <= 5;
      case 'weekly': return a.getDay() === b.getDay();
      case 'biweekly': return a.getDay() === b.getDay() && ((dayNum(k) - dayNum(e.date)) / 7) % 2 === 0;
      case 'monthly': return a.getDate() === b.getDate();
      default: return k === e.date;
    }
  }
  const eventsOn = (k) => events.filter((e) => occursOn(e, k))
    .sort((a, b) => (b.allDay - a.allDay) || toMin(a.start) - toMin(b.start));
  const holiday = (k) => (window.TREHolidays ? TREHolidays.name(k) : ''); // Philippine holiday name or ''
  const isGoldDay = (k) => events.some((e) => e.important && occursOn(e, k)); // golden leaf = important day

  // ---------- views ----------
  function chip(e, k) {
    return `<button type="button" class="sp-ev" data-id="${e.id}" data-day="${k}" style="--c:${colorOf(e)}">
      <span class="sp-ev-t">${gold(e)}<span class="sp-kind sp-kind-${kindOf(e)}">${KINDS[kindOf(e)]}</span>${esc(e.title)}</span><span class="sp-ev-m">${fmtRange(e)}${details(e)[0] ? ' · ' + esc(details(e)[0]) : ''}</span></button>`;
  }

  function agendaItem(e, k, showDay) {
    const day = showDay ? `<span class="sp-ag-day">${fromKey(k).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>` : '';
    return `<li><button type="button" class="sp-ag" data-id="${e.id}" data-day="${k}" style="--c:${colorOf(e)}">
      <span class="sp-ag-time">${day}${fmtRange(e)}</span>
      <span class="sp-ag-main"><strong>${gold(e)}<span class="sp-kind sp-kind-${kindOf(e)}">${KINDS[kindOf(e)]}</span>${esc(e.title)}</strong><span>${[e.important ? 'Important day' : '', e.repeat && e.repeat !== 'none' ? REPEAT_LABEL[e.repeat] : ''].concat(details(e).map((x) => x && esc(x))).filter(Boolean).join(' · ') || '&nbsp;'}</span></span>
    </button></li>`;
  }

  function drawWeek() {
    const start = weekStartOf(cursor), days = [...Array(7)].map((_, i) => addDays(start, i));
    const end = days[6], today = keyOf(new Date());
    $('sp-label').textContent = start.getMonth() === end.getMonth()
      ? `${start.toLocaleDateString('en-US', { month: 'long' })} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`
      : `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    if (isMobile()) { // stacked day lists on small screens
      $('sp-view').innerHTML = `<div class="sp-mweek">${days.map((d) => {
        const k = keyOf(d), list = eventsOn(k);
        return `<div class="sp-mday${k === today ? ' is-today' : ''}${isGoldDay(k) ? ' is-gold' : ''}${holiday(k) ? ' is-holiday' : ''}"><button type="button" class="sp-mday-h" data-add="${k}">
          <span>${d.toLocaleDateString('en-US', { weekday: 'long' })}</span><small>${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</small>${holiday(k) ? `<em class="sp-hol">${esc(holiday(k))}</em>` : ''}<i aria-hidden="true">+</i></button>
          ${list.length ? `<ul class="sp-agenda">${list.map((e) => agendaItem(e, k)).join('')}</ul>` : '<p class="sp-free">Free</p>'}</div>`;
      }).join('')}</div>`;
      return;
    }

    // time range: 6 AM to 10 PM, stretched to fit anything earlier or later
    let lo = 6, hi = 22;
    days.forEach((d) => eventsOn(keyOf(d)).forEach((e) => {
      if (e.allDay) return;
      lo = Math.min(lo, Math.floor(toMin(e.start) / 60));
      hi = Math.max(hi, Math.ceil(Math.max(toMin(e.end), toMin(e.start) + 30) / 60));
    }));
    hi = Math.min(hi, 24);
    const hours = [...Array(hi - lo)].map((_, i) => lo + i);
    const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();

    const head = days.map((d) => {
      const k = keyOf(d);
      return `<div class="sp-wh${k === today ? ' is-today' : ''}${isGoldDay(k) ? ' is-gold' : ''}${holiday(k) ? ' is-holiday' : ''}"${holiday(k) ? ` title="${esc(holiday(k))}"` : ''}><span>${d.toLocaleDateString('en-US', { weekday: 'short' })}</span><strong>${d.getDate()}</strong>${holiday(k) ? `<em class="sp-hol">${esc(holiday(k))}</em>` : ''}</div>`;
    }).join('');
    const allDay = days.map((d) => {
      const k = keyOf(d), list = eventsOn(k).filter((e) => e.allDay);
      return `<div class="sp-allday-cell">${list.map((e) => chip(e, k)).join('')}</div>`;
    }).join('');
    const hasAllDay = days.some((d) => eventsOn(keyOf(d)).some((e) => e.allDay));

    const cols = days.map((d) => {
      const k = keyOf(d);
      const list = eventsOn(k).filter((e) => !e.allDay).map((e) => {
        const s = toMin(e.start), en = Math.max(toMin(e.end) > s ? toMin(e.end) : s + 30, s + 20);
        return { e, s, en };
      });
      // side-by-side lanes for overlaps
      const lanes = [];
      list.forEach((it) => {
        let i = lanes.findIndex((end) => end <= it.s);
        if (i < 0) { i = lanes.length; lanes.push(0); }
        lanes[i] = it.en; it.lane = i;
      });
      list.forEach((it) => { it.of = list.filter((o) => o.s < it.en && o.en > it.s).reduce((m, o) => Math.max(m, o.lane + 1), 1); });
      const blocks = list.map(({ e, s, en, lane, of }) => {
        const top = ((s - lo * 60) / 60) * HOUR_PX, h = Math.max(((en - s) / 60) * HOUR_PX - 2, 20);
        const w = 100 / of;
        return `<div class="sp-block" style="top:${top}px;height:${h}px;left:calc(${lane * w}% + 2px);width:calc(${w}% - 4px)">${chip(e, k)}</div>`;
      }).join('');
      const nowLine = k === today && nowMin >= lo * 60 && nowMin <= hi * 60
        ? `<span class="sp-now" style="top:${((nowMin - lo * 60) / 60) * HOUR_PX}px" aria-hidden="true"></span>` : '';
      return `<div class="sp-col${k === today ? ' is-today' : ''}" data-col="${k}" style="height:${hours.length * HOUR_PX}px">${blocks}${nowLine}</div>`;
    }).join('');

    $('sp-view').innerHTML = `<div class="sp-week">
      <div class="sp-whead"><div></div>${head}</div>
      ${hasAllDay ? `<div class="sp-allday"><div class="sp-allday-l">All day</div>${allDay}</div>` : ''}
      <div class="sp-wbody" id="sp-wbody"><div class="sp-hours">${hours.map((h) => `<span style="height:${HOUR_PX}px">${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}</span>`).join('')}</div>${cols}</div>
    </div>`;
    $('sp-view').dataset.lo = lo;
    const body = $('sp-wbody');
    if (body && !body.dataset.scrolled) { body.scrollTop = Math.max(0, ((Math.min(nowMin, 20 * 60) - lo * 60) / 60 - 2) * HOUR_PX); body.dataset.scrolled = '1'; }
  }

  function drawMonth() {
    const y = cursor.getFullYear(), m = cursor.getMonth(), today = keyOf(new Date());
    $('sp-label').textContent = cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const first = new Date(y, m, 1), start = weekStartOf(first);
    const weeks = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7);
    let cells = '';
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(start, i), k = keyOf(d), list = eventsOn(k);
      const cls = ['sp-mcell'];
      if (d.getMonth() !== m) cls.push('is-out');
      if (k === today) cls.push('is-today');
      if (k === selected) cls.push('is-sel');
      if (isGoldDay(k)) cls.push('is-gold');
      const hol = holiday(k);
      if (hol) cls.push('is-holiday');
      const items = list.slice(0, 3).map((e) => `<span class="sp-mchip" style="--c:${colorOf(e)}">${e.allDay ? '' : fmtT(e.start).replace(':00', '').replace(' ', '').toLowerCase() + ' '}${esc(e.title)}</span>`).join('');
      const dots = list.slice(0, 4).map((e) => `<i style="--c:${colorOf(e)}"></i>`).join('');
      cells += `<button type="button" class="${cls.join(' ')}" data-sel="${k}" aria-label="${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}, ${list.length} ${list.length === 1 ? 'item' : 'items'}${isGoldDay(k) ? ', important day' : ''}${hol ? ', holiday: ' + esc(hol) : ''}"${hol ? ` title="${esc(hol)}"` : ''}>
        <span class="sp-mnum">${d.getDate()}</span>${hol ? `<span class="sp-hol">${esc(hol)}</span>` : ''}<span class="sp-mitems">${items}${list.length > 3 ? `<span class="sp-more">+${list.length - 3} more</span>` : ''}</span><span class="sp-dots">${dots}</span></button>`;
    }
    $('sp-view').innerHTML = `<div class="sp-month"><div class="sp-mdow">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<span>${d}</span>`).join('')}</div><div class="sp-mgrid">${cells}</div></div>`;
  }

  function drawDay() {
    const box = $('sp-day');
    if (view !== 'month') { box.hidden = true; return; }
    box.hidden = false;
    const list = eventsOn(selected);
    const hol = holiday(selected);
    $('sp-day-title').innerHTML = `${fromKey(selected).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${hol ? ` <span class="sp-hol-badge">${esc(hol)}</span>` : ''} <button type="button" class="b-link" data-add="${selected}">+ Add</button>`;
    $('sp-day-list').innerHTML = list.length ? list.map((e) => agendaItem(e, selected)).join('') : '<li class="sp-free">Nothing planned. Enjoy the free time!</li>';
  }

  function drawSide() {
    const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), out = [];
    for (let i = 0; i < 14 && out.length < 5; i++) {
      const k = keyOf(addDays(now, i));
      eventsOn(k).forEach((e) => { if (out.length < 5 && (i > 0 || e.allDay || toMin(e.end) > nowMin)) out.push([e, k]); });
    }
    $('sp-upnext').innerHTML = out.length ? out.map(([e, k]) => agendaItem(e, k, true)).join('') : '<li class="sp-free">Nothing coming up in the next two weeks.</li>';

    // this week's hours by type
    const start = weekStartOf(new Date()), mins = { event: 0, task: 0, appointment: 0 };
    for (let i = 0; i < 7; i++) eventsOn(keyOf(addDays(start, i))).forEach((e) => {
      if (!e.allDay) mins[kindOf(e)] += Math.max(0, toMin(e.end) - toMin(e.start));
    });
    const h = (n) => { const v = Math.round(n / 6) / 10; return `${v % 1 ? v : Math.round(v)}h`; };
    $('sp-stats').innerHTML = `<p class="sp-stats-l">This week</p>` + Object.keys(KINDS).map((t) =>
      `<div class="sp-stat" style="--c:${KIND_COLOR[t]}"><span>${KINDS[t]}s</span><strong>${h(mins[t])}</strong></div>`).join('');
  }

  function draw() {
    document.querySelectorAll('.sp-views button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === view)));
    $('sp-prev').setAttribute('aria-label', view === 'week' ? 'Previous week' : 'Previous month');
    $('sp-next').setAttribute('aria-label', view === 'week' ? 'Next week' : 'Next month');
    view === 'week' ? drawWeek() : drawMonth();
    drawDay(); drawSide();
    // Philippine holidays for the years on screen (redraws once when they arrive)
    if (window.TREHolidays) { const y = cursor.getFullYear(); TREHolidays.need([y - 1, y, y + 1], draw); }
  }

  // ---------- form ----------
  const form = $('sp-form');
  $('sp-legend').innerHTML = Object.keys(KINDS).map((t) => `<span><i style="background:${KIND_COLOR[t]}"></i>${KINDS[t]}</span>`).join('') +
    `<span class="sp-legend-gold"><b aria-hidden="true"></b>Important day</span><span class="sp-legend-hol"><b aria-hidden="true">25</b>Holiday</span>`;

  function syncForm() {
    const kind = form.kind.value || 'event';
    form.querySelectorAll('.sp-extra').forEach((box) => { box.hidden = box.dataset.for !== kind; });
    $('sp-leafbtn').hidden = kind !== 'event'; // golden leaf is for events only
    const allDay = form.allDay.checked;
    form.start.disabled = form.end.disabled = allDay;
    $('sp-until-wrap').hidden = form.repeat.value === 'none';
    checkClash();
  }
  function checkClash() {
    const warn = $('sp-warn');
    if (form.allDay.checked || !form.date.value) { warn.hidden = true; return; }
    const s = toMin(form.start.value), en = toMin(form.end.value);
    const clash = eventsOn(form.date.value).find((e) => !e.allDay && (!editing || e.id !== editing.id) && toMin(e.start) < en && toMin(e.end) > s);
    warn.hidden = !clash;
    if (clash) warn.textContent = `Heads up: this overlaps with "${clash.title}" (${fmtRange(clash)}).`;
  }
  ['change', 'input'].forEach((t) => form.addEventListener(t, syncForm));

  function resetForm(day, startMin) {
    editing = null;
    form.reset();
    form.date.value = day || selected || keyOf(new Date());
    if (startMin != null) {
      form.start.value = `${pad(Math.floor(startMin / 60))}:${pad(startMin % 60)}`;
      const e = Math.min(startMin + 60, 23 * 60 + 55);
      form.end.value = `${pad(Math.floor(e / 60))}:${pad(e % 60)}`;
    }
    $('sp-form-title').textContent = 'Add to your schedule';
    $('sp-save').textContent = 'Add to schedule';
    $('sp-cancel').hidden = true; $('sp-del-wrap').hidden = true;
    syncForm();
  }
  function openForm(day, startMin) {
    resetForm(day, startMin);
    $('sp-form-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => form.title.focus({ preventScroll: true }), 350);
  }
  function editEvent(id, day) {
    const e = events.find((x) => x.id === id);
    if (!e) return;
    editing = { id, day };
    form.title.value = e.title; form.kind.value = kindOf(e); form.important.checked = !!e.important; form.date.value = e.date;
    form.start.value = e.start; form.end.value = e.end; form.allDay.checked = !!e.allDay;
    form.repeat.value = e.repeat || 'none'; form.until.value = e.until || '';
    form.location.value = e.location || ''; form.note.value = form.apptNote.value = e.note || '';
    form.deadline.value = e.deadline || ''; form.deadlineTime.value = e.deadlineTime || ''; form.desc.value = e.desc || '';
    $('sp-form-title').textContent = 'Edit';
    $('sp-save').textContent = 'Save changes';
    $('sp-cancel').hidden = false; $('sp-del-wrap').hidden = false;
    const repeats = e.repeat && e.repeat !== 'none';
    $('sp-del-one').hidden = !repeats;
    $('sp-del-all').textContent = repeats ? 'Delete all repeats' : 'Delete';
    $('sp-msg').textContent = repeats ? `Changes apply to every repeat. Starts ${fromKey(e.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` : '';
    syncForm();
    $('sp-form-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const msg = $('sp-msg');
    const d = {
      title: form.title.value.trim(), kind: form.kind.value || 'event', important: (form.kind.value || 'event') === 'event' && form.important.checked, date: form.date.value,
      start: form.start.value || '09:00', end: form.end.value || '10:00', allDay: form.allDay.checked,
      repeat: form.repeat.value, until: form.repeat.value === 'none' ? '' : form.until.value,
    };
    // keep only the details that belong to the chosen type
    const kind = d.kind;
    d.location = kind === 'event' ? form.location.value.trim() : '';
    d.note = kind === 'event' ? form.note.value.trim() : kind === 'appointment' ? form.apptNote.value.trim() : '';
    d.deadline = kind === 'task' ? form.deadline.value : '';
    d.deadlineTime = kind === 'task' && form.deadline.value ? form.deadlineTime.value : '';
    d.desc = kind === 'task' ? form.desc.value.trim() : '';
    if (!d.title || !d.date) { form.reportValidity(); return; }
    if (!d.allDay && toMin(d.end) <= toMin(d.start)) { msg.textContent = 'The end time needs to be after the start time.'; form.end.focus(); return; }
    if (d.until && d.until < d.date) { msg.textContent = 'The "Until" date needs to be after the start date.'; return; }
    if (editing) {
      const e = events.find((x) => x.id === editing.id);
      Object.assign(e, d);
      msg.textContent = 'Saved.';
    } else {
      events.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), skip: [], ...d });
      msg.textContent = `Added "${d.title}".`;
    }
    save();
    selected = d.date; cursor = fromKey(d.date);
    const keepMsg = msg.textContent;
    resetForm(d.date); msg.textContent = keepMsg;
    draw();
  });
  $('sp-cancel').addEventListener('click', () => { resetForm(); $('sp-msg').textContent = ''; });
  $('sp-del-one').addEventListener('click', () => {
    const e = events.find((x) => x.id === editing?.id);
    if (!e) return;
    const day = editing.day;
    e.skip = [...new Set([...(e.skip || []), day])];
    save(); resetForm(day); $('sp-msg').textContent = `Removed "${e.title}" on ${fromKey(day).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} only.`; draw();
  });
  $('sp-del-all').addEventListener('click', () => {
    const e = events.find((x) => x.id === editing?.id);
    if (!e || !confirm(`Delete "${e.title}"${e.repeat !== 'none' ? ' and all its repeats' : ''}?`)) return;
    events = events.filter((x) => x.id !== e.id);
    save(); resetForm(); $('sp-msg').textContent = `Deleted "${e.title}".`; draw();
  });

  // ---------- clicks ----------
  $('sp-view').addEventListener('click', (ev) => {
    const evBtn = ev.target.closest('[data-id]');
    if (evBtn) { editEvent(evBtn.dataset.id, evBtn.dataset.day); return; }
    const add = ev.target.closest('[data-add]');
    if (add) { openForm(add.dataset.add); return; }
    const sel = ev.target.closest('[data-sel]');
    if (sel) { selected = sel.dataset.sel; draw(); if (isMobile()) $('sp-day').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const col = ev.target.closest('[data-col]');
    if (col) { // click an empty time in the week grid
      const lo = +$('sp-view').dataset.lo || 6;
      const y = ev.clientY - col.getBoundingClientRect().top;
      const min = Math.max(0, Math.min(23 * 60, Math.floor((lo * 60 + (y / HOUR_PX) * 60) / 30) * 30));
      selected = col.dataset.col;
      openForm(col.dataset.col, min);
    }
  });
  ['sp-day', 'sp-upnext'].forEach((id) => $(id).addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-id]');
    if (b) { editEvent(b.dataset.id, b.dataset.day); return; }
    const add = ev.target.closest('[data-add]');
    if (add) openForm(add.dataset.add);
  }));
  $('sp-add').addEventListener('click', () => openForm(view === 'month' ? selected : keyOf(new Date()) >= keyOf(weekStartOf(cursor)) && keyOf(new Date()) <= keyOf(addDays(weekStartOf(cursor), 6)) ? keyOf(new Date()) : keyOf(weekStartOf(cursor))));
  const step = (n) => {
    cursor = view === 'week' ? addDays(cursor, 7 * n) : new Date(cursor.getFullYear(), cursor.getMonth() + n, 1);
    if (view === 'month') selected = keyOf(cursor.getMonth() === new Date().getMonth() && cursor.getFullYear() === new Date().getFullYear() ? new Date() : cursor);
    draw();
  };
  $('sp-prev').addEventListener('click', () => step(-1));
  $('sp-next').addEventListener('click', () => step(1));
  $('sp-go-today').addEventListener('click', () => { cursor = new Date(); cursor.setHours(0, 0, 0, 0); selected = keyOf(cursor); draw(); });
  document.querySelector('.sp-views').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-view]');
    if (!b) return;
    view = b.dataset.view;
    try { localStorage.setItem(KEY + '-view', view); } catch (e) {}
    if (view === 'month') cursor = fromKey(selected);
    draw();
  });
  let lastMobile = isMobile();
  window.addEventListener('resize', () => { if (isMobile() !== lastMobile) { lastMobile = isMobile(); draw(); } });
  setInterval(() => { if (view === 'week' && !isMobile()) drawSide(); }, 60000);

  $('sp-today').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  resetForm(keyOf(new Date()));
  draw();
})();
