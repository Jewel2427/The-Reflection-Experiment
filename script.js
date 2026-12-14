/* Hamburger menu: open/close, closes on link, outside click or Escape */
    (function () {
      var btn = document.querySelector('.menu-btn'), panel = document.getElementById('menu-panel');
      function setOpen(open) {
        btn.setAttribute('aria-expanded', open); panel.hidden = !open;
        btn.classList.toggle('is-open', open);
      }
      btn.addEventListener('click', function (e) { e.stopPropagation(); setOpen(panel.hidden); });
      panel.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
      document.addEventListener('click', function (e) { if (!panel.hidden && !e.target.closest('.menu')) setOpen(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { setOpen(false); btn.focus(); } });
    })();
