// Socials stage 2 browser test. Runs in the fake-database harness page (fake.js): nothing reaches Supabase.
// window.runSocialsTests() returns a report. Old admin code: Socials checks fail. New: all pass.
window.runSocialsTests = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var $ = function(id) { return document.getElementById(id); };
  var out = {};
  var lastSave = function(field) { return LOG.filter(function(s) { return s.op === 'update' && s.body && s.body[field]; }).pop(); };
  var t = async function(name, fn) { try { out[name] = (await fn()) ? 'PASS' : 'FAIL'; } catch (e) { out[name] = 'FAIL: ' + e.message; } };

  FAKE.clients = {
    S: { id: 'S', business_name: 'Socials Cafe', middle_man_slug: 's-cafe',
      middle_man_buttons: [{ id: 'book', label: 'Book', enabled: true, animate: true, push_title: 'P title', push_message: 'P msg' }],
      bio_slug: 'scafe',
      bio_buttons: [{ id: 'menu', label: 'Menu', url: 'https://x.test/menu', color: '#ff0000', enabled: true, animate: false, sparkles: true, push_title: 'S title', push_message: 'S msg', push_notify: true, notify_staff_ids: [] }] },
    L: { id: 'L', business_name: 'Locked Demo', middle_man_slug: 'locked', is_demo_account: true, is_locked: true, middle_man_buttons: [], bio_buttons: [] }
  };
  FAKE.sched = [];
  showEditView('S'); await sleep(500);
  var bioRows = function() { return document.querySelectorAll('#mmaBioBtnBuilder .mma-btn-row'); };

  await t('01 saved Socials buttons show on open', function() {
    var r = bioRows()[0];
    return bioRows().length === 1 && r.querySelector('.mma-btn-label').value === 'Menu' && r.querySelector('.mma-btn-url').value === 'https://x.test/menu';
  });
  await t('02 saved Socials tab label shows', function() { return ($('mmaBioBtnTabs').textContent || '').indexOf('Menu') >= 0; });
  await t('03 saved Socials alert words show', function() {
    var n = document.querySelectorAll('#mmaBioNotifBuilder .mma-notif-row');
    return n.length === 1 && n[0].querySelector('.mma-notif-title').value === 'S title';
  });
  await t('04 + adds a Socials button and tab', async function() {
    $('mmaAddBioBtnBtn').click(); await sleep(150);
    return bioRows().length === 2 && $('mmaBioBtnTabs').children.length === 2 && document.querySelectorAll('#mmaBioNotifBuilder .mma-notif-row').length === 2;
  });
  await t('05 + does not add a Phone button', function() { return document.querySelectorAll('#mmaBtnBuilder .mma-btn-row').length === 1; });
  await t('06 typing a label renames the Socials tab', async function() {
    var inp = bioRows()[1].querySelector('.mma-btn-label');
    inp.value = 'Gigs'; inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(50);
    return $('mmaBioBtnTabs').children[1].textContent === 'Gigs';
  });
  await t('07 glow and sparkles toggle on a new Socials button', async function() {
    var r = bioRows()[1];
    var g0 = r.querySelector('.mma-btn-pulse').classList.contains('mma-btn-pulse-on');
    r.querySelector('.mma-btn-pulse').click(); r.querySelector('.mma-btn-sparkles').click(); await sleep(50);
    return r.querySelector('.mma-btn-pulse').classList.contains('mma-btn-pulse-on') === !g0 && r.querySelector('.mma-btn-sparkles').classList.contains('mma-btn-sparkles-on');
  });
  await t('08 Socials preview shows Socials buttons only', async function() {
    await sleep(50); var s = ($('mmaBioPreviewScreen') || {}).textContent || '';
    return s.indexOf('Menu') >= 0 && s.indexOf('Gigs') >= 0 && s.indexOf('Book') < 0;
  });
  await t('09 push switch off hides Notify Who on Socials', async function() {
    var cb = bioRows()[1].querySelector('.mma-btn-push-notify');
    cb.checked = false; cb.dispatchEvent(new Event('change', { bubbles: true })); await sleep(20);
    return bioRows()[1].querySelector('.mma-notify-panel').style.display === 'none';
  });
  await t('10 Save writes Socials buttons only', async function() {
    var aw = document.querySelectorAll('#mmaBioNotifBuilder .mma-notif-row')[1];
    aw.querySelector('.mma-notif-title').value = 'Gig title'; aw.querySelector('.mma-notif-msg').value = 'Gig msg';
    LOG.length = 0; $('mmaSaveBioBtnsBtn').click(); await sleep(300);
    var s = lastSave('bio_buttons'); if (!s || 'middle_man_buttons' in s.body) return false;
    var b = s.body.bio_buttons;
    return b.length === 2 && b[0].id === 'menu' && b[0].sparkles === true && b[0].animate === false && b[0].push_title === 'S title' &&
      b[1].label === 'Gigs' && b[1].push_notify === false && b[1].push_title === 'Gig title' && b[1].push_message === 'Gig msg' && b[1].sparkles === true &&
      ['id','label','sort_order','enabled','color','animate','sparkles','effect','bg','url','emoji','push_title','push_message','infopack_url','confirmation_message','push_notify','notify_staff_ids','fallback_staff_id'].every(function(k) { return k in b[1]; });
  });
  await t('11 Socials Save message shows on Socials', function() { var m = $('mmaBioBtnsMsg'); return m.style.display === 'inline' && m.textContent.indexOf('Saved') >= 0; });
  await t('12 Save notifications on Socials writes Socials only', async function() {
    LOG.length = 0; $('mmaSaveBioNotifsBtn').click(); await sleep(300);
    var s = lastSave('bio_buttons'); return !!s && !('middle_man_buttons' in s.body);
  });
  await t('13 Notify Who Save on a Socials button writes Socials only', async function() {
    var cb = bioRows()[0].querySelector('.mma-btn-push-notify'); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true }));
    var b = bioRows()[0].querySelector('.mma-notify-save'); b.style.display = '';
    LOG.length = 0; b.click(); await sleep(300);
    var s = lastSave('bio_buttons'); return !!s && !('middle_man_buttons' in s.body) && !lastSave('middle_man_buttons');
  });
  await t('14 x deletes a Socials button and its alert box', async function() {
    bioRows()[1].querySelector('.mma-btn-remove').click(); await sleep(100);
    return bioRows().length === 1 && document.querySelectorAll('#mmaBioNotifBuilder .mma-notif-row').length === 1 && $('mmaBioBtnTabs').children.length === 1;
  });
  await t('15 Phone Save writes Phone buttons only', async function() {
    LOG.length = 0; $('mmaSaveBtnsBtn').click(); await sleep(300);
    var s = lastSave('middle_man_buttons');
    return !!s && !('bio_buttons' in s.body) && s.body.middle_man_buttons.length === 1 && s.body.middle_man_buttons[0].push_title === 'P title';
  });
  await t('16 Phone alert box count unchanged by Socials', function() { return document.querySelectorAll('#mmaNotifBuilder .mma-notif-row').length === 1; });
  await t('17 Socials link label is cm1.au/s/', function() { return (($('panel-socials') || {}).textContent || '').indexOf('cm1.au/s/') >= 0; });
  await t('19 effect, background, colour, emoji save on a Socials button', async function() {
    var r = bioRows()[0];
    r.querySelector('.mma-btn-effect').value = 'shake'; r.querySelector('.mma-btn-bg').value = 'solid'; r.querySelector('.mma-btn-color').value = '#123456';
    r.querySelector('.mma-btn-emoji-pick').click(); await sleep(50);
    var em = document.querySelector('#mmaEmojiDropdown button'); var want = em && em.textContent; if (em) em.click(); await sleep(50);
    LOG.length = 0; $('mmaSaveBioBtnsBtn').click(); await sleep(300);
    var b = lastSave('bio_buttons').body.bio_buttons[0];
    return !!want && b.effect === 'shake' && b.bg === 'solid' && b.color === '#123456' && b.emoji === want;
  });
  await t('20 Notify Who chip on a Socials button saves that person', async function() {
    window._cmStaff = [{ id: 'st1', name: 'Sam', email: 'sam@x.test' }];
    var panel = bioRows()[0].querySelector('.mma-notify-panel'); setNotifySelection(panel, []);
    panel.querySelector('.notify-chip[data-staff-id="st1"]').click(); await sleep(50);
    LOG.length = 0; $('mmaSaveBioBtnsBtn').click(); await sleep(300);
    var ok = lastSave('bio_buttons').body.bio_buttons[0].notify_staff_ids.indexOf('st1') >= 0;
    window._cmStaff = []; return ok;
  });
  await t('21 Socials stops at 20 buttons', async function() {
    var a = window.alert; window.alert = function() {};
    for (var i = 0; i < 25; i++) $('mmaAddBioBtnBtn').click();
    await sleep(200); window.alert = a;
    var n = bioRows().length;
    while (bioRows().length > 1) bioRows()[bioRows().length - 1].querySelector('.mma-btn-remove').click();
    await sleep(100); return n === 20;
  });
  await t('22 save, reopen: Socials buttons come back as saved', async function() {
    LOG.length = 0; $('mmaSaveBioBtnsBtn').click(); await sleep(300);
    var saved = lastSave('bio_buttons').body.bio_buttons;
    FAKE.clients.S.bio_buttons = saved; showManagerView(); showEditView('S'); await sleep(500);
    var r = bioRows()[0];
    return bioRows().length === saved.length && r.querySelector('.mma-btn-label').value === saved[0].label &&
      r.querySelector('.mma-btn-effect').value === 'shake' && r.querySelector('.mma-btn-color').value === '#123456';
  });
  await t('23 Test alert on Socials sends the Socials words', async function() {
    var sent = null, f0 = window.fetch, g0 = mmaSb.auth.getSession;
    mmaSb.auth.getSession = function() { return Promise.resolve({ data: { session: { access_token: 'fake' } } }); };
    window.fetch = function(u, o) { sent = { url: u, body: JSON.parse(o.body) }; return Promise.resolve({ ok: true, json: function() { return Promise.resolve({ ok: true }); } }); };
    document.querySelector('#mmaBioNotifBuilder .mma-test-push-btn').click(); await sleep(150);
    window.fetch = f0; mmaSb.auth.getSession = g0;
    return !!sent && /test-push-notification/.test(sent.url) && sent.body.title === 'S title' && sent.body.message === 'S msg';
  });
  await t('25 logo change refreshes the Socials preview too', async function() {
    _editClientData.middle_man_logo_url = 'https://x.test/new-logo.png'; renderPreview(); await sleep(50);
    return ($('mmaBioPreviewScreen').innerHTML || '').indexOf('new-logo.png') >= 0;
  });
  await t('26 Socials and Phone alert emoji pickers have different ids', function() {
    var p = document.querySelector('#mmaNotifBuilder .mma-emoji-trigger'), b = document.querySelector('#mmaBioNotifBuilder .mma-emoji-trigger');
    return !!p && !!b && p.dataset.pickerId !== b.dataset.pickerId;
  });
  // Socials page switch (14 Dec): replaces the hand-typed Socials link box.
  await t('24 never turned on: switch OFF, no link, no typed link box', async function() {
    FAKE.clients.N = { id: 'N', business_name: 'No Link Yet', middle_man_slug: 'nolink', middle_man_buttons: [], bio_buttons: [], bio_enabled: false, bio_slug: null };
    showEditView('N'); await sleep(500);
    return $('mmaBioToggleLabel').textContent === 'OFF' && $('mmaBioSlugBox').textContent.indexOf('no link yet') >= 0 && !$('mmaBioSlugInput') && !$('mmaBioSlugSaveBtn');
  });
  await t('27 turn ON: saves ON, link = Phone name, locked, live link clickable', async function() {
    LOG.length = 0; $('mmaBioToggleTrack').click(); await sleep(200);
    var s = LOG.filter(function(x) { return x.op === 'update' && x.body && 'bio_enabled' in x.body; }).pop();
    var l = $('mmaBioLiveLink');
    return !!s && s.body.bio_enabled === true && !('bio_slug' in s.body) && $('mmaBioToggleLabel').textContent === 'ON'
      && $('mmaBioSlugBox').textContent === 'nolink' && $('mmaBioSlugLock').textContent.indexOf('locked') >= 0
      && l.tagName === 'A' && /cm1\.au\/s\/nolink$/.test(l.href);
  });
  await t('28 turn OFF: saves OFF, link kept and still locked', async function() {
    LOG.length = 0; $('mmaBioToggleTrack').click(); await sleep(200);
    var s = LOG.filter(function(x) { return x.op === 'update' && x.body && 'bio_enabled' in x.body; }).pop();
    return !!s && s.body.bio_enabled === false && $('mmaBioToggleLabel').textContent === 'OFF'
      && $('mmaBioSlugBox').textContent === 'nolink' && $('mmaBioSlugLock').textContent.indexOf('locked') >= 0;
  });
  await t('29 no Phone link: says set the Phone link first, saves nothing', async function() {
    FAKE.clients.Z = { id: 'Z', business_name: 'No Phone', middle_man_slug: null, middle_man_buttons: [], bio_buttons: [], bio_enabled: false, bio_slug: null };
    showEditView('Z'); await sleep(500);
    LOG.length = 0; $('mmaBioToggleTrack').click(); await sleep(200);
    return !LOG.some(function(x) { return x.op === 'update'; }) && $('mmaBioSlugMsg').textContent.indexOf('Set the Phone link first') >= 0 && $('mmaBioToggleLabel').textContent === 'OFF';
  });
  await t('30 database refuses: message shown, switch stays OFF', async function() {
    FAKE.clients.N.bio_enabled = false; FAKE.clients.N.bio_slug = null; showEditView('N'); await sleep(500);
    var f0 = mmaSb.from; mmaSb.from = function() { var c = { update: function() { return c; }, eq: function() { return Promise.resolve({ error: { code: 'P0001', message: 'Set the Phone link first' } }); } }; return c; };
    $('mmaBioToggleTrack').click(); await sleep(200); mmaSb.from = f0;
    return $('mmaBioSlugMsg').textContent.indexOf('Set the Phone link first') >= 0 && $('mmaBioToggleLabel').textContent === 'OFF';
  });
  await t('31 already-made link shows locked on open', async function() {
    showEditView('S'); await sleep(500);
    return $('mmaBioSlugBox').textContent === 'scafe' && $('mmaBioSlugLock').textContent.indexOf('locked') >= 0;
  });
  await t('32 Socials preview has no Phone video; Phone preview still has it', async function() {
    FAKE.clients.V = { id: 'V', business_name: 'Video Cafe', middle_man_slug: 'v-cafe', middle_man_buttons: [], bio_buttons: [],
      middle_man_background_url: 'https://x.test/phone.mp4', middle_man_background_type: 'video', middle_man_logo_url: 'https://x.test/logo.png' };
    showEditView('V'); await sleep(500);
    var phoneBg = document.querySelector('#mmaPreviewPhone .mma-preview-bg'), bioBg = document.querySelector('#mmaBioPreviewPhone .mma-preview-bg');
    return !!phoneBg && !bioBg && !!document.querySelector('#mmaBioPreviewScreen img');
  });
  await t('33 no Promo Text box, no promo save, promo never loaded', function() {
    return !$('mmaPromoInput') && !$('mmaPromoSaveBtn') && typeof window.savePromo === 'undefined'
      && String(loadClientForEdit).indexOf('promo') === -1 && document.body.textContent.indexOf('Promo Text') === -1;
  });
  await t('18 locked demo: Socials buttons cannot be edited', async function() {
    showEditView('L'); await sleep(500);
    return !!$('mmaAddBioBtnBtn') && !!$('mmaAddBioBtnBtn').closest('[inert]');
  });
  out.page_errors = (window.ERRS || []).length ? window.ERRS.join(' | ') : 'none';
  return JSON.stringify(out, null, 1);
};
