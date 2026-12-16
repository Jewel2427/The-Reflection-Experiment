// Schedule: visitors pick a date and a time, add their details, and send a booking.
// Bookings are sent with Netlify Forms (form name "schedule"), so they show up in
// Netlify > Forms and can be emailed to you. Times are in Philippine time (UTC+8).
(function () {
  // ---- Settings: change these to match when you are free ----
  const HOURS = { start: 9, end: 17 };   // first slot 9:00 AM, last slot starts 4:00 PM
  const SLOT_MIN = 60;                    // length of each meeting, in minutes
  const OPEN_DAYS = [1, 2, 3, 4, 5, 6];   // 0 Sun, 1 Mon ... 6 Sat
  const DAYS_AHEAD = 60;                  // how far ahead people can book
  const MIN_NOTICE_HRS = 2;               // no bookings less than 2 hours away
  const TZ = 'Asia/Manila', TZ_OFFSET = 8, TZ_NAME = 'Philippine time';
  // -----------------------------------------------------------

  const $ = (id) => document.getElementById(id);
  const daysEl = $('cal-days'), slotsEl = $('slots'), form = $('sched-form');
  const MINE = 'tre-bookings';
  const localHost = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  // "Today" in the Philippines, as y/m/d numbers
  const phParts = (date) => {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    const g = (t) => +p.find((x) => x.type === t).value;
    return { y: g('year'), m: g('month') - 1, d: g('day') };
  };
  const today = phParts(new Date());
  const dayKey = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const slotTime = (y, m, d, mins) => new Date(Date.UTC(y, m, d, 0, mins) - TZ_OFFSET * 3600e3);
  const lastDay = new Date(Date.UTC(today.y, today.m, today.d + DAYS_AHEAD));

  let view = { y: today.y, m: today.m };
  let pick = { day: null, mins: null };

  const mine = () => { try { return JSON.parse(localStorage.getItem(MINE)) || []; } catch (e) { return []; } };
  const fmtTime = (mins) => {
    const h = Math.floor(mins / 60), mm = mins % 60;
    return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };
  const fmtDay = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  };
  const sameClock = new Date().getTimezoneOffset() === -TZ_OFFSET * 60;
  const localNote = (date) => {
    if (sameClock) return '';
    return date.toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) + ' your time';
  };

  const slotsFor = (y, m, d) => {
    const out = [], soon = Date.now() + MIN_NOTICE_HRS * 3600e3, taken = mine();
    for (let t = HOURS.start * 60; t + SLOT_MIN <= HOURS.end * 60; t += SLOT_MIN) {
      const at = slotTime(y, m, d, t);
      out.push({ mins: t, at, past: at.getTime() < soon, mine: taken.some((b) => b.day === dayKey(y, m, d) && b.mins === t) });
    }
    return out;
  };
  const dayOpen = (y, m, d) => {
    const dt = new Date(Date.UTC(y, m, d));
    if (!OPEN_DAYS.includes(dt.getUTCDay())) return false;
    if (dt < new Date(Date.UTC(today.y, today.m, today.d)) || dt > lastDay) return false;
    return slotsFor(y, m, d).some((s) => !s.past && !s.mine);
  };

  function drawCalendar() {
    const { y, m } = view;
    $('cal-label').textContent = new Date(Date.UTC(y, m, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
    $('cal-prev').disabled = y === today.y && m === today.m;
    $('cal-next').disabled = new Date(Date.UTC(y, m + 1, 1)) > lastDay;
    const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let html = '';
    for (let i = 0; i < first; i++) html += '<span class="sched-day is-blank" aria-hidden="true"></span>';
    for (let d = 1; d <= count; d++) {
      const key = dayKey(y, m, d), open = dayOpen(y, m, d);
      const cls = ['sched-day'];
      if (key === dayKey(today.y, today.m, today.d)) cls.push('is-today');
      if (key === pick.day) cls.push('is-picked');
      html += `<button type="button" class="${cls.join(' ')}" data-day="${key}" ${open ? '' : 'disabled'} aria-pressed="${key === pick.day}" aria-label="${fmtDay(key)}${open ? '' : ', not available'}">${d}</button>`;
    }
    daysEl.innerHTML = html;
  }

  function drawSlots() {
    if (!pick.day) {
      $('slot-title').textContent = 'Pick a date';
      $('slot-hint').hidden = false;
      slotsEl.innerHTML = '';
      form.hidden = true;
      return;
    }
    const [y, m, d] = pick.day.split('-').map(Number);
    $('slot-title').textContent = fmtDay(pick.day);
    $('slot-hint').hidden = true;
    slotsEl.innerHTML = slotsFor(y, m - 1, d).map((s) => {
      const off = s.past || s.mine;
      const tip = localNote(s.at);
      return `<button type="button" role="radio" class="sched-slot${s.mins === pick.mins ? ' is-picked' : ''}" data-mins="${s.mins}" aria-checked="${s.mins === pick.mins}" ${off ? 'disabled' : ''}${tip ? ` title="${tip}"` : ''}>${fmtTime(s.mins)}${s.mine ? '<small>Booked</small>' : ''}</button>`;
    }).join('');
    form.hidden = pick.mins === null;
    if (pick.mins !== null) {
      const at = slotTime(y, m - 1, d, pick.mins), note = localNote(at);
      $('picked').innerHTML = `<strong>${fmtDay(pick.day)}, ${fmtTime(pick.mins)}</strong> ${TZ_NAME}${note ? ` <span>(${note})</span>` : ''}`;
      $('f-date').value = pick.day;
      $('f-time').value = `${fmtTime(pick.mins)} ${TZ_NAME} (${SLOT_MIN} min)`;
    }
  }

  daysEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-day]');
    if (!b || b.disabled) return;
    pick = { day: b.dataset.day, mins: null };
    drawCalendar(); drawSlots();
    if (window.matchMedia('(max-width: 760px)').matches) $('slot-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  slotsEl.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mins]');
    if (!b || b.disabled) return;
    pick.mins = +b.dataset.mins;
    drawSlots();
    form.querySelector('input[name="first_name"]').focus({ preventScroll: true });
  });
  $('cal-prev').addEventListener('click', () => { view = view.m === 0 ? { y: view.y - 1, m: 11 } : { y: view.y, m: view.m - 1 }; drawCalendar(); });
  $('cal-next').addEventListener('click', () => { view = view.m === 11 ? { y: view.y + 1, m: 0 } : { y: view.y, m: view.m + 1 }; drawCalendar(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('sched-msg'), btn = $('sched-submit');
    if (!form.reportValidity() || pick.mins === null) return;
    btn.disabled = true; msg.textContent = 'Sending...';
    const body = new URLSearchParams(new FormData(form)).toString();
    let ok = false;
    try {
      const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      ok = r.ok;
    } catch (err) { ok = false; }
    if (!ok && localHost) ok = true; // local preview has no Netlify: pretend it worked so the flow can be tested
    btn.disabled = false;
    if (!ok) { msg.textContent = 'Sorry, that did not go through. Please try again in a moment.'; return; }

    const list = mine(); list.push({ day: pick.day, mins: pick.mins });
    try { localStorage.setItem(MINE, JSON.stringify(list.slice(-50))); } catch (err) {}
    const first = form.first_name.value.trim();
    $('done-text').innerHTML = `Thank you${first ? ', ' + first.replace(/[<>&"]/g, '') : ''}! Your booking for <strong>${fmtDay(pick.day)} at ${fmtTime(pick.mins)}</strong> ${TZ_NAME} was sent. We'll confirm it by email.${localHost ? ' <em>(Test mode on this computer: nothing was actually sent.)</em>' : ''}`;
    form.reset(); msg.textContent = '';
    document.querySelector('.sched-grid').hidden = true;
    $('sched-done').hidden = false;
    $('sched-done').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('book-again').addEventListener('click', () => {
    pick = { day: null, mins: null };
    $('sched-done').hidden = true;
    document.querySelector('.sched-grid').hidden = false;
    drawCalendar(); drawSlots();
  });

  $('sched-tz').textContent = `Times are in ${TZ_NAME}.` + (sameClock ? '' : ' Point at a time to see it in your own time zone.');
  // jump to the first month that still has an open day
  for (let i = 0; i < 3; i++) {
    const count = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
    let any = false;
    for (let d = 1; d <= count && !any; d++) any = dayOpen(view.y, view.m, d);
    if (any) break;
    view = view.m === 11 ? { y: view.y + 1, m: 0 } : { y: view.y, m: view.m + 1 };
  }
  drawCalendar(); drawSlots();
})();
