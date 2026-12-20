// Miami (Carl, 20 Dec) = pack 15 Sunset Liquid Glass from docs/packs/15-sunset-liquid.html, as its own screen (#pkm).
// Only loaded once Miami is picked from the hidden menu. Same frame as Night Sky (assets/js/pack-nightsky.js): the old dashboard keeps
// loading the data underneath; this screen copies its business name, tiles and renewal days. A tap taps the real tile at once,
// so the real slide-out opens (and falls in like a page). Nothing here reads or writes the database.
(function () {
  if (document.getElementById('pkm')) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONTH = new Date().toLocaleString('en-AU', { month: 'long' });

  var w = document.createElement('div');
  w.id = 'pkm'; w.hidden = true;
  w.innerHTML =
    '<div class="m-top"><div class="m-logo"><span>\u2605</span>CallMagnet</div><div class="m-right">' +
      '<button class="m-out" type="button">Sign out</button>' +
      '<div class="m-menu"><button class="m-hb" type="button" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>' +
      '<div class="m-list" role="menu"><button type="button" data-pack="classic">Classic (today\'s look)</button><button type="button" data-pack="winter">Winter</button><button type="button" data-pack="space">Space</button><button type="button" data-pack="nightsky">Night Sky</button><button type="button" data-pack="doodles">Doodles</button><button type="button" data-pack="miami">Miami</button><button type="button" data-pack="aurora">Aurora</button></div></div>' +
    '</div></div>' +
    '<div class="m-scr"><div class="m-main"><div class="m-name"></div><div class="m-sec">Customer requests</div><div class="m-grid"></div>' +
      '<div class="m-bottom" hidden><div class="m-renew"><div class="m-renew-l">Renewal in</div><div class="m-renew-v"></div></div></div></div>' +
      '<div class="m-foot"><a href="/legal.html" target="_blank">Terms of Service</a><span>\u00b7</span><a href="/legal.html#privacy" target="_blank">Privacy Policy</a><span>\u00b7</span><a class="mail" href="mailto:hello@callmagnet.com.au">hello@callmagnet.com.au</a></div></div>';
  document.body.appendChild(w);
  // iPhone Safari draws the slide-out under a theme screen while it sits inside the old dashboard (found on Winter, 20 Dec),
  // so it (and its dark backdrop) moves out beside the screen. dashboard.js finds them by id, so nothing else changes.
  ['mmPanelOverlay', 'mmPanel'].forEach(function (id) { var el = document.getElementById(id); if (el) document.body.appendChild(el); });

  var $ = function (s) { return w.querySelector(s); };
  var dash = document.getElementById('dash'), grid = $('.m-grid');

  // show Miami only while Miami is picked and someone is signed in (the old dashboard is showing)
  function show() { w.hidden = !(document.documentElement.classList.contains('pk-miami') && dash && dash.style.display !== 'none'); fit(); ticks(); }
  function fit() { var t = $('.m-top'); w.style.setProperty('--tb', (t.offsetTop + t.offsetHeight) + 'px'); }
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (dash) new MutationObserver(show).observe(dash, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', fit);

  // sign out and the menu
  $('.m-out').onclick = function () { if (typeof handleLogout === 'function') handleLogout(); };
  var menu = $('.m-menu'), hb = $('.m-hb');
  hb.onclick = function (e) { e.stopPropagation(); hb.setAttribute('aria-expanded', menu.classList.toggle('open')); };
  document.addEventListener('click', function () { menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); });
  // the tick always follows the look on screen, whichever menu switched it (Carl, 20 Dec: the ticks went stale)
  function ticks() { w.querySelectorAll('[data-pack]').forEach(function (b) { b.classList.toggle('on', document.documentElement.classList.contains('pk-' + b.dataset.pack)); }); }
  w.querySelectorAll('[data-pack]').forEach(function (b) { b.onclick = function () { if (window.cmPack) window.cmPack(b.dataset.pack); }; });

  // business name and renewal (renewal only in the last 3 days, Carl 18 Dec)
  function copyText() {
    var n = document.getElementById('bizNameLarge'); $('.m-name').textContent = n ? n.textContent : '';
    var r = document.getElementById('renewalValue'), v = r ? r.textContent.trim() : '';
    var days = v === 'Today' ? 0 : v === 'Tomorrow' ? 1 : /^\d+ days$/.test(v) ? parseInt(v, 10) : Infinity;
    $('.m-bottom').hidden = !(days <= 3); $('.m-renew-v').textContent = v;
  }
  ['bizNameLarge', 'renewalValue'].forEach(function (id) { var el = document.getElementById(id); if (el) new MutationObserver(copyText).observe(el, { childList: true, characterData: true, subtree: true }); });

  // tiles: one Miami tile per real tile, same words, number and colour; numbers count up the first time they arrive
  var shown = {}, first = true;
  function countUp(el, end, k) {
    if (still) { el.textContent = end; return; }
    var t0 = performance.now() + k * 60;
    (function step(t) { var p = Math.min(1, Math.max(0, (t - t0) / 900)); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); })(t0);
  }
  function copyTiles() {
    var real = document.querySelectorAll('#mmGrid .mm-tile');
    while (grid.children.length > real.length) grid.lastChild.remove();
    real.forEach(function (rt, i) {
      var t = grid.children[i];
      if (!t) {
        t = document.createElement('div'); t.className = 'm-tile' + (first && !still ? ' rise' : '');
        t.style.animationDelay = (i * 0.06) + 's';
        t.innerHTML = '<div class="m-tl"></div><div class="m-tc"></div><div class="m-ts"></div>';
        t.querySelector('.m-ts').textContent = MONTH;
        t.onclick = function () { var r = document.querySelectorAll('#mmGrid .mm-tile')[i]; if (r) r.click(); }; // opens at once (no wait in Miami)
        glint(t); grid.appendChild(t);
      }
      t.style.setProperty('--n', rt.style.getPropertyValue('--mm-neon'));
      t.style.setProperty('--nr', rt.style.getPropertyValue('--mm-neon-rgb'));
      var l = rt.querySelector('.mm-tile-label'); t.querySelector('.m-tl').textContent = l ? l.textContent : '';
      var c = rt.querySelector('.mm-tile-count'), v = c ? c.textContent.trim() : '', tc = t.querySelector('.m-tc');
      if (!/^\d+$/.test(v)) { tc.textContent = '\u2014'; return; }
      var key = (l ? l.textContent : '') + '|' + i;
      if (shown[key] === undefined) countUp(tc, +v, i); else if (shown[key] !== v) tc.textContent = v;
      shown[key] = v;
    });
    if (real.length) first = false;
  }
  var mg = document.getElementById('mmGrid');
  if (mg) new MutationObserver(copyTiles).observe(mg, { childList: true, characterData: true, subtree: true });

  // light in the tile's colour follows the finger; tiles tilt toward it (from the mock-up)
  function glint(el) {
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
      if (!still) { el.style.setProperty('--rx', (0.5 - y) * 14 + 'deg'); el.style.setProperty('--ry', (x - 0.5) * 14 + 'deg'); } });
    el.addEventListener('pointerleave', function () { ['--mx', '--my', '--rx', '--ry'].forEach(function (p) { el.style.removeProperty(p); }); });
  }

  // the Miami picture (with its birds, all drawn by the look file) behind the screen, its menu, the slide-out and both sign-in screens
  [w, $('.m-list'), document.getElementById('mmPanel'), document.getElementById('loginScreen'), document.getElementById('forgotScreen')].forEach(function (el) {
    if (!el) return; var f = document.createElement('div'); f.className = 'm-sky'; el.insertBefore(f, el.firstChild);
  });

  copyText(); copyTiles(); show();
})();
