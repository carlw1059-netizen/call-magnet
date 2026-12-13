window.runTests = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var mkClient = function(id, name) { return { id: id, business_name: name, middle_man_slug: id.toLowerCase(), middle_man_buttons: [{ id: 'hello', label: 'Hello', enabled: true, animate: true }] }; };
  FAKE.clients = { A: mkClient('A', 'Alpha Cafe'), B: mkClient('B', 'Bravo Bar') };
  FAKE.sched = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(function(d) { return { client_id: 'A', day_of_week: d, is_active: true, line1_start: '09:00', line1_end: '17:00' }; });
  var out = {};

  // B6: add a new button, click its Glow once, save → should save Glow OFF
  showEditView('A'); await sleep(400);
  document.getElementById('mmaAddBtnBtn').click(); await sleep(200);
  var rows = document.querySelectorAll('#mmaBtnBuilder .mma-btn-row');
  var newRow = rows[rows.length - 1];
  newRow.querySelector('.mma-btn-label').value = 'New one';
  var startOn = newRow.querySelector('.mma-btn-pulse').classList.contains('mma-btn-pulse-on');
  newRow.querySelector('.mma-btn-pulse').click(); await sleep(50);
  document.getElementById('mmaSaveBtnsBtn').click(); await sleep(300);
  var saved = LOG.filter(function(s) { return s.op === 'update' && s.body.middle_man_buttons; }).pop();
  var nb = saved && saved.body.middle_man_buttons.find(function(b) { return b.label === 'New one'; });
  out.B6 = { newButtonStartsGlowOn: startOn, savedGlowAfterOneClick: nb ? nb.animate : 'not saved', PASS: !!nb && nb.animate === !startOn };

  // B7: open A (slow answer), go back, open B (fast answer) → only B may show
  LOG.length = 0; FAKE.delay = { A: 600 };
  showEditView('A'); await sleep(50);
  showManagerView(); showEditView('B'); await sleep(1000);
  var txt = (document.getElementById('mmaEditContent') || {}).innerText || '';
  out.B7 = { lookingAt: _editClientId, pageDataIsFor: _editClientData && _editClientData.id, showsAlpha: txt.indexOf('Alpha Cafe') >= 0 || !!document.querySelector('input[value="a"]'), PASS: _editClientData && _editClientData.id === 'B' };
  FAKE.delay = {};

  // B8: schedule fails to load → Save schedule must not write anything
  LOG.length = 0; FAKE.schedError = true;
  showEditView('A'); await sleep(400);
  var sBtn = document.getElementById('mmaScheduleSaveBtn');
  out.B8 = { saveButtonLocked: !!(sBtn && sBtn.disabled) };
  if (sBtn && !sBtn.disabled) { sBtn.click(); await sleep(400); }
  var writes = LOG.filter(function(s) { return s.table === 'client_schedules' && s.op === 'upsert'; });
  out.B8.scheduleRowsWritten = writes.length ? writes[0].body.length + ' days, active: ' + writes[0].body.filter(function(r){return r.is_active;}).length : 0;
  out.B8.message = (document.getElementById('mmaScheduleMsg') || {}).textContent;
  out.B8.PASS = writes.length === 0;
  FAKE.schedError = false;

  // B8 control: schedule loads fine → Save still works
  LOG.length = 0;
  showEditView('A'); await sleep(400);
  document.getElementById('mmaScheduleSaveBtn').click(); await sleep(400);
  out.B8_control_normal_save_works = LOG.some(function(s) { return s.table === 'client_schedules' && s.op === 'upsert'; });
  return JSON.stringify(out, null, 1);
};
