/* Philippine public holidays for the calendars (shown in red).
   Source: Nager.Date public holiday API (free, no key). Each year is remembered on this device for 30 days.
   If the service can't be reached, the fixed-date national holidays are used instead. */
(function () {
  'use strict';
  var COUNTRY = 'PH', KEEP_MS = 30 * 864e5;
  var API = 'https://date.nager.at/api/v3/PublicHolidays/';
  var FIXED = [
    ['01-01', "New Year's Day"], ['04-09', 'Day of Valor'], ['05-01', 'Labour Day'], ['06-12', 'Independence Day'],
    ['08-21', 'Ninoy Aquino Day'], ['11-01', "All Saints' Day"], ['11-30', 'Bonifacio Day'],
    ['12-08', 'Feast of the Immaculate Conception'], ['12-25', 'Christmas Day'], ['12-30', 'Rizal Day'], ['12-31', 'Last Day of the Year']
  ];
  var mem = {}, loading = {};
  var cacheKey = function (y) { return 'hol-' + COUNTRY + '-' + y; }; // not "tre-": device cache, not synced to the account

  function fallback(y) { var m = {}; FIXED.forEach(function (f) { m[y + '-' + f[0]] = f[1]; }); return m; }
  function fromCache(y) {
    try {
      var c = JSON.parse(localStorage.getItem(cacheKey(y)));
      if (c && c.days && Date.now() - c.t < KEEP_MS) return c.days;
    } catch (e) { /* ignore */ }
    return null;
  }
  function load(y) {
    y = String(y);
    if (mem[y]) return Promise.resolve(false);
    var cached = fromCache(y);
    if (cached) { mem[y] = cached; return Promise.resolve(true); }
    if (!loading[y]) {
      loading[y] = fetch(API + y + '/' + COUNTRY).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (list) {
        var m = {};
        list.forEach(function (h) { if (h && h.date) m[h.date] = m[h.date] ? m[h.date] + ' / ' + h.name : h.name; });
        try { localStorage.setItem(cacheKey(y), JSON.stringify({ t: Date.now(), days: m })); } catch (e) { /* full */ }
        return m;
      }).catch(function () { return fallback(y); }).then(function (m) { mem[y] = m; return true; });
    }
    return loading[y];
  }

  window.TREHolidays = {
    /* holiday name for a "YYYY-MM-DD" day, or '' (only years already loaded) */
    name: function (k) { var y = String(k).slice(0, 4); return (mem[y] && mem[y][k]) || ''; },
    /* make sure these years are loaded; calls done() once if anything new arrived (use it to redraw) */
    need: function (years, done) {
      Promise.all(years.map(load)).then(function (got) { if (got.some(Boolean) && done) done(); });
    }
  };
  // years already cached are ready before the first draw
  var now = new Date().getFullYear();
  [now - 1, now, now + 1].forEach(function (y) { var c = fromCache(String(y)); if (c) mem[String(y)] = c; });
})();
