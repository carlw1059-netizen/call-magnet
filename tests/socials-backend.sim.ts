// Socials stage 3 backend test. Fake network and fake Supabase: nothing real is called.
// Run from the project folder:  deno run -A --no-check tests/socials-backend.sim.ts
// Old code (no Socials functions): fails. New code: all pass. Also re-runs the Phone tap function to prove it still behaves as Phone.
const FN = new URL("../supabase/functions/", import.meta.url).href;
const waits: Promise<unknown>[] = [];
// deno-lint-ignore no-explicit-any
(globalThis as any).EdgeRuntime = { waitUntil(p: Promise<unknown>) { waits.push(p); } };
let handler: ((r: Request) => Promise<Response>) | null = null;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: (r: Request) => Promise<Response>) => { handler = h; };

const PHONE_BUTTONS = [{ id: "book", label: "Book", url: "https://x.test/book", push_title: "PHONE TITLE", enabled: true }];
const BIO_BUTTONS = [
  { id: "menu", label: "Menu", url: "https://x.test/menu", push_title: "SOCIALS TITLE", push_message: "SOCIALS MSG", notify_staff_ids: ["st1"], enabled: true },
  { id: "change_cancel", label: "Change booking", push_title: "SOCIALS FORM", enabled: true },
];
const calls: { path: string; query: string; method: string; body: string }[] = [];
let failInserts = false; // when true, every database save answers 500 (tests the 'didn't send' reply)
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(input, init);
  const u = new URL(req.url); const body = req.body ? await req.text() : "";
  calls.push({ path: u.pathname, query: decodeURIComponent(u.search), method: req.method, body });
  const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
  if (u.pathname === "/rest/v1/clients" && req.method === "GET") {
    const q = decodeURIComponent(u.search);
    // ccafe is a cancelled client: the fake database only returns rows that match the account_status filter
    const m = q.match(/(?:bio_slug|middle_man_slug)=eq\.(scafe|pcafe|ccafe|ocafe)/);
    // ocafe has its Socials page switched OFF: only found when the lookup does not ask for bio_enabled=true
    const offOk = !(m && m[1] === "ocafe" && q.includes("bio_enabled=eq.true"));
    const status = m && m[1] === "ccafe" ? "cancelled" : "active";
    const statusOk = !/account_status=eq\./.test(q) || q.includes("account_status=eq." + status);
    const row = m && statusOk && offOk ? { id: "c1", business_name: "Test Biz", middle_man_buttons: PHONE_BUTTONS, bio_buttons: BIO_BUTTONS, account_status: status } : null;
    const single = (req.headers.get("accept") ?? "").includes("vnd.pgrst.object");
    if (single) return row ? j(row) : j({ code: "PGRST116", message: "no rows" }, 406);
    return j(row ? [row] : []);
  }
  if (u.pathname.startsWith("/rest/v1/")) return failInserts ? j({ message: "fake save failure" }, 500) : new Response(null, { status: 201 });
  return j({});
}) as typeof fetch;
for (const [k, v] of Object.entries({ SUPABASE_URL: "https://fake.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "fake", INTERNAL_SECRET: "s" })) Deno.env.set(k, v);

const load = async (name: string) => { handler = null; try { await import(FN + name + "/index.ts"); } catch (e) { return "missing: " + (e as Error).message.split("\n")[0]; } return handler; };
const run = async (h: (r: Request) => Promise<Response>, b: unknown) => {
  calls.length = 0; waits.length = 0;
  const r = await h(new Request("https://x/", { method: "POST", headers: { "content-type": "application/json", "user-agent": "Mozilla/5.0 (iPhone; Mobile)" }, body: JSON.stringify(b) }));
  await Promise.allSettled(waits); const text = await r.text(); return { status: r.status, text };
};
const lookup = () => calls.find((c) => c.path === "/rest/v1/clients")?.query ?? "";
const insertTo = (table: string) => { const c = calls.find((x) => x.path === "/rest/v1/" + table && x.method === "POST"); return c ? JSON.parse(c.body) : null; };
const alert = () => { const c = calls.find((x) => x.path.endsWith("/send-client-notification")); return c ? JSON.parse(c.body) : null; };
// Socials is reports only (14 Dec): no owner alert and no Pushover alert from any Socials recorder
const anyAlert = () => calls.filter((x) => /send-client-notification|send-pushover-alert|test-push-notification/.test(x.path)).map((x) => x.path);
let pass = 0, fail = 0; const out: Record<string, unknown> = {};
const check = (n: string, ok: boolean, d: unknown) => { out[(ok ? "PASS " : "FAIL ") + n] = d; ok ? pass++ : fail++; };
const one = (row: unknown) => (Array.isArray(row) ? row[0] : row) as Record<string, unknown> | null;

// ── log-bio-tap ──
const tap = await load("log-bio-tap");
if (typeof tap !== "function") check("01-05 log-bio-tap exists", false, tap);
else {
  await run(tap, { slug: "scafe", intent: "menu", customer_number: "+61400000000" });
  const ins = one(insertTo("link_clicks")); const a = alert();
  check("01 Socials tap looks up the Socials link and Socials buttons", /bio_slug=eq\.scafe/.test(lookup()) && /bio_buttons/.test(lookup()) && !/middle_man_slug/.test(lookup()), lookup());
  check("02 Socials tap saved, labelled socials", !!ins && ins.source === "socials" && ins.intent === "menu", ins);
  check("03 Socials tap sends no alert to anyone (button has alert words and Notify Who set)", !a && anyAlert().length === 0, anyAlert());
  await run(tap, { slug: "scafe", intent: "book" });
  check("04 a Phone-only button tapped on Socials is ignored", !insertTo("link_clicks") && !alert(), calls.map((c) => c.path));
  await run(tap, { slug: "nobody", intent: "menu" });
  check("05 unknown Socials link: nothing saved, still 200", !insertTo("link_clicks") && !alert(), calls.map((c) => c.path));
  await run(tap, { slug: "scafe", intent: "change_cancel" });
  check("06 form button tap: saved, no alert yet (same as Phone)", one(insertTo("link_clicks"))?.source === "socials" && !alert(), calls.map((c) => c.path));
  await run(tap, { slug: "ccafe", intent: "menu" });
  check("06b cancelled client's Socials link: nothing saved, no alert", !insertTo("link_clicks") && !alert(), calls.map((c) => c.path));
  await run(tap, { slug: "ocafe", intent: "menu" });
  check("06c Socials page OFF: tap not saved, no alert", /bio_enabled=eq\.true/.test(lookup()) && !insertTo("link_clicks") && !alert(), { lookup: lookup(), paths: calls.map((c) => c.path) });
}

// ── log-bio-click ──
const vis = await load("log-bio-click");
if (typeof vis !== "function") check("07-08 log-bio-click exists", false, vis);
else {
  await run(vis, { slug: "scafe" });
  const ins = one(insertTo("link_clicks"));
  check("07b Socials visit sends no alert", anyAlert().length === 0, anyAlert());
  check("07 Socials visit looks up the Socials link", /bio_slug=eq\.scafe/.test(lookup()) && !/middle_man_slug/.test(lookup()), lookup());
  check("08 Socials visit saved, labelled socials, cm1.au/s/ link", !!ins && ins.source === "socials" && ins.rebrand_id === "cm1.au/s/scafe", ins);
  await run(vis, { slug: "nobody" });
  check("09 unknown Socials link visit: nothing saved", !insertTo("link_clicks"), calls.map((c) => c.path));
  await run(vis, { slug: "ccafe" });
  check("09b cancelled client's Socials visit: nothing saved", !insertTo("link_clicks"), calls.map((c) => c.path));
  await run(vis, { slug: "ocafe" });
  check("09c Socials page OFF: visit not saved", /bio_enabled=eq\.true/.test(lookup()) && !insertTo("link_clicks"), lookup());
}

// ── submit-bio-form ──
const form = await load("submit-bio-form");
if (typeof form !== "function") check("10-12 submit-bio-form exists", false, form);
else {
  const r = await run(form, { slug: "scafe", form_type: "change_cancel", btn_id: "change_cancel", caller_name: "Sam", caller_phone: "0412 345 678" });
  const ins = one(insertTo("middle_man_form_submissions")); const a = alert();
  check("10 Socials form looks up the Socials link and Socials buttons", /bio_slug=eq\.scafe/.test(lookup()) && /bio_buttons/.test(lookup()) && !/middle_man_slug/.test(lookup()), lookup());
  check("11 Socials form saved, labelled socials", r.status === 200 && !!ins && ins.source === "socials" && ins.caller_name === "Sam", { status: r.status, ins });
  check("12 Socials form sends no alert to anyone", !a && anyAlert().length === 0, anyAlert());
  await run(form, { slug: "nobody", form_type: "change_cancel", caller_name: "Sam", caller_phone: "0412 345 678" });
  check("13 unknown Socials link form: nothing saved", !insertTo("middle_man_form_submissions"), calls.map((c) => c.path));
  await run(form, { slug: "ccafe", form_type: "change_cancel", caller_name: "Sam", caller_phone: "0412 345 678" });
  check("13b cancelled client's Socials form: nothing saved", !insertTo("middle_man_form_submissions"), calls.map((c) => c.path));
  await run(form, { slug: "ocafe", form_type: "change_cancel", btn_id: "change_cancel", caller_name: "Sam", caller_phone: "0400000000" });
  check("13d Socials page OFF: form not saved", /bio_enabled=eq\.true/.test(lookup()) && !insertTo("middle_man_form_submissions"), lookup());
  failInserts = true;
  const f = await run(form, { slug: "scafe", form_type: "change_cancel", btn_id: "change_cancel", caller_name: "Sam", caller_phone: "0412 345 678" });
  failInserts = false;
  check("13c save fails: customer is told it didn't send (same as Phone C36)", /save_failed/.test(f.text) && !alert(), f);
}

// ── Phone tap function still behaves as Phone ──
const ptap = await load("log-middle-man-tap");
if (typeof ptap === "function") {
  await run(ptap, { slug: "pcafe", intent: "book" });
  const ins = one(insertTo("link_clicks"));
  check("14 Phone tap still uses the Phone link and buttons, no label sent (database makes it phone)", /middle_man_slug=eq\.pcafe/.test(lookup()) && !!ins && !("source" in ins) && alert()?.context?.push_title === "PHONE TITLE", { lookup: lookup(), ins });
}

// ── Phone visit and form functions still behave as Phone ──
const pvis = await load("log-click");
if (typeof pvis === "function") {
  await run(pvis, { slug: "pcafe" });
  const ins = one(insertTo("link_clicks"));
  check("15 Phone visit still uses the Phone link, cm1.au/ link, no label sent", /middle_man_slug=eq\.pcafe/.test(lookup()) && !!ins && ins.rebrand_id === "cm1.au/pcafe" && !("source" in ins), { lookup: lookup(), ins });
}
const pform = await load("submit-middle-man-form");
if (typeof pform === "function") {
  await run(pform, { slug: "pcafe", form_type: "change_cancel", btn_id: "book", caller_name: "Sam", caller_phone: "0412 345 678" });
  const ins = one(insertTo("middle_man_form_submissions"));
  check("16 Phone form still uses the Phone link and buttons, no label sent", /middle_man_slug=eq\.pcafe/.test(lookup()) && /middle_man_buttons/.test(lookup()) && !!ins && !("source" in ins), { lookup: lookup(), ins });
}

console.log(JSON.stringify(out, null, 1));
console.log(fail ? `RESULT: FAIL (${fail} failed, ${pass} passed)` : `RESULT: PASS (all ${pass} passed)`);
Deno.exit(fail ? 1 : 0);
