// Report numbers (audit section C, "Reports"). Uses fake data only: every
// network call is answered by a fake fetch, so nothing real is touched.
//
// Run: deno test -A --no-check tests/

import { assert, assertEquals } from "jsr:@std/assert@1";

Deno.env.set("SUPABASE_URL", "http://fake.test");
Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "fake-key");
Deno.env.set("INTERNAL_SECRET", "fake-secret");
Deno.env.set("RESEND_API_KEY", "fake-resend");

// ── Fake database ────────────────────────────────────────────────────────────
const calls: string[] = [];
const json = (body: unknown) =>
	new Response(JSON.stringify(body), {
		headers: { "content-type": "application/json", "content-range": "*/5" },
	});
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
	const url = decodeURIComponent(input instanceof Request ? input.url : String(input));
	calls.push(url);
	if (init?.method === "HEAD") {
		return new Response(null, { headers: { "content-range": "*/5" } });
	}
	if (url.includes("/clients?or=(is_demo_account")) {
		return json([{ id: "demo-1" }, { id: "test-2" }]);
	}
	// 1,005 button taps: the first page holds 1,000, the second 5.
	if (url.includes("/link_clicks") && url.includes("intent=not.is.null")) {
		const tap = { intent: "menu", hour_of_day: 9 };
		const second = url.includes("offset=1000");
		return json(Array(second ? 5 : 1000).fill(tap));
	}
	return json([]);
}) as typeof fetch;

const { calcClientStats } = await import(
	"../supabase/functions/_shared/weekly-email.ts"
);
const { melbourneDayStart, getPreviousWeekRange } = await import(
	"../supabase/functions/_shared/weekly-utils.ts"
);

const WEEK_START = "2026-11-30T13:00:00.000Z";
const WEEK_END = "2026-12-07T12:59:59.999Z";
const client = {
	id: "c1",
	business_name: "Fake Cafe",
	email: null,
	sms_included: 100,
	reset_date: null,
	last_renewal_date: null,
};

Deno.test("weekly email: 'people who opened your page' counts page visits only (C12)", async () => {
	calls.length = 0;
	await calcClientStats(client, WEEK_START, WEEK_END);
	const visits = calls.find((u) => u.includes("/link_clicks") && u.includes("select=id"));
	assert(visits, "no page-visit count was asked for");
	assert(visits.includes("intent=is.null"), visits);
	assert(!visits.includes("or=("), `taps still counted: ${visits}`);
});

Deno.test("weekly email: button section covers this week only (C13)", async () => {
	calls.length = 0;
	await calcClientStats(client, WEEK_START, WEEK_END);
	const btn = calls.find((u) => u.includes("intent=not.is.null"));
	assert(btn, "no button query");
	assert(btn.includes(`clicked_at=gte.${WEEK_START}`), btn);
	assert(btn.includes(`clicked_at=lte.${WEEK_END}`), btn);
});

Deno.test("weekly email: button taps do not stop at 1,000 (C6)", async () => {
	const stats = await calcClientStats(client, WEEK_START, WEEK_END);
	assertEquals(stats.buttonClicks[0].count, 1005);
});

Deno.test("daily summary windows start at Melbourne midnight (C15)", () => {
	// 23:30 on Sun 13 Dec in Melbourne (summer time, UTC+11).
	const now = new Date("2026-12-13T12:30:00Z");
	assertEquals(melbourneDayStart(0, now).toISOString(), "2026-12-12T13:00:00.000Z");
	// 6 days back from Mon 5 Oct crosses the daylight-saving switch (4 Oct).
	const oct = new Date("2026-10-05T12:30:00Z");
	assertEquals(melbourneDayStart(6, oct).toISOString(), "2026-09-28T14:00:00.000Z");
});

Deno.test("last week ends on Sunday night in Melbourne, not Monday (C15)", () => {
	const { weekEnd } = getPreviousWeekRange();
	const day = new Date(weekEnd).toLocaleDateString("en-AU", { timeZone: "Australia/Melbourne", weekday: "long" });
	assertEquals(day, "Sunday");
});

