/* My Profile: photo, name, "I am a", about me, stats from saved data, and account settings.
   Profile details live in the Supabase user's metadata; the photo in the "avatars" storage bucket. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function load(k, f) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? f : v; } catch (e) { return f; } }
  function say(el, text, kind) { el.textContent = text; el.className = 'auth-msg' + (kind ? ' is-' + kind : ''); el.hidden = !text; }
  function initials(name) { return (name || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).slice(0, 2).join('').toUpperCase(); }

  function stats() {
    var Y = new Date().getFullYear();
    var yg = load('tre-year-goals-' + Y, []); if (!Array.isArray(yg)) yg = [];
    var daily = 0;
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (/^tre-goals-\d{4}-\d{2}-\d{2}$/.test(k)) { var g = load(k, []); if (Array.isArray(g)) daily += g.filter(function (x) { return x && x.done; }).length; }
    }
    var entries = load('tre-budget-entries', []); if (!Array.isArray(entries)) entries = [];
    var saved = entries.reduce(function (s, e) { return e && e.type === 'saving' ? s + (+e.amount || 0) : s; }, 0);
    var sched = load('tre-schedule', []); if (!Array.isArray(sched)) sched = [];
    var fmt; try { fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency: load('tre-currency', 'PHP'), maximumFractionDigits: 0 }); } catch (e) { fmt = new Intl.NumberFormat(); }
    var tiles = [
      ['Goals for ' + Y, yg.filter(function (g) { return g.done; }).length + ' of ' + yg.length, yg.length ? 'completed' : 'add some on the home page', '#2E6B2C'],
      ['Daily goals done', String(daily), 'checked off so far', '#9BCB2E'],
      ['Total saved', fmt.format(saved), entries.length + (entries.length === 1 ? ' budget entry' : ' budget entries'), '#3A92B8'],
      ['On your schedule', String(sched.length), sched.length === 1 ? 'plan' : 'plans', '#D9773F']
    ];
    $('prof-stats').innerHTML = tiles.map(function (t) {
      return '<div class="dm-note" style="--c:' + t[3] + '"><span>' + t[0] + '</span><strong>' + t[1] + '</strong><small>' + t[2] + '</small></div>';
    }).join('');
  }

  function paint(u) {
    var md = u.user_metadata || {}, name = md.full_name || u.email.split('@')[0];
    $('prof-name').textContent = name;
    $('prof-role').textContent = md.role || ''; $('prof-role').hidden = !md.role;
    $('prof-bio').textContent = md.bio || 'Add a line about yourself below.';
    $('prof-bio').classList.toggle('is-empty', !md.bio);
    $('prof-email').textContent = u.email;
    $('prof-since').textContent = 'Member since ' + new Date(u.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    var av = $('prof-av');
    av.innerHTML = md.avatar_url ? '<img src="' + md.avatar_url + '" alt="">' : '<span>' + initials(name) + '</span>';
    $('prof-photo-remove').hidden = !md.avatar_url;
    if (document.activeElement !== $('p-name')) $('p-name').value = md.full_name || '';
    $('p-role').value = md.role || '';
    if (document.activeElement !== $('p-bio')) $('p-bio').value = md.bio || '';
    $('p-bio-count').textContent = $('p-bio').value.length + '/160';
    if (document.activeElement !== $('p-email')) $('p-email').value = u.email;
  }

  /* square-crop and shrink a photo to 320px JPEG before upload */
  function shrink(file) {
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 320;
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 320, 320);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : fail(new Error('Could not read that image.')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('That file is not an image we can use.')); };
      img.src = url;
    });
  }

  TREAuth.onReady(function (auth) {
    if (!auth.configured || !auth.user) {
      $('prof-out').hidden = false;
      if (!auth.configured) { $('prof-out-text').textContent = "Accounts aren't switched on yet."; $('prof-out').querySelector('a').hidden = true; }
      return;
    }
    var sb = auth.client, user = auth.user;
    $('prof-in').hidden = false;
    paint(user); stats();
    function update(data, el, okText) {
      return sb.auth.updateUser({ data: data }).then(function (r) {
        if (r.error) throw r.error;
        user = r.data.user; paint(user); if (el) say(el, okText, 'ok');
      });
    }

    $('p-bio').addEventListener('input', function () { $('p-bio-count').textContent = this.value.length + '/160'; });
    $('prof-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = $('p-name').value.trim();
      if (!name) { say($('prof-msg'), 'Please enter your name.', 'err'); $('p-name').focus(); return; }
      update({ full_name: name, role: $('p-role').value, bio: $('p-bio').value.trim() }, $('prof-msg'), 'Profile saved.')
        .catch(function (e) { say($('prof-msg'), e.message, 'err'); });
    });

    $('prof-file').addEventListener('change', function () {
      var f = this.files && this.files[0]; this.value = '';
      if (!f) return;
      var av = $('prof-av'); av.classList.add('is-busy');
      shrink(f).then(function (blob) {
        var path = user.id + '/avatar.jpg';
        return sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' }).then(function (r) {
          if (r.error) throw r.error;
          var url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now();
          return update({ avatar_url: url }, $('prof-msg'), 'Photo updated.');
        });
      }).catch(function (e) { say($('prof-msg'), 'Photo not saved: ' + e.message, 'err'); })
        .then(function () { av.classList.remove('is-busy'); });
    });
    $('prof-photo-remove').addEventListener('click', function () {
      sb.storage.from('avatars').remove([user.id + '/avatar.jpg']).then(function () { return update({ avatar_url: null }, $('prof-msg'), 'Photo removed.'); })
        .catch(function (e) { say($('prof-msg'), e.message, 'err'); });
    });

    $('email-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = $('p-email').value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { say($('acct-msg'), 'Please enter a valid email.', 'err'); return; }
      if (email === user.email) { say($('acct-msg'), 'That is already your email.', 'err'); return; }
      sb.auth.updateUser({ email: email }, { emailRedirectTo: location.origin + '/profile.html' }).then(function (r) {
        if (r.error) throw r.error;
        say($('acct-msg'), 'Check ' + email + ' (and your current inbox) for a link to confirm the change.', 'ok');
      }).catch(function (e) { say($('acct-msg'), e.message, 'err'); });
    });
    $('pass-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var p = $('p-pass').value;
      if (p.length < 8) { say($('acct-msg'), 'Your new password needs at least 8 characters.', 'err'); return; }
      sb.auth.updateUser({ password: p }).then(function (r) {
        if (r.error) throw r.error;
        $('p-pass').value = ''; say($('acct-msg'), 'Password changed.', 'ok');
      }).catch(function (e) { say($('acct-msg'), e.message, 'err'); });
    });

    $('prof-signout').addEventListener('click', function () { auth.signOut(); });
    $('prof-wipe').addEventListener('click', function () { $('prof-confirm').hidden = false; $('prof-wipe-yes').focus(); });
    $('prof-wipe-no').addEventListener('click', function () { $('prof-confirm').hidden = true; });
    $('prof-wipe-yes').addEventListener('click', function () {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('tre-') === 0) keys.push(k); }
      keys.forEach(function (k) { localStorage.removeItem(k); });
      auth.push().then(function () { location.reload(); });
    });
  });
})();
