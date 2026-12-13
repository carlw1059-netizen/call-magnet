// Fake database for tests: answers per table, optional delays and failures. Never touches the real one.
window.LOG = []; window.FAKE = { delay: {}, schedError: false, clients: {}, sched: [] };
function fakeQuery(table) {
  var st = { table: table, op: 'select', eq: {} };
  var c = new Proxy({}, { get: function(t, k) {
    if (k === 'then') return function(res, rej) {
      LOG.push(st);
      var wait = (st.table === 'clients' && st.op === 'select' && FAKE.delay[st.eq.id]) || 0;
      return new Promise(function(r) { setTimeout(r, wait); }).then(function() {
        if (st.op !== 'select') return { data: [{ id: 'x' }], error: null };
        if (st.table === 'clients') return { data: st.eq.id ? FAKE.clients[st.eq.id] : (FAKE.list || []), error: null };
        if (st.table === 'client_schedules') return FAKE.schedError ? { data: null, error: { message: 'load failed' } } : { data: FAKE.sched, error: null };
        return { data: [], error: null };
      }).then(res, rej);
    };
    if (k === 'eq') return function(a, b) { st.eq[a] = b; return c; };
    if (k === 'update' || k === 'upsert' || k === 'insert' || k === 'delete') return function(o) { st.op = k; st.body = o; return c; };
    return function() { return c; };
  }});
  return c;
}
window.supabase = { createClient: function() { return { from: fakeQuery, storage: { from: function() { return fakeQuery('storage'); } },
  functions: { invoke: function() { return Promise.resolve({ data: {}, error: null }); } },
  auth: { getSession: function() { return new Promise(function() {}); }, onAuthStateChange: function() {} } }; } };
