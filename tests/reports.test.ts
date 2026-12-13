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
	assertEquals(digest.length, 5, digest.join("\n"));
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
