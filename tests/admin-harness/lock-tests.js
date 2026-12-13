window.runLockTests = async function() {
  var sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  var mk = function(id, name) { return { id: id, business_name: name, middle_man_slug: id.toLowerCase(), middle_man_buttons: [] }; };
  FAKE.clients = { A: mk('A', 'Alpha Cafe'), B: mk('B', 'Bravo Bar') };
  var full = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(function(d) { return { day_of_week: d, is_active: true, line1_start: '09:00', line1_end: '17:00' }; });
  var state = function() { var b = document.getElementById('mmaScheduleSaveBtn'); return b ? (b.disabled ? 'LOCKED' : 'open') : 'no page'; };
  var saveWrites = async function() { LOG.length = 0; var b = document.getElementById('mmaScheduleSaveBtn'); b.click(); await sleep(400); return LOG.some(function(s) { return s.table === 'client_schedules' && s.op === 'upsert'; }); };
  var out = {};

  // 1. A fails to load its schedule, then open B (loads fine) → B must be open and save
  FAKE.sched = full; FAKE.schedError = true; showEditView('A'); await sleep(400);
  out['1a A failed load'] = state();
  FAKE.schedError = false; showManagerView(); showEditView('B'); await sleep(400);
  out['1b then B loads fine'] = state() + ', save works: ' + await saveWrites();

  // 2. Reopen A after the problem clears (same as reloading) → open and saves
  FAKE.schedError = true; showEditView('A'); await sleep(400);
  FAKE.schedError = false; showManagerView(); showEditView('A'); await sleep(400);
  out['2 A reopened after fix'] = state() + ', save works: ' + await saveWrites();

  // 3. New client with no schedule rows yet → open
  FAKE.sched = []; showEditView('B'); await sleep(400);
  out['3 client with no schedule yet'] = state() + ', save works: ' + await saveWrites();
  FAKE.sched = full;

  // 4. Slow A, go back to the list before it arrives → list stays, no stale page
  FAKE.delay = { A: 500 }; showEditView('A'); await sleep(50); showManagerView(); await sleep(800);
  out['4 back to list during slow load'] = document.getElementById('mmaClientList') ? 'list still showing' : 'list replaced!';

  // 5. Same client clicked twice fast → page still loads (not stuck on Loading)
  showEditView('A'); showEditView('A'); await sleep(900);
  out['5 same client clicked twice'] = state();

  // 6. Slow failing A, then fast good B → B open (A's failure must not lock B)
  FAKE.delay = { A: 500 }; FAKE.schedError = true; showEditView('A'); await sleep(30);
  FAKE.schedError = false; showManagerView(); showEditView('B'); await sleep(900);
  out['6 slow failing A then B'] = state() + ', page is for ' + (_editClientData && _editClientData.id);
  FAKE.delay = {};

  // 7. Normal save twice in a row → button comes back each time
  showEditView('A'); await sleep(400);
  var w1 = await saveWrites(); await sleep(100); var w2 = await saveWrites();
  out['7 two saves in a row'] = state() + ', both saved: ' + (w1 && w2);
  return JSON.stringify(out, null, 1);
};