Deno.test("Carl's digest: info pack once, no demo/test clients, Melbourne week (C14, C15)", async () => {
	let handler: ((req: Request) => Promise<Response>) | undefined;
	const realServe = Deno.serve;
	// deno-lint-ignore no-explicit-any
	(Deno as any).serve = (h: (req: Request) => Promise<Response>) => { handler = h; };
	await import("../supabase/functions/weekly-summary/index.ts");
	// deno-lint-ignore no-explicit-any
	(Deno as any).serve = realServe;
	assert(handler, "weekly-summary did not start");

	calls.length = 0;
	await handler(new Request("http://fake.test/", {
		method: "POST",
		headers: { "X-Internal-Secret": "fake-secret" },
	}));
	// The digest's counts are the ones across all clients (no client_id=eq.).
	const digest = calls.filter((u) =>
		(u.includes("/sms_events?") || u.includes("/link_clicks?")) && !u.includes("client_id=eq.")
	);
	assertEquals(digest.length, 7, digest.join("\n")); // 5 Phone lines + 2 Socials lines (stage 5)
	for (const u of digest) {
		assert(u.includes("client_id=not.in.(demo-1,test-2)"), `demo/test included: ${u}`);
		assert(/=lte\./.test(u), `no week end: ${u}`);
	}
	const linkClicks = digest.find((u) => u.includes("intent.is.null"));
	assert(linkClicks?.includes("intent.neq.infopack"), `info pack counted twice: ${linkClicks}`);
});

