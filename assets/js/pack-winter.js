// Winter (Carl, 20 Dec) = pack 1 Frozen Pillow from docs/packs/01-frozen-pillow.html, as its own screen (#pkw).
// Only loaded once Winter is picked from the hidden menu. The old dashboard keeps loading the data underneath;
// this screen copies its business name, tiles and renewal days, and a tap on a Winter tile taps the real tile,
// so the real slide-out (Done, remove, notes) opens. Nothing here reads or writes the database.
// POLAR BEAR, copied word for word from docs/packs/01-frozen-pillow.html (Carl, 18 Dec): walks round the screen edge,
// slows, sits or stands tall, breathes, looks around (side, at you, back), walks on. Stops once removed.
const bearFace=(x,y,r)=>`<g class="hf"><circle cx="${x-r*.78}" cy="${y-r*.78}" r="${r*.34}"/><circle cx="${x+r*.78}" cy="${y-r*.78}" r="${r*.34}"/>
  <circle cx="${x}" cy="${y}" r="${r}"/><ellipse cx="${x}" cy="${y+r*.4}" rx="${r*.5}" ry="${r*.36}"/>
  <circle class="k" cx="${x}" cy="${y+r*.22}" r="${r*.17}"/><circle class="k" cx="${x-r*.38}" cy="${y-r*.16}" r="${r*.13}"/><circle class="k" cx="${x+r*.38}" cy="${y-r*.16}" r="${r*.13}"/></g>`;
const BEAR=`<svg viewBox="0 0 40 30"><defs>
 <radialGradient id="bearLit" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#f2f6f9"/><stop offset="1" stop-color="#bfcfdc"/></radialGradient>
 <radialGradient id="bearFar" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#e3eaf0"/><stop offset="1" stop-color="#a9bccb"/></radialGradient></defs>
 <g class="p pw"><ellipse class="gs" cx="21" cy="28.6" rx="14" ry="1.5"/><g class="wb"><rect class="lg l2 far" x="13.5" y="18.5" width="4.5" height="8" rx="2"/><rect class="lg l4 far" x="28.5" y="18.5" width="4.5" height="8" rx="2"/>
  <circle cx="6.3" cy="15" r="1.4"/><ellipse cx="19" cy="17" rx="13" ry="7.5"/>
  <rect class="lg l1" x="9" y="19" width="4.5" height="8" rx="2"/><rect class="lg l3" x="24" y="19" width="4.5" height="8" rx="2"/>
  <g class="hd"><circle class="far" cx="31.5" cy="6.6" r="1.7"/><circle cx="30" cy="7" r="1.8"/><circle cx="32" cy="12" r="5.5"/><ellipse cx="37" cy="13.5" rx="2.8" ry="2.2"/>
  <circle class="k" cx="39.3" cy="12.8" r=".9"/><circle class="k" cx="33.5" cy="10.8" r=".7"/></g></g></g>
 <g class="p ps2"><ellipse class="gs" cx="18" cy="28.4" rx="11" ry="1.4"/><g class="br"><circle cx="9.5" cy="24" r="1.4"/><ellipse class="far" cx="20" cy="25.8" rx="5.5" ry="2.4"/><ellipse cx="18" cy="18" rx="9" ry="9"/><ellipse cx="16" cy="25.5" rx="6.5" ry="2.8"/>
  <rect class="far" x="25" y="18.5" width="3.6" height="8.5" rx="1.8"/><rect x="22" y="18" width="4" height="9" rx="2"/>
  <g class="hs"><circle class="far" cx="24.6" cy="3.2" r="1.7"/><circle cx="23" cy="3.5" r="1.8"/><circle cx="25" cy="8" r="5.5"/>
  <ellipse cx="30" cy="9.5" rx="2.8" ry="2.2"/><circle class="k" cx="32.3" cy="8.8" r=".9"/><circle class="k" cx="26.5" cy="6.8" r=".7"/></g>${bearFace(25,8,5.5)}</g></g>
 <g class="p pt2"><ellipse class="gs" cx="19.8" cy="28.8" rx="7" ry="1.3"/><g class="br"><rect class="far" x="19.5" y="22.6" width="4.5" height="6" rx="2"/><rect x="15" y="23" width="4.5" height="6" rx="2"/>
  <ellipse class="far" cx="14.5" cy="13.5" rx="3.2" ry="1.5" transform="rotate(25 14.5 13.5)"/><ellipse cx="19.5" cy="16" rx="6" ry="9"/><ellipse cx="25" cy="13" rx="3.6" ry="1.6" transform="rotate(-25 25 13)"/>
  <g class="hs"><circle class="far" cx="19.6" cy="-1.3" r="1.6"/><circle cx="18" cy="-1" r="1.8"/><circle cx="20" cy="3.5" r="4.8"/><ellipse cx="24.5" cy="5" rx="2.6" ry="2"/>
  <circle class="k" cx="26.6" cy="4.4" r=".85"/><circle class="k" cx="21.6" cy="2.4" r=".65"/></g>${bearFace(20,3.5,4.8)}</g></g></svg>`;
