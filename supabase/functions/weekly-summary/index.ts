import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { getPreviousWeekRange } from "../_shared/weekly-utils.ts";
import { fetchActiveClients, ClientRow } from "../_shared/weekly-db.ts";
import {
	calcClientStats,
	buildWeeklyEmail,
	ClientStats,
} from "../_shared/weekly-email.ts";
import { renderEmailShell } from "../_shared/emailStyles.ts";
import { ui } from "../_shared/emailUi.ts";
import { getEmailParts } from "../_shared/emailCopy.ts";

const INTERNAL_SECRET = Deno.env.get("INTERNAL_SECRET");
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function countRest(table: string, filter: string): Promise<number> {
	try {
		const res = await fetch(
			`${SUPABASE_URL}/rest/v1/${table}?${filter}&select=id`,
			{
				headers: {
					apikey: SUPABASE_SERVICE_ROLE_KEY,
					Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
					Prefer: "count=exact",
					Range: "0-0",
				},
			},
		);
		if (!res.ok) return 0;
		const m = (res.headers.get("content-range") ?? "").match(/\/(\d+)$/);
		return m ? parseInt(m[1], 10) : 0;
	} catch {
		return 0;
	}
}

async function sendCarlSummary(): Promise<void> {
	if (!RESEND_API_KEY) {
		console.warn(
			"weekly-summary: RESEND_API_KEY missing — skipping carl summary",
		);
		return;
	}

	// C15: last week Monday to Sunday, Melbourne time (same as the client emails).
	const { weekStart, weekEnd } = getPreviousWeekRange();
	const inWeek = (col: string) =>
		`${col}=gte.${weekStart}&${col}=lte.${weekEnd}`;

	// C14: leave out demo and test clients.
	const fakeRes = await fetch(
		`${SUPABASE_URL}/rest/v1/clients?or=(is_demo_account.is.true,is_test_account.is.true)&select=id`,
		{
			headers: {
				apikey: SUPABASE_SERVICE_ROLE_KEY,
				Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
			},
		},
	);
	if (!fakeRes.ok)
		console.warn(
			`weekly-summary: demo/test client lookup failed (${fakeRes.status}) — counts may include them`,
		);
	const fakeIds = fakeRes.ok
		? ((await fakeRes.json()) as Array<{ id: string }>).map((r) => r.id)
		: [];
	const real = fakeIds.length ? `&client_id=not.in.(${fakeIds.join(",")})` : "";

	const [
		activeClients,
		missedCalls,
		smsSent,
		linkClicks,
		socialTaps,
		infopackClicks,
		socialsVisits,
		socialsTaps,
	] = await Promise.all([
		countRest(
			"clients",
			"account_status=eq.active&is_demo_account=eq.false&is_test_account=eq.false",
		),
		countRest("sms_events", `${inWeek("received_at")}${real}`),
		countRest(
			"sms_events",
			`${inWeek("received_at")}&twilio_message_sid=not.is.null${real}`,
		),
		countRest(
			"link_clicks",
			// C14: info pack has its own line below, so it is not counted here too.
			`${inWeek("clicked_at")}&or=(intent.is.null,and(intent.not.like.social_%25,intent.neq.infopack))&source=eq.phone${real}`,
		),
		countRest(
			"link_clicks",
			`${inWeek("clicked_at")}&intent=like.social_%25&source=eq.phone${real}`,
		),
		countRest(
			"link_clicks",
			`${inWeek("clicked_at")}&intent=eq.infopack&source=eq.phone${real}`,
		),
		// Socials stage 5: the Socials page (cm1.au/s/<name>), counted apart
		countRest(
			"link_clicks",
			`${inWeek("clicked_at")}&intent=is.null&source=eq.socials${real}`,
		),
		countRest(
			"link_clicks",
			`${inWeek("clicked_at")}&intent=not.is.null&source=eq.socials${real}`,
		),
	]);

	const fmt = (d: Date) =>
		d.toLocaleDateString("en-AU", {
			timeZone: "Australia/Melbourne",
			day: "numeric",
			month: "short",
			year: "numeric",
		});
	const dateRange = `${fmt(new Date(weekStart))} – ${fmt(new Date(weekEnd))}`;

	const dCopy = await getEmailParts("weekly_digest", { DATE_RANGE: dateRange });
	const digestHtml = renderEmailShell(
		dCopy.top +
			ui.panel(
				ui.rows([
					["Active clients", activeClients],
					["Missed calls caught", missedCalls],
					["SMS sent", smsSent],
					["Link clicks", linkClicks],
					["Social taps", socialTaps],
					["Info Pack clicks", infopackClicks],
					["Socials page visits", socialsVisits],
					["Socials page taps", socialsTaps],
				]),
			) +
			dCopy.footnoteHtml,
		dCopy.preheader,
	);
	const res = await fetch("https://api.resend.com/emails", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${RESEND_API_KEY}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			from: "CallMagnet Alerts <alerts@callmagnet.com.au>",
			to: "hello@callmagnet.com.au",
			subject: dCopy.subject,
			html: digestHtml,
			text: [
				`CallMagnet Weekly — ${dateRange}`,
				"",
				`Active clients:      ${activeClients}`,
				`Missed calls caught: ${missedCalls}`,
				`SMS sent:            ${smsSent}`,
				`Link clicks:         ${linkClicks}`,
				`Social taps:         ${socialTaps}`,
				`Info Pack clicks:    ${infopackClicks}`,
				`Socials page visits: ${socialsVisits}`,
				`Socials page taps:   ${socialsTaps}`,
			].join("\n"),
		}),
	});
	if (!res.ok) {
		console.error(
			`weekly-summary: carl summary email failed: ${res.status} ${await res.text()}`,
		);
	} else {
		console.log(
			`weekly-summary: carl summary sent (${dateRange}) — clients=${activeClients} calls=${missedCalls} sms=${smsSent} clicks=${linkClicks} social=${socialTaps} infopack=${infopackClicks}`,
		);
	}
}

