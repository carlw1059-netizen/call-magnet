// Aurora (Carl, 21 Dec) = pack 18 Aurora Veil from docs/packs/18-aurora-veil.html, as its own screen (#pka).
// Only loaded once Aurora is picked from the hidden menu. Same frame as Miami (assets/js/pack-miami.js): the old dashboard keeps
// loading the data underneath; this screen copies its business name, tiles and renewal days. A tap taps the real tile at once,
// so the real slide-out opens. Nothing here reads or writes the database.
(function () {
  if (document.getElementById('pka')) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONTH = new Date().toLocaleString('en-AU', { month: 'long' });

  var w = document.createElement('div');
  w.id = 'pka'; w.hidden = true;
  w.innerHTML =
    '<div class="a-top"><div class="a-logo"><span>\u2605</span>CallMagnet</div><div class="a-right">' +
      '<button class="a-out" type="button">Sign out</button>' +
      '<div class="a-menu"><button class="a-hb" type="button" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>' +
      '<div class="a-list" role="menu"><button type="button" data-pack="classic">Classic (today\'s look)</button><button type="button" data-pack="winter">Winter</button><button type="button" data-pack="space">Space</button><button type="button" data-pack="nightsky">Night Sky</button><button type="button" data-pack="doodles">Doodles</button><button type="button" data-pack="miami">Miami</button><button type="button" data-pack="aurora">Aurora</button></div></div>' +
    '</div></div>' +
    '<div class="a-scr"><div class="a-main"><div class="a-name"></div><div class="a-sec">Customer requests</div><div class="a-grid"></div>' +
      '<div class="a-bottom" hidden><div class="a-renew"><div class="a-renew-l">Renewal in</div><div class="a-renew-v"></div></div></div></div>' +
      '<div class="a-foot"><a href="/legal.html" target="_blank">Terms of Service</a><span>\u00b7</span><a href="/legal.html#privacy" target="_blank">Privacy Policy</a><span>\u00b7</span><a class="mail" href="mailto:hello@callmagnet.com.au">hello@callmagnet.com.au</a></div></div>';
  document.body.appendChild(w);
  // iPhone Safari draws the slide-out under a theme screen while it sits inside the old dashboard (found on Winter, 20 Dec),
  // so it (and its dark backdrop) moves out beside the screen. dashboard.js finds them by id, so nothing else changes.
  ['mmPanelOverlay', 'mmPanel'].forEach(function (id) { var el = document.getElementById(id); if (el) document.body.appendChild(el); });

  var $ = function (s) { return w.querySelector(s); };
  var dash = document.getElementById('dash'), grid = $('.a-grid');

  // show Aurora only while Aurora is picked and someone is signed in (the old dashboard is showing)
  function show() { w.hidden = !(document.documentElement.classList.contains('pk-aurora') && dash && dash.style.display !== 'none'); fit(); ticks(); }
  function fit() { var t = $('.a-top'); w.style.setProperty('--tb', (t.offsetTop + t.offsetHeight) + 'px'); }
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (dash) new MutationObserver(show).observe(dash, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', fit);

  // sign out and the menu
  $('.a-out').onclick = function () { if (typeof handleLogout === 'function') handleLogout(); };
  var menu = $('.a-menu'), hb = $('.a-hb');
  hb.onclick = function (e) { e.stopPropagation(); hb.setAttribute('aria-expanded', menu.classList.toggle('open')); };
  document.addEventListener('click', function () { menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); });
  // the tick always follows the look on screen, whichever menu switched it (Carl, 20 Dec: the ticks went stale)
  function ticks() { w.querySelectorAll('[data-pack]').forEach(function (b) { b.classList.toggle('on', document.documentElement.classList.contains('pk-' + b.dataset.pack)); }); }
  w.querySelectorAll('[data-pack]').forEach(function (b) { b.onclick = function () { if (window.cmPack) window.cmPack(b.dataset.pack); }; });

  // business name and renewal (renewal only in the last 3 days, Carl 18 Dec)
  function copyText() {
    var n = document.getElementById('bizNameLarge'); $('.a-name').textContent = n ? n.textContent : '';
    var r = document.getElementById('renewalValue'), v = r ? r.textContent.trim() : '';
    var days = v === 'Today' ? 0 : v === 'Tomorrow' ? 1 : /^\d+ days$/.test(v) ? parseInt(v, 10) : Infinity;
    $('.a-bottom').hidden = !(days <= 3); $('.a-renew-v').textContent = v;
  }
  ['bizNameLarge', 'renewalValue'].forEach(function (id) { var el = document.getElementById(id); if (el) new MutationObserver(copyText).observe(el, { childList: true, characterData: true, subtree: true }); });

  // tiles: one Aurora tile per real tile, same words, number and colour; numbers count up the first time they arrive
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
        t = document.createElement('div'); t.className = 'a-tile' + (first && !still ? ' rise' : '');
        t.style.animationDelay = (i * 0.06) + 's';
        t.innerHTML = '<div class="a-tl"></div><div class="a-tc"></div><div class="a-ts"></div>';
        t.querySelector('.a-ts').textContent = MONTH;
        t.onclick = function () { var r = document.querySelectorAll('#mmGrid .mm-tile')[i]; if (r) r.click(); }; // opens at once (no wait in Aurora)
        glint(t); grid.appendChild(t);
      }
      t.style.setProperty('--n', rt.style.getPropertyValue('--mm-neon'));
      t.style.setProperty('--nr', rt.style.getPropertyValue('--mm-neon-rgb'));
      var l = rt.querySelector('.mm-tile-label'); t.querySelector('.a-tl').textContent = l ? l.textContent : '';
      var c = rt.querySelector('.mm-tile-count'), v = c ? c.textContent.trim() : '', tc = t.querySelector('.a-tc');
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

  // INVISIBLE PEN, from the mock-up: walks a triangle grid drawing one edge at a time (it likes to keep going straight), now and
  // then circles the point it is on; every line fades away after ~10s, so the pattern never finishes. It rests while its layer
  // can't be seen (another look picked, signed in so no sign-in screen, slide-out shut).
  var NS = 'http://www.w3.org/2000/svg';
  function pen(fx) {
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'pen'); fx.appendChild(svg);
    var S = 46, H = S * Math.sqrt(3) / 2, D = [[1, 0], [.5, 1], [-.5, 1], [-1, 0], [-.5, -1], [.5, -1]];
    var x = Math.round(Math.random() * 6) * S, y = Math.round(2 + Math.random() * 8) * H, last = -1;
    function line(d, len, ms) {
      var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.style.strokeDasharray = len; svg.appendChild(p);
      p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 2500, delay: 9500, fill: 'forwards' }).onfinish = function () { p.remove(); };
      return p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
    }
    (function step() {
      var W = fx.offsetWidth, Ht = fx.offsetHeight;
      if (document.hidden || !W || getComputedStyle(fx.parentNode).visibility === 'hidden') { setTimeout(step, 2000); return; }
      var k, nx, ny, n = 0;
      do { k = last >= 0 && Math.random() < .45 ? last : Math.floor(Math.random() * 6); nx = x + D[k][0] * S; ny = y + D[k][1] * H; n++; }
      while (n < 30 && ((last >= 0 && k === (last + 3) % 6) || nx < 0 || ny < 0 || nx > W || ny > Ht));
      if (Math.random() < .1) { var r = S * (Math.random() < .6 ? .5 : 1); line('M' + (x + r) + ' ' + y + 'A' + r + ' ' + r + ' 0 1 1 ' + (x - r) + ' ' + y + 'A' + r + ' ' + r + ' 0 1 1 ' + (x + r) + ' ' + y, 2 * Math.PI * r, 1100); }
      line('M' + x + ' ' + y + 'L' + nx + ' ' + ny, S, 480).onfinish = function () { x = nx; y = ny; last = k; step(); };
    })();
  }
  // the aurora (blue light from the look file) with two pens behind the screen, its menu, the slide-out and both sign-in screens
  [w, $('.a-list'), document.getElementById('mmPanel'), document.getElementById('loginScreen'), document.getElementById('forgotScreen')].forEach(function (el) {
    if (!el) return; var f = document.createElement('div'); f.className = 'a-sky'; el.insertBefore(f, el.firstChild);
    if (!still) { pen(f); pen(f); }
  });

  copyText(); copyTiles(); show();
})();
