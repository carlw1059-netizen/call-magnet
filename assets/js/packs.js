// Style packs for the owner app (Carl, 18 Dec 2026). Loaded in <head> (not deferred) so the pack class is on <html>
// before the page paints. First time on a phone = Space (pack 3); after that the last 3-line-menu choice, per phone.
// Hidden Classic (today's look, no pack styles at all): open the app once with ?pack=classic.
// Moving effects are copied from the approved mock-ups (docs/packs/_base.html, not in git).
(function (window) {
  var NAMES = { aurora: 'Aurora', winter: 'Winter', space: 'Space', nightsky: 'Night Sky', doodles: 'Doodles', miami: 'Miami' };
  var KEY = 'cm_pack';
  var valid = function (n) { return n === 'classic' || Object.prototype.hasOwnProperty.call(NAMES, n); };
  function pick(search, stored) {
    var m = /[?&]pack=([a-z]+)/.exec(search || '');
    if (m && valid(m[1])) return m[1];
    return valid(stored) ? stored : 'space';
  }
  // packs: only in the last 3 days before renewal (Carl, 18 Dec); Classic: always, as today
  function showRenewal(days, pack) { return pack === 'classic' || days <= 3; }

  var P = window.CMPacks = { NAMES: NAMES, pick: pick, showRenewal: showRenewal, current: 'space' };
  var document = window.document;
  if (!document) return; // tests load this file without a page

  var stored = null;
  try { stored = localStorage.getItem(KEY); } catch (e) {}
  P.current = pick(location.search, stored);
  try { localStorage.setItem(KEY, P.current); } catch (e) {}
  var root = document.documentElement;
  var setClass = function (n) {
    root.className = root.className.replace(/\bpk(-(aurora|winter|space|nightsky|doodles|miami))?(?![-\w])/g, '').trim();
    if (n !== 'classic') root.classList.add('pk', 'pk-' + n);
  };
  setClass(P.current);

  P.applyRenewal = function () {
    var r = document.querySelector('.renewal-strip');
    // no renewal date known: packs hide the box, Classic shows it as today
    if (r) r.hidden = !showRenewal(r.dataset.days === undefined ? Infinity : +r.dataset.days, P.current);
  };

  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  P.setPack = function (n) {
    if (!valid(n)) return;
    P.current = n;
    try { localStorage.setItem(KEY, n); } catch (e) {}
    setClass(n);
    P.applyRenewal();
    document.querySelectorAll('#pkMenu [data-pack]').forEach(function (b) { b.classList.toggle('on', b.dataset.pack === n); });
    if (P.startEffects) P.startEffects(n);
  };

  document.addEventListener('DOMContentLoaded', function () {
    var menu = document.getElementById('pkMenu');
    if (menu) {
      var hb = menu.querySelector('.pk-hb');
      hb.addEventListener('click', function () { hb.setAttribute('aria-expanded', menu.classList.toggle('open')); });
      menu.querySelectorAll('[data-pack]').forEach(function (b) {
        b.addEventListener('click', function () { P.setPack(b.dataset.pack); menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); });
      });
      document.addEventListener('click', function (e) { if (!menu.contains(e.target)) { menu.classList.remove('open'); hb.setAttribute('aria-expanded', 'false'); } });
    }
    P.setPack(P.current);
    wireTiles();
    setTimeout(function () { root.classList.add('pk-loaded'); }, 3000);
  });

  // Tiles: glint/tilt follows the finger; the slide-out takes the tapped tile's colour; packs with a tap effect
  // (Space = bubble pop, Doodles = spin) play it and open the slide-out 0.7s later (Carl, 18 Dec).
  var replay = false, lastAx = '';
  var AXES = ['0,1,0', '0,-1,0', '1,0,0', '-1,0,0', '1,1,0', '-1,-1,0', '1,-1,0', '-1,1,0'];
  function wireTiles() {
    var grid = document.getElementById('mmGrid'), panel = document.getElementById('mmPanel');
    if (!grid || !panel) return;
    grid.addEventListener('pointermove', function (e) {
      var t = e.target.closest('.mm-tile'); if (!t || P.current === 'classic') return;
      var r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      t.style.setProperty('--mx', x * 100 + '%'); t.style.setProperty('--my', y * 100 + '%');
      if (!still && P.current !== 'winter') { t.style.setProperty('--rx', (0.5 - y) * 14 + 'deg'); t.style.setProperty('--ry', (x - 0.5) * 14 + 'deg'); }
    });
    grid.addEventListener('pointerout', function (e) {
      var t = e.target.closest('.mm-tile'); if (t && !t.contains(e.relatedTarget)) ['--mx', '--my', '--rx', '--ry'].forEach(function (p) { t.style.removeProperty(p); });
    });
    grid.addEventListener('click', function (e) {
      var t = e.target.closest('.mm-tile'); if (!t || P.current === 'classic') return;
      panel.style.setProperty('--pk-neon', t.style.getPropertyValue('--pk-neon'));
      panel.style.setProperty('--pk-neon-rgb', t.style.getPropertyValue('--pk-neon-rgb'));
      if (replay || still) return;
      var fx = P.current === 'space' ? 'bubble' : P.current === 'doodles' ? 'spin' : '';
      if (!fx) return;
      e.stopPropagation(); // hold the slide-out until the effect has played
      if (t.classList.contains('pk-busy')) return;
      if (fx === 'bubble' && P.bubble) P.bubble(t, e);
      else {
        var ax; do ax = AXES[Math.random() * AXES.length | 0]; while (ax === lastAx); lastAx = ax;
        t.style.setProperty('--ax', ax); t.classList.add('pk-busy', 'spin');
        t.addEventListener('animationend', function f(a) { if (a.animationName === 'pk_doodles_spin') { t.classList.remove('pk-busy', 'spin'); t.removeEventListener('animationend', f); } });
      }
      setTimeout(function () { replay = true; t.click(); replay = false; }, 700);
    }, true);
  }
  // ===== moving effects, copied from the mock-ups =====
function pen(fx){
  const NS='http://www.w3.org/2000/svg', svg=document.createElementNS(NS,'svg'); svg.setAttribute('class','pen'); fx.appendChild(svg); const tok=fx._tok;
  const S=46, H=S*Math.sqrt(3)/2, D=[[1,0],[.5,1],[-.5,1],[-1,0],[-.5,-1],[.5,-1]];
  let x=Math.round(Math.random()*6)*S, y=Math.round(2+Math.random()*8)*H, last=-1;
  const line=(d,len,ms)=>{const p=document.createElementNS(NS,'path'); p.setAttribute('d',d); p.style.strokeDasharray=len; svg.appendChild(p);
    p.animate([{opacity:1},{opacity:0}],{duration:2500,delay:9500,fill:'forwards'}).onfinish=()=>p.remove();
    return p.animate([{strokeDashoffset:len},{strokeDashoffset:0}],{duration:ms,easing:'ease-in-out',fill:'forwards'})};
  (function step(){ if(fx._tok!==tok)return; // background switched: stop
    const W=fx.offsetWidth, Ht=fx.offsetHeight; let k,nx,ny,n=0;
    do{k=last>=0&&Math.random()<.45?last:Math.random()*6|0; nx=x+D[k][0]*S; ny=y+D[k][1]*H; n++}
    while(n<30&&((last>=0&&k===(last+3)%6)||nx<0||ny<0||nx>W||ny>Ht));
    if(Math.random()<.1){const r=S*(Math.random()<.6?.5:1); line(`M${x+r} ${y}A${r} ${r} 0 1 1 ${x-r} ${y}A${r} ${r} 0 1 1 ${x+r} ${y}`,2*Math.PI*r,1100)}
    line(`M${x} ${y}L${nx} ${ny}`,S,480).onfinish=()=>{x=nx; y=ny; last=k; step()};
  })();
}
const DOODLES=[['tug',`<svg viewBox="0 0 30 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15 H28 L25 20 H6 Z"/><rect x="8" y="9" width="10" height="6" rx="1"/><rect x="10" y="10.5" width="3" height="2.5"/><path d="M20 15 V7.5 H23.5 V15 M20 9.5 H23.5"/><circle cx="4.5" cy="17.2" r="1.2"/><path d="M1 21.3 q2 -1.4 4 0 t4 0 t4 0 t4 0 t4 0 t4 0 t4 0" stroke-width="1"/><circle class="puff" cx="22" cy="4.5" r="1.7"/><circle class="puff p2" cx="25" cy="2" r="1.1"/></svg>`,30,22,'hv',.267,38],['car',`<svg viewBox="0 0 30 18" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12.5 Q2 9 6 9 H9 Q11 5 15 5 H19 Q22 5 23.5 9 L27 9.3 L28.5 7 Q29.3 10 29.2 12.5 Z"/><path d="M11.5 9 Q12.5 6.6 15 6.6 H16 V9 Z M17.5 6.6 H19 Q21 6.6 21.8 9 H17.5 Z"/><path d="M4 11 H27" stroke-width=".9"/><circle cx="8" cy="13.5" r="2.4"/><circle cx="23" cy="13.5" r="2.4"/><circle cx="8" cy="13.5" r=".5"/><circle cx="23" cy="13.5" r=".5"/><circle class="puff" cx="-1" cy="12" r="1.3"/></svg>`,30,18,'hv',.267,60],['plane',`<svg viewBox="0 0 30 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12 Q8 9 22 10 Q26 10.5 26 12 Q26 13.5 22 14 Q8 15 3 12 Z"/><path d="M3.5 12 L1.5 7 L6 10.3"/><path d="M9 6.5 H21 M12 6.5 V10 M18 6.5 V10 M9 15 H21"/><circle cx="15" cy="8.6" r="1.4"/><path d="M15 14.5 V17.3"/><circle cx="15" cy="18.6" r="1.3"/><path class="prop" d="M27.5 7 V17"/></svg>`,30,22,'hv',.266,75],
  ['rocket',`<svg viewBox="0 0 30 22" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11 Q11 5 20 7 Q26 8 28.5 11 Q26 14 20 15 Q11 17 5 11 Z"/><circle cx="18" cy="11" r="2.2"/><path d="M9 8.2 L5 3 L12.5 7.2 M9 13.8 L5 19 L12.5 14.8 M14 11 H11"/><path class="flame" d="M4.5 9.3 L-2.5 11 L4.5 12.7 M4.5 10.3 L0 11 L4.5 11.7" stroke-width="1.1"/></svg>`,30,22,'hv',.1,110],['rex',`<svg viewBox="0 0 30 24" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 10 Q5 13.5 9.5 12.3 Q12.5 8.3 16.5 8.2 L18 4.2 Q19 2 22 2 L27 2.5 Q29.2 3 29 5.2 L28.8 7 L24.6 7.4 L23.8 8.6 L21.2 8.6 Q20.4 12.5 18.2 14.4 L18.3 17.5 L20.4 21.8 H17.2 L15.2 17.3 H12.4 L12.6 21.8 H9.4 L10.1 16.4 Q6.5 16.8 4 15.6 Q2 14 1.5 10 Z"/><circle cx="24" cy="4.4" r=".5" fill="#fff"/><path d="M20 10.3 L22.2 12 L23.3 11.4 M25 7.4 l.5 1 l.5 -1 l.5 1" stroke-width="1"/></svg>`,30,24,'h',.1,32]];
function doodles(fx){
  const G=33, recent=[], tok=fx._tok;
  const pick=()=>{let r=Math.random(); for(const d of DOODLES){r-=d[5]; if(r<=0)return d} return DOODLES[0]};
  (function go(){ if(fx._tok!==tok)return; // background switched: stop
    setTimeout(go,700+Math.random()*1000);
    if(document.hidden||!fx.offsetWidth)return;
    const [kind,svg,w0,h0,ways,,speed]=pick(), W=fx.offsetWidth, H=fx.offsetHeight, k=(G-3)/w0, w=w0*k, h=h0*k;
    const vert=ways!=='h'&&Math.random()<.5, back=Math.random()<.5, lines=Math.max(1,Math.floor((vert?W:H)/G)-2);
    let n,tries=0; do n=1+Math.floor(Math.random()*lines); while(recent.includes((vert?'v':'h')+n)&&tries++<10);
    recent.push((vert?'v':'h')+n); if(recent.length>4)recent.shift();
    const el=document.createElement('div'); el.className='doodle '+kind; el.innerHTML='<span class="bob">'+svg+'</span>';
    Object.assign(el.style,{width:w+'px',height:h+'px'}); fx.appendChild(el);
    let a,b,turn;
    if(!vert){const y=G*(n+1)-h; a=[back?W+w:-w,y]; b=[back?-w*2:W+w,y]; turn=back?'scaleX(-1)':''}
    else{const x=G*n-w/2; a=[x,back?H+w:-w]; b=[x,back?-w*2:H+w]; turn=back?'rotate(-90deg)':'rotate(90deg)'}
    const dist=Math.hypot(b[0]-a[0],b[1]-a[1]);
    el.animate([{transform:`translate(${a[0]}px,${a[1]}px) ${turn}`},{transform:`translate(${b[0]}px,${b[1]}px) ${turn}`}],{duration:dist/speed*1000,easing:'linear'}).onfinish=()=>el.remove();
  })();
}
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
function bear(app){
  const R=(a,b)=>a+Math.random()*(b-a), el=document.createElement('div'); el.className='bear walk'; el.innerHTML=BEAR; document.body.appendChild(el);
  // point + heading at distance d along a rounded rectangle (corner radius C) just inside the screen edge
  const C=40, pos=d=>{const w=innerWidth-4,h=innerHeight-4,sw=w-2*C,sh=h-2*C,q=Math.PI*C/2,P=2*(sw+sh)+4*q; d=(d%P+P)%P;
    const arc=(cx,cy,a0,t)=>{const a=(a0-90*t)*Math.PI/180; return[2+cx+C*Math.cos(a),2+cy+C*Math.sin(a)]};
    const seg=[[sw,t=>[2+C+t*sw,2+h,0]],[q,t=>[...arc(w-C,h-C,90,t),-90*t]],[sh,t=>[2+w,2+h-C-t*sh,-90]],[q,t=>[...arc(w-C,C,0,t),-90-90*t]],
               [sw,t=>[2+w-C-t*sw,2,-180]],[q,t=>[...arc(C,C,-90,t),-180-90*t]],[sh,t=>[2,2+C+t*sh,-270]],[q,t=>[...arc(C,h-C,-180,t),-270-90*t]]];
    for(const[L,f]of seg){if(d<=L)return f(d/L); d-=L} return seg[0][1](0)};
  const VMAX=.024; let d=R(0,2000), v=VMAX, target=VMAX, mode='walk', until=performance.now()+R(5000,11000), look=0, last=performance.now();
  const pose=p=>{el.classList.remove('walk','sit','stand'); el.classList.add(p)};
  (function step(now){const dt=Math.min(now-last,100); last=now;
    v+=(target-v)*Math.min(1,dt/280); d+=v*dt;
    el.getAnimations({subtree:true}).forEach(a=>{if(/^pk_bear(Leg|Bob|Nod)/.test(a.animationName))a.playbackRate=Math.max(.05,v/VMAX)});
    if(mode==='walk'&&now>until){mode='brake'; target=0}
    else if(mode==='brake'&&v<VMAX*.06){mode='rest'; v=0; pose(Math.random()<.5?'sit':'stand'); until=now+R(2800,5000); look=now+R(700,1200)}
    else if(mode==='rest'){if(now>look){let n; do n=String(Math.random()*3|0); while(n===el.dataset.look); el.dataset.look=n; look=now+R(900,1800)} if(now>until){el.dataset.look='0'; mode='rise'; until=now+550}}
    else if(mode==='rise'&&now>until){pose('walk'); mode='walk'; target=VMAX; until=now+R(5000,11000)}
    const[x,y,r]=pos(d); el.style.transform=`translate(${x-19}px,${y-29}px) rotate(${r}deg)`; if(el.isConnected)requestAnimationFrame(step)})(last)} // stops once removed (background switched)
function stars(f){
  const R=(a,b)=>a+Math.random()*(b-a), TINT=['#fff','#fff','#dfe8ff','#ffe6f4','#f6e6ff'];
  for(let i=0;i<90;i++){const s=document.createElement('i'), z=R(1,1.8); s.className='star';
    Object.assign(s.style,{left:R(0,100)+'%',top:R(0,100)+'%',width:z+'px',height:z+'px',background:TINT[i%TINT.length]}); f.appendChild(s);
    if(still)continue;
    (function tw(){const lo=R(.05,.3); s.animate([{opacity:lo},{opacity:R(.6,1),offset:R(.3,.7)},{opacity:lo}],{duration:R(900,4500),delay:R(0,3000),easing:'ease-in-out'}).onfinish=()=>{if(s.isConnected)tw()}})()}} // stops once removed (background switched)
function bubble(t,e){
  const r=t.getBoundingClientRect(), A={left:-scrollX,top:-scrollY}, W=t.offsetWidth, H=t.offsetHeight, k=W/r.width; // k undoes the phone's on-screen shrink
  const px=e&&e.clientX?(e.clientX-r.left)*k:W/2, py=e&&e.clientY?(e.clientY-r.top)*k:H/2;
  const far=Math.max(...[[0,0],[W,0],[0,H],[W,H]].map(([x,y])=>Math.hypot(x-px,y-py))), half=Math.hypot(W,H)/2;
  const box=document.createElement('div'); box.className='bub';
  Object.assign(box.style,{left:(r.left-A.left)*k+'px',top:(r.top-A.top)*k+'px',width:W+'px',height:H+'px'});
  const cols=[...document.querySelectorAll('#mmGrid .mm-tile')].map(x=>x.style.getPropertyValue('--pk-neon')).filter(Boolean); box.style.setProperty('--pc',cols[Math.floor(Math.random()*cols.length)]); // any tile's colour, at random
  box.innerHTML='<div class="bub-clip"><i class="bub-ring"></i></div>'; document.body.appendChild(box); const ring=box.querySelector('.bub-ring');
  t.classList.add('bubbling','pk-busy');
  const swell=t.animate([{transform:'none'},{transform:'scale(1.05,.95)',offset:.3},{transform:'scale(.99,1.07)',offset:.65},{transform:'scale(1.09)'}],{duration:320,easing:'ease-in-out',fill:'forwards'});
  const drop=(x0,y0,x1,y1,delay,inward)=>{const d=document.createElement('i'); d.className='drop'; box.appendChild(d);
    d.animate(inward?[{transform:`translate(${x0}px,${y0}px) scale(.4)`,opacity:0},{opacity:1,offset:.4},{transform:`translate(${x1}px,${y1}px) scale(1)`,opacity:0}]
                    :[{transform:`translate(${x0}px,${y0}px) scale(1.1)`,opacity:1},{transform:`translate(${x1}px,${y1+10}px) scale(.3)`,opacity:0}],
      {duration:inward?300:420,delay,easing:inward?'cubic-bezier(.5,0,.8,.6)':'cubic-bezier(.1,.7,.3,1)',fill:'both'}).onfinish=()=>d.remove()};
  const POP=320, RUP=190, BACK=760, GROW=260;
  for(let i=0;i<30;i++){const x=Math.random()*W, y=Math.random()*H, dx=x-px, dy=y-py, d=Math.hypot(dx,dy)||1, f=18+Math.random()*32;
    drop(x,y,x+dx/d*f,y+dy/d*f,POP+d/far*RUP,false);
    const a=Math.random()*6.28, g=25+Math.random()*30; drop(x+Math.cos(a)*g,y+Math.sin(a)*g,x,y,BACK-180+Math.random()*120,true)}
  const set=m=>{t.style.webkitMask=t.style.mask=m};
  const T0=performance.now(); let jelly=false;
  (function loop(now){const k=now-T0;
    if(k<POP){}
    else if(k<POP+RUP){const R=((k-POP)/RUP)**1.15*far; set(`radial-gradient(circle at ${px}px ${py}px,transparent ${R}px,#000 ${R+1}px)`);
      Object.assign(ring.style,{left:px-R+'px',top:py-R+'px',width:2*R+'px',height:2*R+'px',opacity:1})}
    else if(k<BACK){set('linear-gradient(transparent,transparent)'); ring.style.opacity=0}
    else if(k<BACK+GROW){if(!jelly){jelly=true; swell.cancel(); t.animate([{transform:'scale(.82)'},{transform:'scale(1.07)',offset:.45},{transform:'scale(.97)',offset:.75},{transform:'none'}],{duration:520,easing:'ease-out'})}
      const q=(k-BACK)/GROW, R=(1-(1-q)**3)*half; set(`radial-gradient(circle at 50% 50%,#000 ${R}px,transparent ${R+1}px)`)}
    else{set(''); t.style.removeProperty('mask'); t.style.removeProperty('-webkit-mask'); box.remove(); setTimeout(()=>t.classList.remove('bubbling','pk-busy'),520); return}
    requestAnimationFrame(loop)})(T0);
}
P.bubble=bubble;
// switch the moving parts: stop the old ones, start the new pack's (Carl's mock-ups)
P.startEffects=function(n){const fx=document.querySelector('.pk-fx'); if(!fx)return;
  fx._tok={}; fx.textContent=''; document.querySelectorAll('body>.bear').forEach(x=>x.remove());
  if(n==='nightsky')stars(fx);
  if(still)return;
  if(n==='aurora'){pen(fx); pen(fx)}
  if(n==='doodles')doodles(fx);
  if(n==='winter')bear(fx);
};

})(window);
