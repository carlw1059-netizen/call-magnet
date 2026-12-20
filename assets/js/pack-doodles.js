// Doodles (Carl, 20 Dec) = pack 14 Spotlight Grid from docs/packs/14-spotlight-grid.html, as its own screen (#pkd).
// Only loaded once Doodles is picked from the hidden menu. Same frame as Space and Night Sky: the old dashboard keeps
// loading the data underneath; this screen copies its business name, tiles and renewal days. A tap spins the tile, then
// (0.7s later, so the spin is seen) taps the real tile, so the real slide-out opens. Nothing here reads or writes the database.
(function () {
  if (document.getElementById('pkd')) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONTH = new Date().toLocaleString('en-AU', { month: 'long' });

  var w = document.createElement('div');
  w.id = 'pkd'; w.hidden = true;
  w.innerHTML =
    '<div class="d-top"><div class="d-logo"><span>\u2605</span>CallMagnet</div><div class="d-right">' +
      '<button class="d-out" type="button">Sign out</button>' +
      '<div class="d-menu"><button class="d-hb" type="button" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>' +
      '<div class="d-list" role="menu"><button type="button" data-pack="classic">Classic (today\'s look)</button><button type="button" data-pack="winter">Winter</button><button type="button" data-pack="space">Space</button><button type="button" data-pack="nightsky">Night Sky</button><button type="button" data-pack="doodles">Doodles</button><button type="button" data-pack="miami">Miami</button><button type="button" data-pack="aurora">Aurora</button></div></div>' +
    '</div></div>' +
    '<div class="d-scr"><div class="d-main"><div class="d-name"></div><div class="d-sec">Customer requests</div><div class="d-grid"></div>' +
      '<div class="d-bottom" hidden><div class="d-renew"><div class="d-renew-l">Renewal in</div><div class="d-renew-v"></div></div></div></div>' +
      '<div class="d-foot"><a href="/legal.html" target="_blank">Terms of Service</a><span>\u00b7</span><a href="/legal.html#privacy" target="_blank">Privacy Policy</a><span>\u00b7</span><a class="mail" href="mailto:hello@callmagnet.com.au">hello@callmagnet.com.au</a></div></div>';
  document.body.appendChild(w);
  // iPhone Safari draws the slide-out under a theme screen while it sits inside the old dashboard (found on Winter, 20 Dec),
  // so it (and its dark backdrop) moves out beside the screen. dashboard.js finds them by id, so nothing else changes.
  ['mmPanelOverlay', 'mmPanel'].forEach(function (id) { var el = document.getElementById(id); if (el) document.body.appendChild(el); });

  var $ = function (s) { return w.querySelector(s); };
  var dash = document.getElementById('dash'), grid = $('.d-grid');

  // show Doodles only while Doodles is picked and someone is signed in (the old dashboard is showing)
  function show() { w.hidden = !(document.documentElement.classList.contains('pk-doodles') && dash && dash.style.display !== 'none'); fit(); ticks(); }
  function fit() { var t = $('.d-top'); w.style.setProperty('--tb', (t.offsetTop + t.offsetHeight) + 'px'); }
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (dash) new MutationObserver(show).observe(dash, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', fit);

  // sign out and the menu
  $('.d-out').onclick = function () { if (typeof handleLogout === 'function') handleLogout(); };
  var menu = $('.d-menu'), hb = $('.d-hb');
  hb.onclick = function (e) { e.stopPropagation(); hb.setAttribute('aria-expanded', menu.classList.toggle('open')); };
  document.addEventListener('click', function () { menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); });
  // the tick always follows the look on screen, whichever menu switched it (Carl, 20 Dec: the ticks went stale)
  function ticks() { w.querySelectorAll('[data-pack]').forEach(function (b) { b.classList.toggle('on', document.documentElement.classList.contains('pk-' + b.dataset.pack)); }); }
  w.querySelectorAll('[data-pack]').forEach(function (b) { b.onclick = function () { if (window.cmPack) window.cmPack(b.dataset.pack); }; });

  // business name and renewal (renewal only in the last 3 days, Carl 18 Dec)
  function copyText() {
    var n = document.getElementById('bizNameLarge'); $('.d-name').textContent = n ? n.textContent : '';
    var r = document.getElementById('renewalValue'), v = r ? r.textContent.trim() : '';
    var days = v === 'Today' ? 0 : v === 'Tomorrow' ? 1 : /^\d+ days$/.test(v) ? parseInt(v, 10) : Infinity;
    $('.d-bottom').hidden = !(days <= 3); $('.d-renew-v').textContent = v;
  }
  ['bizNameLarge', 'renewalValue'].forEach(function (id) { var el = document.getElementById(id); if (el) new MutationObserver(copyText).observe(el, { childList: true, characterData: true, subtree: true }); });

  // tiles: one Doodles tile per real tile, same words, number and colour; numbers count up the first time they arrive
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
        t = document.createElement('div'); t.className = 'd-tile' + (first && !still ? ' rise' : '');
        t.style.animationDelay = (i * 0.06) + 's';
        t.innerHTML = '<div class="d-tl"></div><div class="d-tc"></div><div class="d-ts"></div>';
        t.querySelector('.d-ts').textContent = MONTH;
        t.onclick = function () { tap(t, i); };
        glint(t); grid.appendChild(t);
      }
      t.style.setProperty('--n', rt.style.getPropertyValue('--mm-neon'));
      t.style.setProperty('--nr', rt.style.getPropertyValue('--mm-neon-rgb'));
      var l = rt.querySelector('.mm-tile-label'); t.querySelector('.d-tl').textContent = l ? l.textContent : '';
      var c = rt.querySelector('.mm-tile-count'), v = c ? c.textContent.trim() : '', tc = t.querySelector('.d-tc');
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

  // DOODLES, from the mock-up: every 0.7-1.7s a white biro tug boat, 1950s car, old biplane (each about 27% of the time), rocket or T-rex
  // (about 10% each) sets off along a random grid line (never one used in the last few goes), bobbing like an old cartoon.
  // A layer that can't be seen (another look picked, signed in so no sign-in screen, slide-out shut) starts none.
  var DOODLES=[['tug',`<svg viewBox="0 0 30 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15 H28 L25 20 H6 Z"/><rect x="8" y="9" width="10" height="6" rx="1"/><rect x="10" y="10.5" width="3" height="2.5"/><path d="M20 15 V7.5 H23.5 V15 M20 9.5 H23.5"/><circle cx="4.5" cy="17.2" r="1.2"/><path d="M1 21.3 q2 -1.4 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 t4 0" stroke-width="1"/><circle class="puff" cx="22" cy="4.5" r="1.7"/><circle class="puff p2" cx="25" cy="2" r="1.1"/></svg>`,30,22,'hv',.267,38],['car',`<svg viewBox="0 0 30 18" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12.5 Q2 9 6 9 H9 Q11 5 15 5 H19 Q22 5 23.5 9 L27 9.3 L28.5 7 Q29.3 10 29.2 12.5 Z"/><path d="M11.5 9 Q12.5 6.6 15 6.6 H16 V9 Z M17.5 6.6 H19 Q21 6.6 21.8 9 H17.5 Z"/><path d="M4 11 H27" stroke-width=".9"/><circle cx="8" cy="13.5" r="2.4"/><circle cx="23" cy="13.5" r="2.4"/><circle cx="8" cy="13.5" r=".5"/><circle cx="23" cy="13.5" r=".5"/><circle class="puff" cx="-1" cy="12" r="1.3"/></svg>`,30,18,'hv',.267,60],['plane',`<svg viewBox="0 0 30 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12 Q8 9 22 10 Q26 10.5 26 12 Q26 13.5 22 14 Q8 15 3 12 Z"/><path d="M3.5 12 L1.5 7 L6 10.3"/><path d="M9 6.5 H21 M12 6.5 V10 M18 6.5 V10 M9 15 H21"/><circle cx="15" cy="8.6" r="1.4"/><path d="M15 14.5 V17.3"/><circle cx="15" cy="18.6" r="1.3"/><path class="prop" d="M27.5 7 V17"/></svg>`,30,22,'hv',.266,75],
  ['rocket',`<svg viewBox="0 0 30 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11 Q11 5 20 7 Q26 8 28.5 11 Q26 14 20 15 Q11 17 5 11 Z"/><circle cx="18" cy="11" r="2.2"/><path d="M9 8.2 L5 3 L12.5 7.2 M9 13.8 L5 19 L12.5 14.8 M14 11 H11"/><path class="flame" d="M4.5 9.3 L-2.5 11 L4.5 12.7 M4.5 10.3 L0 11 L4.5 11.7" stroke-width="1.1"/></svg>`,30,22,'hv',.1,110],['rex',`<svg viewBox="0 0 30 24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 10 Q5 13.5 9.5 12.3 Q12.5 8.3 16.5 8.2 L18 4.2 Q19 2 22 2 L27 2.5 Q29.2 3 29 5.2 L28.8 7 L24.6 7.4 L23.8 8.6 L21.2 8.6 Q20.4 12.5 18.2 14.4 L18.3 17.5 L20.4 21.8 H17.2 L15.2 17.3 H12.4 L12.6 21.8 H9.4 L10.1 16.4 Q6.5 16.8 4 15.6 Q2 14 1.5 10 Z"/><circle cx="24" cy="4.4" r=".5" fill="#fff"/><path d="M20 10.3 L22.2 12 L23.3 11.4 M25 7.4 l.5 1 l.5 -1 l.5 1" stroke-width="1"/></svg>`,30,24,'h',.1,32]];
  var G = 33;
  function doodles(fx) {
    var recent = [];
    var pick = function () { var r = Math.random(); for (var j = 0; j < DOODLES.length; j++) { r -= DOODLES[j][5]; if (r <= 0) return DOODLES[j]; } return DOODLES[0]; };
    (function go() {
      setTimeout(go, 700 + Math.random() * 1000);
      if (document.hidden || !fx.offsetWidth || getComputedStyle(fx.parentNode).visibility === 'hidden') return;
      var d = pick(), kind = d[0], svg = d[1], w0 = d[2], h0 = d[3], ways = d[4], speed = d[6];
      var W = fx.offsetWidth, H = fx.offsetHeight, k = (G - 3) / w0, w = w0 * k, h = h0 * k;
      var vert = ways !== 'h' && Math.random() < .5, back = Math.random() < .5, lines = Math.max(1, Math.floor((vert ? W : H) / G) - 2);
      var n, tries = 0; do n = 1 + Math.floor(Math.random() * lines); while (recent.indexOf((vert ? 'v' : 'h') + n) >= 0 && tries++ < 10);
      recent.push((vert ? 'v' : 'h') + n); if (recent.length > 4) recent.shift();
      var el = document.createElement('div'); el.className = 'doodle ' + kind; el.innerHTML = '<span class="bob">' + svg + '</span>';
      el.style.width = w + 'px'; el.style.height = h + 'px'; fx.appendChild(el);
      var a, b, turn;
      if (!vert) { var y = G * (n + 1) - h; a = [back ? W + w : -w, y]; b = [back ? -w * 2 : W + w, y]; turn = back ? 'scaleX(-1)' : ''; }
      else { var x = G * n - w / 2; a = [x, back ? H + w : -w]; b = [x, back ? -w * 2 : H + w]; turn = back ? 'rotate(-90deg)' : 'rotate(90deg)'; }
      var dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
      el.animate([{ transform: 'translate(' + a[0] + 'px,' + a[1] + 'px) ' + turn }, { transform: 'translate(' + b[0] + 'px,' + b[1] + 'px) ' + turn }], { duration: dist / speed * 1000, easing: 'linear' }).onfinish = function () { el.remove(); };
    })();
  }
  // a doodle layer behind the screen, its menu, the slide-out and both sign-in screens
  [w, $('.d-list'), document.getElementById('mmPanel'), document.getElementById('loginScreen'), document.getElementById('forgotScreen')].forEach(function (el) {
    if (!el) return; var f = document.createElement('div'); f.className = 'd-fx'; el.insertBefore(f, el.firstChild); if (!still) doodles(f);
  });
  // sign-in: a soft green light follows the finger
  document.querySelectorAll('.login-box').forEach(function (b) {
    b.addEventListener('pointermove', function (e) { var r = b.getBoundingClientRect(); b.style.setProperty('--mx', (e.clientX - r.left) + 'px'); b.style.setProperty('--my', (e.clientY - r.top) + 'px'); });
  });

  // tap: the tile spins a full turn in a random direction (never the same twice running), then the real tile 0.7s later (Carl, 18 Dec)
  var AXES = ['0,1,0', '0,-1,0', '1,0,0', '-1,0,0', '1,1,0', '-1,-1,0', '1,-1,0', '-1,1,0'], lastAx = '';
  function tap(t, i) {
    if (t.classList.contains('spin')) return;
    var open = function () { var r = document.querySelectorAll('#mmGrid .mm-tile')[i]; if (r) r.click(); };
    if (still) { open(); return; }
    var ax; do ax = AXES[Math.floor(Math.random() * AXES.length)]; while (ax === lastAx); lastAx = ax; t.style.setProperty('--ax', ax);
    t.classList.add('spin');
    t.addEventListener('animationend', function f(a) { if (a.animationName === 'pkdSpin') { t.classList.remove('spin'); t.removeEventListener('animationend', f); } });
    setTimeout(open, 700);
  }

  copyText(); copyTiles(); show();
})();
