// Socials tab copy box test (14 Dec). Runs in the fake-database harness page. window.runBioCopyTests() returns a report.
window.runBioCopyTests = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var $ = function(id) { return document.getElementById(id); };
  var out = {};
  var t = async function(name, fn) { try { out[name] = (await fn()) ? 'PASS' : 'FAIL'; } catch (e) { out[name] = 'FAIL: ' + e.message; } };
  var shown = function(el) { return !!el && el.style.display !== 'none'; };

  FAKE.clients = {
    S: { id: 'S', business_name: 'Socials Cafe', middle_man_slug: 's-cafe', middle_man_buttons: [], bio_buttons: [], bio_enabled: true, bio_slug: 'scafe' },
    N: { id: 'N', business_name: 'No Link Yet', middle_man_slug: 'nolink', middle_man_buttons: [], bio_buttons: [], bio_enabled: false, bio_slug: null }
  };
  FAKE.sched = [];
  showEditView('S'); await sleep(500);

  await t('C1 full link in a read-only box', function() {
    var i = $('mmaBioCopyInput');
    return !!i && i.readOnly && i.value === 'https://cm1.au/s/scafe' && shown($('mmaBioCopyRow'));
  });
  await t('C6 copy box sits on the same line as the locked link', function() {
    return $('mmaBioCopyRow').parentElement === $('mmaBioSlugBox').parentElement && $('mmaBioCopyHint').parentElement === $('mmaBioSlugBox').parentElement;
  });
  await t('C2 tapping the box selects the whole link', async function() {
    var i = $('mmaBioCopyInput'); i.dispatchEvent(new Event('focus')); i.click(); await sleep(20);
    return i.selectionStart === 0 && i.selectionEnd === i.value.length;
  });
  await t('C3 Copy button copies the link and says Copied', async function() {
    var got = null, c0 = navigator.clipboard;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: function(s) { got = s; return Promise.resolve(); } } });
    $('mmaBioCopyBtn').click(); await sleep(50);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: c0 });
    return got === 'https://cm1.au/s/scafe' && $('mmaBioCopyBtn').textContent.indexOf('Copied') >= 0;
  });
  await t('C4 no link yet: box hidden, says turn the switch ON', async function() {
    showEditView('N'); await sleep(500);
    return !shown($('mmaBioCopyRow')) && ($('mmaBioCopyHint').textContent || '').indexOf('Turn the Socials switch ON to get your link') >= 0;
  });
  await t('C5 turning ON shows the box with the new link', async function() {
    $('mmaBioToggleTrack').click(); await sleep(200);
    return shown($('mmaBioCopyRow')) && $('mmaBioCopyInput').value === 'https://cm1.au/s/nolink' && !shown($('mmaBioCopyHint'));
  });
  out.page_errors = (window.ERRS || []).length ? window.ERRS.join(' | ') : 'none';
  return out;
};