function bear(app){ // copied from the mock-up; app = the Winter screen
  const R=(a,b)=>a+Math.random()*(b-a), el=document.createElement('div'); el.className='bear walk'; el.innerHTML=BEAR; app.appendChild(el);
  // point + heading at distance d along a rounded rectangle (corner radius C) just inside the screen edge
  const C=40, pos=d=>{const w=app.clientWidth-4,h=app.clientHeight-4,sw=w-2*C,sh=h-2*C,q=Math.PI*C/2,P=2*(sw+sh)+4*q; d=(d%P+P)%P;
    const arc=(cx,cy,a0,t)=>{const a=(a0-90*t)*Math.PI/180; return[2+cx+C*Math.cos(a),2+cy+C*Math.sin(a)]};
    const seg=[[sw,t=>[2+C+t*sw,2+h,0]],[q,t=>[...arc(w-C,h-C,90,t),-90*t]],[sh,t=>[2+w,2+h-C-t*sh,-90]],[q,t=>[...arc(w-C,C,0,t),-90-90*t]],
               [sw,t=>[2+w-C-t*sw,2,-180]],[q,t=>[...arc(C,C,-90,t),-180-90*t]],[sh,t=>[2,2+C+t*sh,-270]],[q,t=>[...arc(C,h-C,-180,t),-270-90*t]]];
    for(const[L,f]of seg){if(d<=L)return f(d/L); d-=L} return seg[0][1](0)};
  const VMAX=.024; let d=R(0,2000), v=VMAX, target=VMAX, mode='walk', until=performance.now()+R(5000,11000), look=0, last=performance.now();
  const pose=p=>{el.classList.remove('walk','sit','stand'); el.classList.add(p)};
  (function step(now){const dt=Math.min(now-last,100); last=now;
    v+=(target-v)*Math.min(1,dt/280); d+=v*dt;
    el.getAnimations({subtree:true}).forEach(a=>{if(/^bear(Leg|Bob|Nod)/.test(a.animationName))a.playbackRate=Math.max(.05,v/VMAX)});
    if(mode==='walk'&&now>until){mode='brake'; target=0}
    else if(mode==='brake'&&v<VMAX*.06){mode='rest'; v=0; pose(Math.random()<.5?'sit':'stand'); until=now+R(2800,5000); look=now+R(700,1200)}
    else if(mode==='rest'){if(now>look){let n; do n=String(Math.random()*3|0); while(n===el.dataset.look); el.dataset.look=n; look=now+R(900,1800)} if(now>until){el.dataset.look='0'; mode='rise'; until=now+550}}
    else if(mode==='rise'&&now>until){pose('walk'); mode='walk'; target=VMAX; until=now+R(5000,11000)}
    const[x,y,r]=pos(d); el.style.transform=`translate(${x-19}px,${y-29}px) rotate(${r}deg)`; if(el.isConnected)requestAnimationFrame(step)})(last)} // stops once removed (background switched)
window.cmWinterBear=bear;

