// Same Phone steps on old and new code; returns fingerprints to compare.
window.phoneFingerprint = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var h = function(s) { var x = 0; for (var i = 0; i < s.length; i++) x = (x * 31 + s.charCodeAt(i)) | 0; return x; };
  FAKE.sched = [];
  FAKE.clients = { P: { id: 'P', business_name: 'Phone Pub', middle_man_slug: 'pub', middle_man_background_url: 'https://x.test/bg.jpg', middle_man_background_type: 'image',
    middle_man_buttons: [{ id: 'book', label: 'Book', color: '#00ff00', enabled: true, animate: true, sparkles: true, push_title: 'T', push_message: 'M', notify_staff_ids: [] }, { id: 'late', label: 'Running late', enabled: true, animate: false, bg: 'solid' }] } };
  showEditView('P'); await sleep(500);
  var clean = function(el) { return el ? el.innerHTML.replace(/\?v=\d+/g, '') : 'missing'; };
  var o = { open_phone_panel: h(clean(document.getElementById('panel-phone'))), open_alerts: h(clean(document.getElementById('mmaNotifBuilder'))), open_preview: h(clean(document.getElementById('mmaPreviewScreen'))) };
  document.getElementById('mmaAddBtnBtn').click(); await sleep(150);
  var rows = document.querySelectorAll('#mmaBtnBuilder .mma-btn-row'); var r = rows[2];
  r.querySelector('.mma-btn-label').value = 'Gift card'; r.querySelector('.mma-btn-label').dispatchEvent(new Event('input', { bubbles: true }));
  r.querySelector('.mma-btn-pulse').click(); r.querySelector('.mma-btn-sparkles').click();
  rows[1].querySelector('.mma-btn-remove').click(); await sleep(100);
  document.querySelectorAll('#mmaNotifBuilder .mma-notif-row')[1].querySelector('.mma-notif-title').value = 'GT';
  LOG.length = 0; document.getElementById('mmaSaveBtnsBtn').click(); await sleep(300);
  var s = LOG.filter(function(x) { return x.op === 'update'; }).pop();
  o.after_edits_tabs = document.getElementById('mmaBtnTabs').textContent;
  o.after_edits_preview = h(clean(document.getElementById('mmaPreviewScreen')));
  o.saved = s ? JSON.stringify(s.body) : 'nothing saved';
  LOG.length = 0; document.getElementById('mmaSaveNotifsBtn').click(); await sleep(300);
  var n = LOG.filter(function(x) { return x.op === 'update'; }).pop();
  o.notif_save_same = n ? JSON.stringify(n.body) === o.saved : 'nothing saved';
  o.errors = (window.ERRS || []).join('|') || 'none';
  return JSON.stringify(o, null, 1);
};
