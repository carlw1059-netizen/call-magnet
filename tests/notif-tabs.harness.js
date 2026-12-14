// Phone Notification Messages as tabs (14 Dec). Runs in the fake-database admin page (fake.js).
// window.runNotifTabTests() returns a report. Old admin code: tab checks fail. New: all pass.
window.runNotifTabTests = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var $ = function(id) { return document.getElementById(id); };
  var out = {};
  var t = async function(name, fn) { try { out[name] = (await fn()) ? 'PASS' : 'FAIL'; } catch (e) { out[name] = 'FAIL: ' + e.message; } };
  var labels = ['Book', 'Change', 'Function', 'Late', 'Lost', 'Whatsapp'];
  FAKE.clients = { A: { id: 'A', business_name: 'Six Cafe', middle_man_slug: 'six', bio_buttons: [],
    middle_man_buttons: labels.map(function(l, i) { return { id: 'b' + i, label: l, enabled: true, sort_order: i + 1, push_title: 'T' + i, push_message: 'M' + i }; }) } };
  FAKE.sched = [];
  showEditView('A'); await sleep(600);
  var rows = function() { return document.querySelectorAll('#mmaBtnBuilder .mma-btn-row'); };
  var boxes = function() { return Array.prototype.slice.call(document.querySelectorAll('#mmaNotifBuilder .mma-notif-row')); };
  var tabs = function() { return Array.prototype.slice.call((($('mmaNotifTabs') || {}).children) || []); };
  var tabNames = function() { return tabs().map(function(x) { return x.textContent; }); };
  var shownBoxes = function() { return boxes().filter(function(b) { return b.style.display !== 'none'; }); };
  var head = function(b) { return b.firstElementChild.textContent; };

  await t('N1 six buttons = six alert tabs named like the buttons, one box showing', function() {
    return tabNames().join(',') === labels.join(',') && boxes().length === 6 && shownBoxes().length === 1 && shownBoxes()[0] === boxes()[0];
  });
  await t('N2 clicking alert tab 3 shows box 3 only', async function() {
    tabs()[2].click(); await sleep(30);
    return shownBoxes().length === 1 && shownBoxes()[0] === boxes()[2] && head(boxes()[2]) === '3 — Function';
  });
  await t('N3 + on Customer Buttons adds an alert tab and opens it', async function() {
    $('mmaAddBtnBtn').click(); await sleep(200);
    return tabs().length === 7 && boxes().length === 7 && shownBoxes().length === 1 && shownBoxes()[0] === boxes()[6];
  });
  await t('N4 naming the new button renames its alert tab and box straight away', async function() {
    var inp = rows()[6].querySelector('.mma-btn-label'); inp.value = 'NEW'; inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(30);
    return tabs()[6].textContent === 'NEW' && head(boxes()[6]) === '7 — NEW';
  });
  await t('N5 deleting the 3rd button removes its alert tab; numbers stay 1 to 6; words stay with their button', async function() {
    rows()[2].querySelector('.mma-btn-remove').click(); await sleep(200);
    var heads = boxes().map(head);
    return tabs().length === 6 && tabNames().join(',') === 'Book,Change,Late,Lost,Whatsapp,NEW' &&
      heads.join('|') === '1 — Book|2 — Change|3 — Late|4 — Lost|5 — Whatsapp|6 — NEW' &&
      boxes()[2].querySelector('.mma-notif-title').value === 'T3' && shownBoxes().length === 1;
  });
  await t('N6 Save notifications still saves every button\'s words, hidden tabs too', async function() {
    boxes()[4].querySelector('.mma-notif-title').value = 'WA title';
    LOG.length = 0; $('mmaSaveNotifsBtn').click(); await sleep(300);
    var s = LOG.filter(function(x) { return x.op === 'update' && x.body && x.body.middle_man_buttons; }).pop();
    var b = s && s.body.middle_man_buttons;
    return !!b && b.length === 6 && b[0].push_title === 'T0' && b[2].push_title === 'T3' && b[4].push_title === 'WA title';
  });
  await t('N7 Test alert on the open tab sends that tab\'s words', async function() {
    tabs()[1].click(); await sleep(30);
    var sent = null, f0 = window.fetch, g0 = mmaSb.auth.getSession;
    mmaSb.auth.getSession = function() { return Promise.resolve({ data: { session: { access_token: 'fake' } } }); };
    window.fetch = function(u, o) { sent = JSON.parse(o.body); return Promise.resolve({ ok: true, json: function() { return Promise.resolve({ ok: true }); } }); };
    shownBoxes()[0].querySelector('.mma-test-push-btn').click(); await sleep(150);
    window.fetch = f0; mmaSb.auth.getSession = g0;
    return !!sent && sent.title === 'T1' && sent.message === 'M1';
  });
  await t('N8 at 20 buttons: 20 alert tabs, tab bar scrolls sideways, section is short', async function() {
    var a = window.alert; window.alert = function() {};
    for (var i = 0; i < 25; i++) $('mmaAddBtnBtn').click();
    await sleep(400); window.alert = a;
    var bar = $('mmaNotifTabs');
    return tabs().length === 20 && boxes().length === 20 && shownBoxes().length === 1 && bar.scrollWidth > bar.clientWidth &&
      getComputedStyle(bar).overflowX === 'auto' && $('mmaNotifBuilder').offsetHeight < 600;
  });
  await t('N9 Socials tab still has no alert tabs', function() { return !document.querySelector('#panel-socials .mma-notif-row') && !$('mmaBioNotifTabs'); });
  // ── Grey hints in empty alert boxes = the words the backend sends when a box is empty (14 Dec)
  FAKE.clients.H = { id: 'H', business_name: 'Hint Cafe', middle_man_slug: 'hint', bio_buttons: [], middle_man_buttons: [
    { id: 'booking', label: 'Book a table', url: 'https://x.test/book', enabled: true },
    { id: 'function_enquiry', label: 'Function enquiry', url: '', enabled: true },
    { id: 'late_arrival', label: 'Running late', url: '', enabled: true, push_title: 'Own title', push_message: 'Own msg' }] };
  showEditView('H'); await sleep(600);
  var ph = function(i) { var b = boxes()[i]; return [b.querySelector('.mma-notif-title').placeholder, b.querySelector('.mma-notif-msg').placeholder]; };
  await t('N10 empty link box hints the button name and "Someone tapped ... on your page"', function() {
    var p = ph(0); return p[0] === 'Book a table' && p[1] === 'Someone tapped "Book a table" on your page';
  });
  await t('N11 empty form box hints "A customer submitted ... on your page"', function() {
    var p = ph(1); return p[0] === 'Function enquiry' && p[1] === 'A customer submitted "Function enquiry" on your page';
  });
  await t('N12 a box with its own words still shows them', function() {
    var b = boxes()[2]; return b.querySelector('.mma-notif-title').value === 'Own title' && b.querySelector('.mma-notif-msg').value === 'Own msg';
  });
  await t('N13 renaming a button, or adding a link, updates its hint straight away', async function() {
    var r = rows()[1]; var inp = r.querySelector('.mma-btn-label'); inp.value = 'Party booking'; inp.dispatchEvent(new Event('input', { bubbles: true }));
    var u = r.querySelector('.mma-btn-url'); u.value = 'https://x.test/party'; u.dispatchEvent(new Event('input', { bubbles: true })); await sleep(30);
    var p = ph(1); return p[0] === 'Party booking' && p[1] === 'Someone tapped "Party booking" on your page';
  });
  await t('N14 + adds a box with a hint too', async function() {
    $('mmaAddBtnBtn').click(); await sleep(200);
    var inp = rows()[3].querySelector('.mma-btn-label'); inp.value = 'Gift cards'; inp.dispatchEvent(new Event('input', { bubbles: true })); await sleep(30);
    var p = ph(3); return p[0] === 'Gift cards' && p[1] === 'A customer submitted "Gift cards" on your page';
  });
  await t('N15 hints are never saved as words (empty boxes save empty)', async function() {
    LOG.length = 0; $('mmaSaveNotifsBtn').click(); await sleep(300);
    var s = LOG.filter(function(x) { return x.op === 'update' && x.body && x.body.middle_man_buttons; }).pop();
    var b = s && s.body.middle_man_buttons;
    return !!b && b[0].push_title === '' && b[0].push_message === '' && b[2].push_title === 'Own title';
  });
  out.page_errors = (window.ERRS || []).length ? window.ERRS.join(' | ') : 'none';
  return JSON.stringify(out, null, 1);
};
