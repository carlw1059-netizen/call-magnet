// Space (Carl, 20 Dec) = pack 3 Pitch-Black Liquid Glass from docs/packs/03-black-liquid-glass.html, as its own screen (#pks).
// Only loaded once Space is picked from the hidden menu. Same frame as Winter (assets/js/pack-winter.js): the old dashboard keeps
// loading the data underneath; this screen copies its business name, tiles and renewal days. A tap plays the bubble pop, then
// (0.7s later, so the pop is seen - Carl 18 Dec) taps the real tile, so the real slide-out opens. Nothing here reads or writes the database.
(function () {
  if (document.getElementById('pks')) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONTH = new Date().toLocaleString('en-AU', { month: 'long' });

  var w = document.createElement('div');
  w.id = 'pks'; w.hidden = true;
  w.innerHTML =
    '<div class="s-top"><div class="s-logo"><span>\u2605</span>CallMagnet</div><div class="s-right">' +
      '<button class="s-out" type="button">Sign out</button>' +
      '<div class="s-menu"><button class="s-hb" type="button" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>' +
      '<div class="s-list" role="menu"><button type="button" data-pack="classic">Classic (today\'s look)</button><button type="button" data-pack="winter">Winter</button><button type="button" data-pack="space">Space</button><button type="button" data-pack="nightsky">Night Sky</button><button type="button" data-pack="doodles">Doodles</button><button type="button" data-pack="miami">Miami</button><button type="button" data-pack="aurora">Aurora</button></div></div>' +
    '</div></div>' +
    '<div class="s-scr"><div class="s-main"><div class="s-name"></div><div class="s-sec">Customer requests</div><div class="s-grid"></div>' +
      '<div class="s-bottom" hidden><div class="s-renew"><div class="s-renew-l">Renewal in</div><div class="s-renew-v"></div></div></div></div>' +
      '<div class="s-foot"><a href="/legal.html" target="_blank">Terms of Service</a><span>\u00b7</span><a href="/legal.html#privacy" target="_blank">Privacy Policy</a><span>\u00b7</span><a class="mail" href="mailto:hello@callmagnet.com.au">hello@callmagnet.com.au</a></div></div>';
  document.body.appendChild(w);
  // iPhone Safari draws the slide-out under a theme screen while it sits inside the old dashboard (found on Winter, 20 Dec),
  // so it (and its dark backdrop) moves out beside the screen. dashboard.js finds them by id, so nothing else changes.
  ['mmPanelOverlay', 'mmPanel'].forEach(function (id) { var el = document.getElementById(id); if (el) document.body.appendChild(el); });

  var $ = function (s) { return w.querySelector(s); };
  var dash = document.getElementById('dash'), grid = $('.s-grid'), main = $('.s-main');

  // show Space only while Space is picked and someone is signed in (the old dashboard is showing)
  function show() { w.hidden = !(document.documentElement.classList.contains('pk-space') && dash && dash.style.display !== 'none'); fit(); ticks(); }
  function fit() { var t = $('.s-top'); w.style.setProperty('--tb', (t.offsetTop + t.offsetHeight) + 'px'); }
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (dash) new MutationObserver(show).observe(dash, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', fit);

  // sign out and the menu
  $('.s-out').onclick = function () { if (typeof handleLogout === 'function') handleLogout(); };
  var menu = $('.s-menu'), hb = $('.s-hb');
  hb.onclick = function (e) { e.stopPropagation(); hb.setAttribute('aria-expanded', menu.classList.toggle('open')); };
  document.addEventListener('click', function () { menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); });
  // the tick always follows the look on screen, whichever menu switched it (Carl, 20 Dec: the ticks went stale)
  function ticks() { w.querySelectorAll('[data-pack]').forEach(function (b) { b.classList.toggle('on', document.documentElement.classList.contains('pk-' + b.dataset.pack)); }); }
  w.querySelectorAll('[data-pack]').forEach(function (b) { b.onclick = function () { if (window.cmPack) window.cmPack(b.dataset.pack); }; });

  // business name and renewal (renewal only in the last 3 days, Carl 18 Dec)
  function copyText() {
    var n = document.getElementById('bizNameLarge'); $('.s-name').textContent = n ? n.textContent : '';
    var r = document.getElementById('renewalValue'), v = r ? r.textContent.trim() : '';
    var days = v === 'Today' ? 0 : v === 'Tomorrow' ? 1 : /^\d+ days$/.test(v) ? parseInt(v, 10) : Infinity;
    $('.s-bottom').hidden = !(days <= 3); $('.s-renew-v').textContent = v;
  }
  ['bizNameLarge', 'renewalValue'].forEach(function (id) { var el = document.getElementById(id); if (el) new MutationObserver(copyText).observe(el, { childList: true, characterData: true, subtree: true }); });

  // tiles: one Space tile per real tile, same words, number and colour; numbers count up the first time they arrive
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
        t = document.createElement('div'); t.className = 's-tile' + (first && !still ? ' rise' : '');
        t.style.animationDelay = (i * 0.06) + 's';
        t.innerHTML = '<div class="s-tl"></div><div class="s-tc"></div><div class="s-ts"></div>';
        t.querySelector('.s-ts').textContent = MONTH;
        t.onclick = function (e) { tap(t, i, e); };
        glint(t); grid.appendChild(t);
      }
      t.style.setProperty('--n', rt.style.getPropertyValue('--mm-neon'));
      t.style.setProperty('--nr', rt.style.getPropertyValue('--mm-neon-rgb'));
      var l = rt.querySelector('.mm-tile-label'); t.querySelector('.s-tl').textContent = l ? l.textContent : '';
      var c = rt.querySelector('.mm-tile-count'), v = c ? c.textContent.trim() : '', tc = t.querySelector('.s-tc');
      if (!/^\d+$/.test(v)) { tc.textContent = '\u2014'; return; }
      var key = (l ? l.textContent : '') + '|' + i;
      if (shown[key] === undefined) countUp(tc, +v, i); else if (shown[key] !== v) tc.textContent = v;
      shown[key] = v;
    });
    if (real.length) first = false;
  }
  var mg = document.getElementById('mmGrid');
  if (mg) new MutationObserver(copyTiles).observe(mg, { childList: true, characterData: true, subtree: true });

  // tap: bubble pop, then the real tile 0.7s later so the pop is seen (Carl, 18 Dec); straight away when motion is reduced
  function tap(t, i, e) {
    if (t.classList.contains('bubbling')) return;
    var open = function () { var r = document.querySelectorAll('#mmGrid .mm-tile')[i]; if (r) r.click(); };
    if (still) { open(); return; }
    bubble(t, e); setTimeout(open, 700);
  }

  // light in the tile's colour follows the finger; tiles tilt toward it (from the mock-up)
  function glint(el) {
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%');
      if (!still) { el.style.setProperty('--rx', (0.5 - y) * 14 + 'deg'); el.style.setProperty('--ry', (x - 0.5) * 14 + 'deg'); } });
    el.addEventListener('pointerleave', function () { ['--mx', '--my', '--rx', '--ry'].forEach(function (p) { el.style.removeProperty(p); }); });
  }

  // BUBBLE POP, copied from the mock-up: the tile swells and wobbles; a hole opens where you touched and races across with a bright
  // rim, flinging droplets; it is gone for a beat; droplets fly back, the tile grows back from its middle with a jelly wobble.
  function bubble(t, e) {
    var r = t.getBoundingClientRect(), A = main.getBoundingClientRect(), W = t.offsetWidth, H = t.offsetHeight;
    var px = e && e.clientX ? e.clientX - r.left : W / 2, py = e && e.clientY ? e.clientY - r.top : H / 2;
    var far = Math.max.apply(null, [[0, 0], [W, 0], [0, H], [W, H]].map(function (p) { return Math.hypot(p[0] - px, p[1] - py); })), half = Math.hypot(W, H) / 2;
    var box = document.createElement('div'); box.className = 'bub';
    box.style.left = (r.left - A.left) + 'px'; box.style.top = (r.top - A.top) + 'px'; box.style.width = W + 'px'; box.style.height = H + 'px';
    var cols = [].map.call(grid.children, function (x) { return x.style.getPropertyValue('--n'); }).filter(Boolean);
    box.style.setProperty('--pc', cols[Math.floor(Math.random() * cols.length)]); // any tile's colour, at random
    box.innerHTML = '<div class="bub-clip"><i class="bub-ring"></i></div>'; main.appendChild(box); var ring = box.querySelector('.bub-ring');
    t.classList.add('bubbling');
    var swell = t.animate([{ transform: 'none' }, { transform: 'scale(1.05,.95)', offset: .3 }, { transform: 'scale(.99,1.07)', offset: .65 }, { transform: 'scale(1.09)' }], { duration: 320, easing: 'ease-in-out', fill: 'forwards' });
    function drop(x0, y0, x1, y1, delay, inward) {
      var d = document.createElement('i'); d.className = 'drop'; box.appendChild(d);
      d.animate(inward ? [{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(.4)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(1)', opacity: 0 }]
                       : [{ transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1.1)', opacity: 1 }, { transform: 'translate(' + x1 + 'px,' + (y1 + 10) + 'px) scale(.3)', opacity: 0 }],
        { duration: inward ? 300 : 420, delay: delay, easing: inward ? 'cubic-bezier(.5,0,.8,.6)' : 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }).onfinish = function () { d.remove(); };
    }
    var POP = 320, RUP = 190, BACK = 760, GROW = 260;
    for (var n = 0; n < 30; n++) {
      var x = Math.random() * W, y = Math.random() * H, dx = x - px, dy = y - py, d = Math.hypot(dx, dy) || 1, f = 18 + Math.random() * 32;
      drop(x, y, x + dx / d * f, y + dy / d * f, POP + d / far * RUP, false);
      var a = Math.random() * 6.28, g = 25 + Math.random() * 30; drop(x + Math.cos(a) * g, y + Math.sin(a) * g, x, y, BACK - 180 + Math.random() * 120, true);
    }
    var set = function (m) { t.style.webkitMask = t.style.mask = m; };
    var T0 = performance.now(), jelly = false;
    (function loop(now) {
      var k = now - T0, R;
      if (k < POP) { /* swelling */ }
      else if (k < POP + RUP) { R = Math.pow((k - POP) / RUP, 1.15) * far; set('radial-gradient(circle at ' + px + 'px ' + py + 'px,transparent ' + R + 'px,#000 ' + (R + 1) + 'px)');
        ring.style.left = px - R + 'px'; ring.style.top = py - R + 'px'; ring.style.width = ring.style.height = 2 * R + 'px'; ring.style.opacity = 1; }
      else if (k < BACK) { set('linear-gradient(transparent,transparent)'); ring.style.opacity = 0; }
      else if (k < BACK + GROW) {
        if (!jelly) { jelly = true; swell.cancel(); t.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.07)', offset: .45 }, { transform: 'scale(.97)', offset: .75 }, { transform: 'none' }], { duration: 520, easing: 'ease-out' }); }
        var q = (k - BACK) / GROW; R = (1 - Math.pow(1 - q, 3)) * half; set('radial-gradient(circle at 50% 50%,#000 ' + R + 'px,transparent ' + (R + 1) + 'px)');
      }
      else { set(''); t.style.removeProperty('mask'); t.style.removeProperty('-webkit-mask'); box.remove(); setTimeout(function () { t.classList.remove('bubbling'); }, 520); return; }
      requestAnimationFrame(loop);
    })(T0);
  }

  copyText(); copyTiles(); show();
})();