(function () {
  if (document.getElementById('pkw')) return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONTH = new Date().toLocaleString('en-AU', { month: 'long' });
  var snow = function () { var f = document.createElement('div'); f.className = 'pk-fx'; f.innerHTML = '<i></i>'; return f; };

  var w = document.createElement('div');
  w.id = 'pkw'; w.hidden = true;
  w.innerHTML =
    '<div class="w-top"><div class="w-logo"><span>\u2605</span>CallMagnet</div><div class="w-right">' +
      '<button class="w-out" type="button">Sign out</button>' +
      '<div class="w-menu"><button class="w-hb" type="button" aria-label="Menu" aria-expanded="false"><i></i><i></i><i></i></button>' +
      '<div class="w-list" role="menu"><button type="button" data-pack="classic">Classic (today\'s look)</button><button type="button" data-pack="winter">Winter</button></div></div>' +
    '</div></div>' +
    '<div class="w-scr"><div class="w-main"><div class="w-name"></div><div class="w-sec">Customer requests</div><div class="w-grid"></div>' +
      '<div class="w-bottom" hidden><div class="w-renew"><div class="w-renew-l">Renewal in</div><div class="w-renew-v"></div></div></div></div>' +
      '<div class="w-foot"><a href="/legal.html" target="_blank">Terms of Service</a><span>\u00b7</span><a href="/legal.html#privacy" target="_blank">Privacy Policy</a><span>\u00b7</span><a class="mail" href="mailto:hello@callmagnet.com.au">hello@callmagnet.com.au</a></div></div>';
  w.insertBefore(snow(), w.firstChild);
  w.querySelector('.w-list').insertBefore(snow(), w.querySelector('.w-list').firstChild);
  document.body.appendChild(w);
  ['mmPanel', 'loginScreen', 'forgotScreen'].forEach(function (id) { var el = document.getElementById(id); if (el) el.insertBefore(snow(), el.firstChild); });
  // iPhone Safari drew the slide-out under the Winter screen while it sat inside the old dashboard (Carl's tracker, 20 Dec),
  // so move it (and its dark backdrop) out beside the Winter screen. dashboard.js finds them by id, so nothing else changes.
  ['mmPanelOverlay', 'mmPanel'].forEach(function (id) { var el = document.getElementById(id); if (el) document.body.appendChild(el); });

  // DEBUG (Carl, 20 Dec): tap tracker, test copy only (branch debug/winter-tap). Never merge.
  var dbg = document.createElement('div');
  dbg.style.cssText = 'position:fixed;left:0;right:0;bottom:40px;z-index:99999;background:#ffe600;color:#000;font:12px/1.35 monospace;padding:6px 8px;pointer-events:none;word-break:break-all';
  var dbgText = document.createElement('span'); dbgText.textContent = 'tracker on v2'; dbg.appendChild(dbgText);
  document.body.appendChild(dbg);
  window.dbgLog = function (s) { dbgText.textContent = (s + ' | ' + dbgText.textContent).slice(0, 400); };
  addEventListener('error', function (e) { dbgLog('ERROR ' + e.message); });
  addEventListener('unhandledrejection', function (e) { dbgLog('ERROR ' + (e.reason && e.reason.message || e.reason)); });
  // a clock that ticks every second proves the page is alive; touch events are watched on window too
  var t0 = Date.now(), clock = document.createElement('b'); clock.style.cssText = 'display:block;font-weight:700'; dbg.parentNode && dbg.insertBefore(clock, dbg.firstChild);
  setInterval(function () { var c = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    clock.textContent = 'alive ' + Math.round((Date.now() - t0) / 1000) + 's, middle=' + (c ? (c.id || String(c.className).slice(0, 20) || c.tagName) : 'none') + ', frames=' + document.querySelectorAll('iframe').length; }, 1000);
  ['touchstart', 'touchend'].forEach(function (ev) { addEventListener(ev, function (e) { var c = e.target.closest ? e.target.closest('.w-tile,.mm-tile,#mmPanel') : null; dbgLog(ev + ':' + (c ? (c.id || c.className) : String(e.target.className || e.target.tagName))); }, { capture: true, passive: true }); });
  ['pointerdown', 'click'].forEach(function (ev) { document.addEventListener(ev, function (e) { var c = e.target.closest ? e.target.closest('.w-tile,.mm-tile,#mmPanel') : null; dbgLog(ev + ':' + (c ? (c.id || c.className) : String(e.target.className || e.target.tagName))); }, true); });

  var $ = function (s) { return w.querySelector(s); };
  var dash = document.getElementById('dash'), grid = $('.w-grid');

  // show Winter only while Winter is picked and someone is signed in (the old dashboard is showing)
  function show() { w.hidden = !(document.documentElement.classList.contains('pk-winter') && dash && dash.style.display !== 'none'); fit(); }
  function fit() { var t = $('.w-top'); w.style.setProperty('--tb', (t.offsetTop + t.offsetHeight) + 'px'); }
  new MutationObserver(show).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  if (dash) new MutationObserver(show).observe(dash, { attributes: true, attributeFilter: ['style'] });
  addEventListener('resize', fit);

  // sign out and the menu
  $('.w-out').onclick = function () { if (typeof handleLogout === 'function') handleLogout(); };
  var menu = $('.w-menu'), hb = $('.w-hb');
  hb.onclick = function (e) { e.stopPropagation(); hb.setAttribute('aria-expanded', menu.classList.toggle('open')); };
  document.addEventListener('click', function () { menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); });
  w.querySelectorAll('[data-pack]').forEach(function (b) {
    b.classList.toggle('on', b.dataset.pack === 'winter');
    b.onclick = function () { if (window.cmPack) window.cmPack(b.dataset.pack); w.querySelectorAll('[data-pack]').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  });

  // business name and renewal (renewal only in the last 3 days, Carl 18 Dec)
  function copyText() {
    var n = document.getElementById('bizNameLarge'); $('.w-name').textContent = n ? n.textContent : '';
    var r = document.getElementById('renewalValue'), v = r ? r.textContent.trim() : '';
    var days = v === 'Today' ? 0 : v === 'Tomorrow' ? 1 : /^\d+ days$/.test(v) ? parseInt(v, 10) : Infinity;
    $('.w-bottom').hidden = !(days <= 3); $('.w-renew-v').textContent = v;
  }
  ['bizNameLarge', 'renewalValue'].forEach(function (id) { var el = document.getElementById(id); if (el) new MutationObserver(copyText).observe(el, { childList: true, characterData: true, subtree: true }); });

  // tiles: one Winter tile per real tile, same words, number and colour; numbers count up the first time they arrive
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
        t = document.createElement('div'); t.className = 'w-tile' + (first && !still ? ' rise' : '');
        t.style.animationDelay = (i * 0.06) + 's';
        t.innerHTML = '<div class="w-tl"></div><div class="w-tc"></div><div class="w-ts"></div>';
        t.querySelector('.w-ts').textContent = MONTH;
        t.onclick = function () { var r = document.querySelectorAll('#mmGrid .mm-tile')[i]; dbgLog('tile' + i + ' real=' + (r ? 'yes' : 'NO')); if (r) r.click();
          setTimeout(function () { var p = document.getElementById('mmPanel'), cs = getComputedStyle(p), b = p.getBoundingClientRect(), top = document.elementFromPoint(innerWidth - 30, innerHeight / 2);
            dbgLog('open=' + p.classList.contains('open') + ' vis=' + cs.visibility + ' disp=' + cs.display + ' left=' + Math.round(b.left) + ' w=' + Math.round(b.width) + ' on-top=' + (top ? (top.id || String(top.className)) : 'none')); }, 900); };
        tilt(t); grid.appendChild(t);
      }
      t.style.setProperty('--n', rt.style.getPropertyValue('--mm-neon'));
      t.style.setProperty('--nr', rt.style.getPropertyValue('--mm-neon-rgb'));
      var l = rt.querySelector('.mm-tile-label'); t.querySelector('.w-tl').textContent = l ? l.textContent : '';
      var c = rt.querySelector('.mm-tile-count'), v = c ? c.textContent.trim() : '', tc = t.querySelector('.w-tc');
      if (!/^\d+$/.test(v)) { tc.textContent = '\u2014'; return; }
      var key = (l ? l.textContent : '') + '|' + i;
      if (shown[key] === undefined) countUp(tc, +v, i); else if (shown[key] !== v) tc.textContent = v;
      shown[key] = v;
    });
    if (real.length) first = false;
  }
  var mg = document.getElementById('mmGrid');
  if (mg) new MutationObserver(copyTiles).observe(mg, { childList: true, characterData: true, subtree: true });

  // tiles tilt a little toward the finger (pack 1 tilt = 0.5)
  function tilt(el) {
    if (still) return;
    el.addEventListener('pointermove', function (e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--rx', (0.5 - y) * 7 + 'deg'); el.style.setProperty('--ry', (x - 0.5) * 7 + 'deg'); });
    el.addEventListener('pointerleave', function () { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); });
  }

  copyText(); copyTiles(); show();
  if (!still && window.cmWinterBear) window.cmWinterBear(w);
})();
