// Owner dashboard clean-up (Carl, 18 Dec): no missed call patterns, no message
// counter, no reset counter button, no build number; request tiles 2 across.
// Run: deno test -A --no-check tests/

import { assert, assertEquals } from "jsr:@std/assert@1";

const read = (p: string) => Deno.readTextFile(new URL(p, import.meta.url));
const html = await read("../index.html");
const dash = await read("../assets/js/dashboard.js");
const css = await read("../assets/css/dashboard.css");

Deno.test("dashboard page: the 4 removed things are gone", () => {
	for (const gone of ["heatmapSection", "Missed call patterns", "sms-counter-block", "Messages sent this month", "Reset counter", "resetModal", "buildStamp", "overageRow"])
		assert(!html.includes(gone), `index.html still has ${gone}`);
	for (const gone of ["loadHeatmap", "toggleHeatmap", "updateSmsCounter", "renderOverageDisplay", "showResetModal", "confirmReset", "reset_client_counter"])
		assert(!dash.includes(gone), `dashboard.js still has ${gone}`);
});

Deno.test("dashboard page: kept things stay", () => {
	assert(html.includes("Pull every customer back."), "tagline removed");
	assert(dash.includes("function melbourneStartOfMonthUtcIso"), "month start helper removed");
	assert(dash.includes("currentClient.reset_date"), "reset date no longer respected");
	const build = html.match(/var BUILD='([^']+)'/)?.[1];
	assert(build && build !== "20261128a", "auto-update BUILD not bumped");
	assertEquals(JSON.parse(Deno.readTextFileSync(new URL("../version.json", import.meta.url))).build, build, "version.json and BUILD differ");
});

Deno.test("request tiles are 2 across at every width", () => {
	const grids = [...css.matchAll(/\.mm-grid\s*\{[^}]*grid-template-columns:\s*([^;]+);/g)].map((m) => m[1].trim());
	assert(grids.length > 0, ".mm-grid has no columns");
	for (const g of grids) assertEquals(g, "1fr 1fr", ".mm-grid not 2 across");
});

Deno.test("loadStats still fills the numbers and loads the activity feed", async () => {
	const m = dash.match(/async function loadStats\(\) \{[\s\S]*?\n\}/);
	assert(m, "loadStats not found");
	const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((x) => x[1]));
	const els: Record<string, { textContent: string; innerHTML: string; style: Record<string, string> }> = {};
	// Only elements that really are on the page exist; anything else is null, like a browser.
	const document = { getElementById: (id: string) => ids.has(id) ? (els[id] ??= { textContent: "", innerHTML: "", style: {} }) : null };
	const tables: string[] = [];
	const q = (table: string) => {
		const c: Record<string, unknown> = {
			select: () => c, eq: () => c, gte: () => c, lte: () => c, is: () => c,
			single: async () => ({ data: { id: "c1", avg_job_value: 100, middle_man_enabled: false } }),
			then: (ok: (r: unknown) => unknown) => ok({ count: table === "link_clicks" ? 4 : 2, error: null }),
		};
		return c;
	};
	const sb = { from: (t: string) => { tables.push(t); return q(t); } };
	let activityLoaded = false;
	const run = new Function("document", "sb", "console", "done",
		`let statsRequestId = 0, currentClient = { id: 'c1' }, currentMode = 'week', currentOffset = 0, mmRefreshInterval = null;
		 const getPeriodBounds = () => ({ start: new Date('2026-12-01'), end: new Date('2026-12-08'), label: 'This week' });
		 const melbourneStartOfMonthUtcIso = () => '2026-11-30T13:00:00Z', melbourneStartOfTodayUtcIso = () => '2026-12-07T13:00:00Z';
		 const loadActivity = async () => done();
		 ${m[0]}; return loadStats;`);
	await run(document, sb, console, () => { activityLoaded = true; })();
	assertEquals(els.smsCount.textContent, 2 as unknown as string, "SMS sent");
	assertEquals(els.clickCount.textContent, 4 as unknown as string, "link clicks");
	assert(activityLoaded, "activity feed did not load");
	assertEquals(tables.filter((t) => t === "sms_events").length, 1, "expected 1 sms_events query (period count only; monthly counter removed)");
});
