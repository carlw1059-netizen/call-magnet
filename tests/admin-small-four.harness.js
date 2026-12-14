// Four small admin fixes (14 Dec). Runs in the fake-database harness page. window.runSmallFourTests() returns a report.
window.runSmallFourTests = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var $ = function(id) { return document.getElementById(id); };
  var out = {};
  var t = async function(name, fn) { try { out[name] = (await fn()) ? 'PASS' : 'FAIL'; } catch (e) { out[name] = 'FAIL: ' + e.message; } };

  FAKE.clients = { A: { id: 'A', business_name: 'Four Cafe', middle_man_slug: 'four', social_enabled: false,
    middle_man_buttons: [{ id: 'book', label: 'Book', url: 'https://x.test/b', enabled: true, sparkles: false }], bio_buttons: [] } };
  FAKE.sched = [];
  showEditView('A'); await sleep(600);

  await t('F1 Save schedule says a real tick, not code text', async function() {
    $('mmaScheduleSaveBtn').click(); await sleep(400);
    var m = $('mmaScheduleMsg').textContent;
    return m.indexOf('✓ Saved') >= 0 && m.indexOf('&#') < 0;
  });
  await t('F2 Sparkles click updates the Phone preview straight away', async function() {
    var screen = $('mmaPreviewScreen');
    var before = screen.innerHTML.indexOf('✨') >= 0;
    document.querySelector('#mmaBtnBuilder .mma-btn-sparkles').click(); await sleep(60);
    return !before && screen.innerHTML.indexOf('✨') >= 0;
  });
  await t('F3 Remove photo shows after a first photo upload', function() {
    var b = $('mmaPhotoRemoveBtn');
    var hiddenAtStart = getComputedStyle(b).visibility === 'hidden';
    _ensureRemoveBtn('mmaPhotoRemoveBtn', 'Remove photo');
    var cs = getComputedStyle($('mmaPhotoRemoveBtn'));
    return hiddenAtStart && cs.visibility === 'visible' && cs.display !== 'none';
  });
  await t('F4 Social media switch: a double tap saves once', async function() {
    LOG.length = 0;
    $('mmaSocialToggleTrack').click(); $('mmaSocialToggleTrack').click(); await sleep(300);
    var saves = LOG.filter(function(x) { return x.op === 'update' && x.body && 'social_enabled' in x.body; });
    return saves.length === 1 && saves[0].body.social_enabled === true && $('mmaSocialToggleLabel').textContent === 'ON';
  });
  await t('F4b Social media switch still turns back OFF', async function() {
    LOG.length = 0; $('mmaSocialToggleTrack').click(); await sleep(300);
    var saves = LOG.filter(function(x) { return x.op === 'update' && x.body && 'social_enabled' in x.body; });
    return saves.length === 1 && saves[0].body.social_enabled === false && $('mmaSocialToggleLabel').textContent === 'OFF';
  });
  out.page_errors = (window.ERRS || []).length ? window.ERRS.join(' | ') : 'none';
  return out;
};