// ── Dashboard (browser file): run its small helpers on fake data ────────────
const dash = await Deno.readTextFile(new URL("../assets/js/dashboard.js", import.meta.url));
const fnSrc = (name: string) => {
	const m = dash.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`));
	assert(m, `${name} not found in dashboard.js`);
	return m[0];
};

Deno.test("dashboard: month starts at Melbourne midnight, not the phone's clock (C9)", () => {
	// Phone clock says 2 Dec 01:00 UTC = 2 Dec 12:00 in Melbourne.
	const FIXED = Date.parse("2026-12-02T01:00:00Z");
	class FakeDate extends Date {
		// deno-lint-ignore no-explicit-any
		constructor(...a: any[]) { a.length ? super(...(a as [number])) : super(FIXED); }
	}
	const run = new Function("Date", fnSrc("melbourneStartOfMonthUtcIso") + "; return melbourneStartOfMonthUtcIso();");
	assertEquals(run(FakeDate), "2026-11-30T13:00:00.000Z");
});

Deno.test("dashboard: a button's count matches its exact ID only, tile and panel alike (C1, C2, C4)", () => {
	const filters: string[] = [];
	const q = new Proxy({}, {
		get: (_t, op: string) => (...args: unknown[]) => { filters.push(`${op}(${args.map(String).join(",")})`); return q; },
	});
	const sb = { from: (t: string) => { filters.push(`from(${t})`); return q; } };
	const run = new Function("sb", "currentClient", fnSrc("mmButtonQuery") + "; return mmButtonQuery;");
	const mmButtonQuery = run(sb, { id: "c1" });
	mmButtonQuery("id", {}, "facebook", true, "2026-12-01");
	assert(filters.includes("eq(intent,facebook)"), filters.join(" "));
	assert(!filters.some((f) => f.startsWith("eq(done")), "done requests left out");
	// Tile and panel both go through the one rule; label matching is gone.
	assertEquals(dash.match(/mmButtonQuery\(/g)?.length, 3); // definition + tile + panel
	assert(!dash.includes("includes(rawLabel"), "label-contains matching still present");
});

// ── Socials stage 5: Phone numbers count Phone rows only; Socials counted apart ──
Deno.test("weekly email: Phone numbers count Phone rows only (Socials stage 5)", async () => {
	calls.length = 0;
	await calcClientStats(client, WEEK_START, WEEK_END);
	const phone = calls.filter((u) => u.includes("/link_clicks") && u.includes("client_id=eq.c1") && !u.includes("source=eq.socials") && !u.includes("offset=1000"));
	assertEquals(phone.length, 3, phone.join("\n")); // page visits, buttons, social icons
	for (const u of phone) assert(u.includes("source=eq.phone"), `Phone count includes Socials: ${u}`);
});

Deno.test("weekly email: Socials visits and buttons counted apart (Socials stage 5)", async () => {
	calls.length = 0;
	const stats = await calcClientStats(client, WEEK_START, WEEK_END);
	const soc = calls.filter((u) => u.includes("/link_clicks") && u.includes("source=eq.socials"));
	assert(soc.some((u) => u.includes("intent=is.null")), "no Socials visit count");
	assert(soc.some((u) => u.includes("intent=not.is.null")), "no Socials button count");
	assertEquals(stats.socialsVisits, 5);
	assertEquals(stats.socialsButtonClicks[0].count, 1005);
});

Deno.test("weekly email: Socials panel only when there is Socials activity (Socials stage 5)", async () => {
	const { buildWeeklyEmailHtml } = await import("../supabase/functions/_shared/weekly-email.ts");
	const base = await calcClientStats(client, WEEK_START, WEEK_END);
	const none = await buildWeeklyEmailHtml(client, { ...base, socialsVisits: 0, socialsButtonClicks: [] }, "Mon", "Sun");
	assert(!none.includes("Socials"), "Phone-only client sees a Socials panel");
	const some = await buildWeeklyEmailHtml(client, { ...base, socialsVisits: 2, socialsButtonClicks: [{ intent: "menu", count: 3, peakHours: [] }] }, "Mon", "Sun");
	assert(some.includes("Your Socials page"), "Socials panel missing");
	assert(some.includes("People who opened your Socials page"), "Socials visits row missing");
});

Deno.test("Carl's digest: Phone lines count Phone only, Socials lines added (Socials stage 5)", async () => {
	// weekly-summary was started by the digest test above; run it again through a fresh import handle.
	let handler: ((req: Request) => Promise<Response>) | undefined;
	const realServe = Deno.serve;
	// deno-lint-ignore no-explicit-any
	(Deno as any).serve = (h: (req: Request) => Promise<Response>) => { handler = h; };
	await import("../supabase/functions/weekly-summary/index.ts?stage5");
	// deno-lint-ignore no-explicit-any
	(Deno as any).serve = realServe;
	assert(handler, "weekly-summary did not start");
	calls.length = 0;
	await handler(new Request("http://fake.test/", { method: "POST", headers: { "X-Internal-Secret": "fake-secret" } }));
	const clicks = calls.filter((u) => u.includes("/link_clicks?") && !u.includes("client_id=eq."));
	const phone = clicks.filter((u) => !u.includes("source=eq.socials"));
	assertEquals(phone.length, 3, phone.join("\n"));
	for (const u of phone) assert(u.includes("source=eq.phone"), `Phone digest line includes Socials: ${u}`);
	const soc = clicks.filter((u) => u.includes("source=eq.socials"));
	assertEquals(soc.length, 2, soc.join("\n")); // Socials visits + Socials button taps
	for (const u of soc) assert(u.includes("client_id=not.in.(demo-1,test-2)"), `demo/test included: ${u}`);
});

Deno.test("dashboard: Phone tiles count Phone rows, Socials tiles count Socials rows (Socials stage 5)", () => {
	const filters: string[] = [];
	const q = new Proxy({}, {
		get: (_t, op: string) => (...args: unknown[]) => { filters.push(`${op}(${args.map(String).join(",")})`); return q; },
	});
	const sb = { from: (t: string) => { filters.push(`from(${t})`); return q; } };
	const mmButtonQuery = new Function("sb", "currentClient", fnSrc("mmButtonQuery") + "; return mmButtonQuery;")(sb, { id: "c1" });
	mmButtonQuery("id", {}, "menu", true, "2026-12-01", "phone");
	assert(filters.includes("eq(source,phone)"), filters.join(" "));
	filters.length = 0;
	mmButtonQuery("*", {}, "change_cancel", false, "2026-12-01", "socials");
	assert(filters.includes("from(middle_man_form_submissions)") && filters.includes("eq(source,socials)"), filters.join(" "));
	// Page visits, today's taps, activity feed and the 90-day button bars stay Phone only.
	const phoneOnly = dash.match(/from\('link_clicks'\)[^\n]*/g) ?? [];
	for (const line of phoneOnly) {
		if (line.includes(".eq('source', source)") || line.includes("mm-dismiss") || line.trim() === "from('link_clicks')") continue; // tile rule / dismiss button / 90-day bars (checked below)
		assert(line.includes(".eq('source', 'phone')"), `not Phone-only: ${line}`);
	}
	assert(dash.includes("loadHeatmap") && /\.eq\('intent', b\.id\)\s*\n\s*\.eq\('source', 'phone'\)/.test(dash), "90-day button bars not Phone-only");
	assert(dash.includes("'bio_buttons'") && dash.includes("mmBioSection"), "no Socials tiles");
});

Deno.test("monthly report: Phone taps Phone only, Socials taps shown only when there are any (Socials stage 5)", async () => {
	const mig = await Deno.readTextFile(new URL("../supabase/migrations/20261213000002_reports_phone_only.sql", import.meta.url)).catch(() => "");
	assert(/create or replace view public\.v_tap_rate[\s\S]*where link_clicks\.source = 'phone'/i.test(mig), "v_tap_rate still counts Socials");
	assert(/create or replace view public\.v_suburb_benchmarks[\s\S]*link_clicks\.source = 'phone'/i.test(mig), "v_suburb_benchmarks still counts Socials");
	const mr = await Deno.readTextFile(new URL("../supabase/functions/monthly-report/index.ts", import.meta.url));
	assert(/\.eq\("source", "socials"\)/.test(mr), "monthly report does not count Socials");
	assert(/\.eq\("source", "socials"\)\s*\n\s*\.not\("intent", "is", null\)/.test(mr), "Socials taps tile also counts page visits");
	assert(/socials_count > 0/.test(mr), "Socials tile not hidden for Phone-only clients");
});

Deno.test("dashboard: 3 Phone taps + 2 Socials taps on a same-named button show as 3 and 2 (Socials stage 5)", async () => {
	const el = () => {
		const e: Record<string, unknown> = {
			style: { setProperty() {} }, children: [] as unknown[], textContent: "", innerHTML: "", className: "",
			classList: { add() {}, remove() {} },
			appendChild(c: unknown) { (e.children as unknown[]).push(c); }, insertAdjacentHTML() {}, addEventListener() {},
		};
		return e;
	};
	const els: Record<string, ReturnType<typeof el>> = { mmSection: el(), mmGrid: el(), mmBioSection: el(), mmBioGrid: el() };
	const document = { getElementById: (id: string) => els[id] ?? null, createElement: el };
	// Fake database: link_clicks for intent "menu" = 3 Phone rows, 2 Socials rows.
	const sb = {
		from: () => {
			const f: Record<string, string> = {};
			const q: Record<string, unknown> = {
				select: () => q, gte: () => q, eq: (k: string, v: string) => { f[k] = v; return q; },
				then: (ok: (r: unknown) => unknown) => ok({ count: f.source === "phone" ? 3 : f.source === "socials" ? 2 : 99, error: null }),
			};
			return q;
		},
	};
	const btn = { id: "menu", label: "Menu", url: "https://example.com" };
	const currentClient = { id: "c1", middle_man_enabled: true, middle_man_buttons: [btn], bio_buttons: [btn], bio_enabled: true };
	const src = ["melbourneStartOfMonthUtcIso", "mmMonthStart", "mmButtonQuery"].map(fnSrc).join("\n") + "\nasync " + fnSrc("loadMiddleManSection");
	const run = new Function("document", "sb", "currentClient", "console",
		`let mmLastCounts = {}, mmDataLoaded = false; const MM_NEON = ['#0ff'], MM_NEON_RGB = ['0,255,255'];
		 const mmClassifyLabel = () => 'x', mmLabelEmoji = () => '', _esc = (s) => s, openMmPanel = () => {}, loadHeatmap = async () => {};
		 ${src}; return loadMiddleManSection;`);
	const load = run(document, sb, currentClient, console);
	await load();
	await new Promise((r) => setTimeout(r, 20));
	const countOf = (grid: string) => {
		const tile = (els[grid].children as Array<{ children: Array<{ className: string; textContent: unknown }> }>)[0];
		return tile.children.find((c) => c.className === "mm-tile-count")?.textContent;
	};
	assertEquals(countOf("mmGrid"), 3, "Phone tile");
	assertEquals(countOf("mmBioGrid"), 2, "Socials tile");
});

Deno.test("dashboard: Socials tiles hidden when the Socials page is OFF (Socials switch)", async () => {
	const made: string[] = [];
	const el = (id = "") => ({ id, style: { setProperty() {} }, children: [] as unknown[], textContent: "", innerHTML: "", className: "",
		classList: { add() { made.push("visible:" + id); }, remove() {} }, appendChild() {}, insertAdjacentHTML() {}, addEventListener() {} });
	const els: Record<string, ReturnType<typeof el>> = { mmSection: el("mmSection"), mmGrid: el("mmGrid"), mmBioSection: el("mmBioSection"), mmBioGrid: el("mmBioGrid") };
	const document = { getElementById: (id: string) => els[id] ?? null, createElement: () => el() };
	const q: Record<string, unknown> = { select: () => q, gte: () => q, eq: () => q, then: (ok: (r: unknown) => unknown) => ok({ count: 1, error: null }) };
	const sb = { from: () => q };
	const btn = { id: "menu", label: "Menu", url: "https://example.com" };
	const currentClient = { id: "c1", middle_man_enabled: true, middle_man_buttons: [btn], bio_buttons: [btn], bio_enabled: false };
	const src = ["melbourneStartOfMonthUtcIso", "mmMonthStart", "mmButtonQuery"].map(fnSrc).join("\n") + "\nasync " + fnSrc("loadMiddleManSection");
	const load = new Function("document", "sb", "currentClient", "console",
		`let mmLastCounts = {}, mmDataLoaded = false; const MM_NEON = ['#0ff'], MM_NEON_RGB = ['0,255,255'];
		 const mmClassifyLabel = () => 'x', mmLabelEmoji = () => '', _esc = (s) => s, openMmPanel = () => {}, loadHeatmap = async () => {};
		 ${src}; return loadMiddleManSection;`)(document, sb, currentClient, console);
	await load();
	await new Promise((r) => setTimeout(r, 20));
	assert(made.includes("visible:mmSection"), "Phone tiles should still show");
	assert(!made.includes("visible:mmBioSection"), "Socials tiles shown while the Socials page is OFF");
});