async function sendWeeklySummaries(): Promise<{
	sent: number;
	skipped: number;
	failed: number;
}> {
	const { weekStart, weekEnd, monLabel, sunLabel } = getPreviousWeekRange();
	const clients = await fetchActiveClients();
	if (clients.length === 0) {
		console.error(
			"weekly-summary: fetchActiveClients returned 0 clients — possible DB error",
		);
		fetch(`${SUPABASE_URL}/functions/v1/send-pushover-alert`, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"X-Internal-Secret": INTERNAL_SECRET ?? "",
			},
			body: JSON.stringify({
				title: "⚠️ Weekly Summary — 0 clients",
				message:
					"fetchActiveClients returned an empty array. Possible DB error — no emails were sent.",
			}),
		}).catch(() => {});
		throw new Error("fetchActiveClients returned 0 clients");
	}
	let sent = 0,
		skipped = 0,
		failed = 0;
	for (const client of clients) {
		if (!client.email) {
			skipped++;
			continue;
		}
		try {
			const stats = await calcClientStats(client, weekStart, weekEnd);
			const mail = await buildWeeklyEmail(client, stats, monLabel, sunLabel);
			const res = await fetch("https://api.resend.com/emails", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${RESEND_API_KEY}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					from: "CallMagnet <hello@callmagnet.com.au>",
					to: [client.email],
					subject: mail.subject,
					html: mail.html,
				}),
			});
			if (!res.ok) {
				console.error(
					`weekly-summary: failed for ${client.id}: ${res.status} ${await res.text()}`,
				);
				failed++;
			} else {
				console.log(`weekly-summary: sent to ${client.id}`);
				sent++;
			}
		} catch (err) {
			console.error(
				`weekly-summary: error for ${client.id}: ${err instanceof Error ? err.message : String(err)}`,
			);
			failed++;
		}
	}
	return { sent, skipped, failed };
}

Deno.serve(async (req) => {
	const url = new URL(req.url);
	if (url.searchParams.get("warmup") === "1")
		return json(200, { warmup: "ok" });
	if (url.searchParams.get("test") === "1") {
		const { monLabel, sunLabel, weekStart, weekEnd } = getPreviousWeekRange();
		const testClient: ClientRow = {
			id: "test",
			business_name: "Test Business",
			email: "hello@callmagnet.com.au",
			sms_included: 500,
			reset_date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
			last_renewal_date: new Date(
				Date.now() - 16 * 24 * 60 * 60 * 1000,
			).toISOString(),
		};
		const testStats: ClientStats = {
			smsSent: 47,
			optOuts: 0,
			linkClicks: 23,
			bookingsLogged: 8,
			conversionRate: "48.9%",
			daysUntilRenewal: 14,
			overage: 0,
			buttonClicks: [],
			heatmapData: [],
			socialTaps: [
				{ platform: "Instagram", count: 14 },
				{ platform: "Facebook", count: 6 },
				{ platform: "TikTok", count: 3 },
			],
			socialsVisits: 0,
			socialsButtonClicks: [],
		};
		const mail = await buildWeeklyEmail(
			testClient,
			testStats,
			monLabel,
			sunLabel,
		);
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${RESEND_API_KEY}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from: "CallMagnet Alerts <alerts@callmagnet.com.au>",
				to: ["hello@callmagnet.com.au"],
				subject: `${mail.subject} — TEST`,
				html: mail.html,
			}),
		});
		if (!res.ok) return json(500, await res.json());
		await sendCarlSummary();
		return json(200, await res.json());
	}
	if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
	if (!INTERNAL_SECRET) return json(500, { error: "config_error" });
	if (req.headers.get("X-Internal-Secret") !== INTERNAL_SECRET)
		return json(401, { error: "unauthorized" });
	if (!RESEND_API_KEY) return json(500, { error: "config_error" });
	try {
		const { weekStart } = getPreviousWeekRange();
		const [result] = await Promise.all([
			sendWeeklySummaries(),
			sendCarlSummary(),
		]);
		console.log(`weekly-summary complete: ${JSON.stringify(result)}`);
		const periodWeek = new Date(weekStart).toLocaleDateString("en-CA", {
			timeZone: "Australia/Melbourne",
		});
		const insertRes = await fetch(`${SUPABASE_URL}/rest/v1/weekly_summaries`, {
			method: "POST",
			headers: {
				apikey: SUPABASE_SERVICE_ROLE_KEY,
				Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
				"Content-Type": "application/json",
				Prefer: "resolution=merge-duplicates",
			},
			body: JSON.stringify({ period_week: periodWeek, status: "sent" }),
		});
		if (!insertRes.ok) {
			const detail = await insertRes.text();
			console.error(
				`weekly-summary: weekly_summaries upsert failed: ${insertRes.status} ${detail}`,
			);
			return json(500, { error: "upsert_failed", detail });
		}
		return json(200, { ok: true, ...result });
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		console.error(`weekly-summary fatal: ${msg}`);
		return json(500, { error: "internal_error", detail: msg });
	}
});

function json(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}
