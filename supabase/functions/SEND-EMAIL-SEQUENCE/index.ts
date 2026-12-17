// SEND-EMAIL-SEQUENCE: nightly cron that sends Day 14 + Day 30 onboarding
// emails to active clients. Idempotent via clients.emails_sent text array
// (rows are appended once per email type — never sent twice).
//
// Email rebrand (Session 4 D2): brand colours pulled from _shared/emailStyles.ts.
// Day 14 + Day 30 keep their distinctive layouts (big stat tower, accent-tinted
// cards, "View dashboard" CTA button); the run alert email uses the standard
// renderEmailShell.
//
// STATUS (Batch 5): deployed but NOT yet scheduled via pg_cron — this function
// is dead code until a dispatch migration is added. Guards (INTERNAL_SECRET +
// is_test_account) were added pre-emptively: the function is reachable via its
// URL by any Supabase-authenticated caller, so unguarded code would allow
// Day14/Day30 email blasts to all live clients on manual invocation.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { BRAND, escapeHtml, renderEmailShell } from "../_shared/emailStyles.ts";

const INTERNAL_SECRET = Deno.env.get("INTERNAL_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN_EMAIL = "car312@hotmail.com";

async function getDashboardUrl(email: string): Promise<string> {
	// hello@ is not a business login: plain login page, never an auto-login link.
	if ((email ?? "").toLowerCase() === "hello@callmagnet.com.au")
		return "https://app.callmagnet.com.au";
	const supa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
		auth: { autoRefreshToken: false, persistSession: false },
	});
	const { data, error } = await supa.auth.admin.generateLink({
		type: "magiclink",
		email,
		options: { redirectTo: "https://app.callmagnet.com.au/?source=email" },
	});
	if (error || !data?.properties?.action_link) {
		return "https://app.callmagnet.com.au/?source=email";
	}
	return data.properties.action_link;
}

Deno.serve(async (req) => {
	// Warmup — return before any DB or email work.
	if (new URL(req.url).searchParams.get("warmup") === "1") {
		return new Response(JSON.stringify({ warmup: "ok" }), {
			status: 200,
			headers: { "Content-Type": "application/json" },
		});
	}

	// Auth guard — only internal callers (pg_cron dispatcher) may trigger this.
	if (
		!INTERNAL_SECRET ||
		req.headers.get("X-Internal-Secret") !== INTERNAL_SECRET
	) {
		return new Response(JSON.stringify({ error: "unauthorized" }), {
			status: 401,
			headers: { "Content-Type": "application/json" },
		});
	}

	try {
		const supabaseUrl = Deno.env.get("SUPABASE_URL");
		const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
		const resendKey = Deno.env.get("RESEND_API_KEY");

		console.log(
			`RESEND_API_KEY present: ${!!resendKey}, length: ${resendKey?.length || 0}`,
		);

		if (!resendKey) {
			return new Response(JSON.stringify({ error: "RESEND_API_KEY missing" }), {
				status: 500,
				headers: { "Content-Type": "application/json" },
			});
		}

		const now = new Date();
		const clientsRes = await fetch(
			`${supabaseUrl}/rest/v1/clients?account_status=eq.active&is_test_account=eq.false&select=*`,
			{
				headers: {
					apikey: supabaseKey,
					Authorization: `Bearer ${supabaseKey}`,
				},
			},
		);
		const clients = await clientsRes.json();
		console.log(`Found ${clients.length} active clients`);

		for (const client of clients) {
			if (!client.email) continue;
			const emailsSent = client.emails_sent || [];
			const subStart = new Date(client.subscription_start || client.created_at);
			const daysSinceStart = Math.floor((now - subStart) / 86400000);
			console.log(
				`${client.business_name} — day ${daysSinceStart}, emails sent: ${JSON.stringify(emailsSent)}`,
			);

			// ── DAY 14 ──────────────────────────────────────────────────────────────
			if (daysSinceStart >= 14 && !emailsSent.includes("day14")) {
				const smsRes = await fetch(
					`${supabaseUrl}/rest/v1/sms_events?client_id=eq.${client.id}&select=id`,
					{
						headers: {
							apikey: supabaseKey,
							Authorization: `Bearer ${supabaseKey}`,
						},
					},
				);
				const smsEvents = await smsRes.json();
				const smsCount = smsEvents.length;

				const clickRes = await fetch(
					`${supabaseUrl}/rest/v1/link_clicks?client_id=eq.${client.id}&select=id`,
					{
						headers: {
							apikey: supabaseKey,
							Authorization: `Bearer ${supabaseKey}`,
						},
					},
				);
				const clicks = await clickRes.json();
				const clickCount = clicks.length;

				const avgJob = client.avg_job_value || 0;
				const recovered =
					clickCount > 0
						? Math.round(clickCount * avgJob * 0.7)
						: smsCount * avgJob * 0.3;

				console.log(`Sending day 14 email to ${client.email}`);
				const emailRes = await fetch("https://api.resend.com/emails", {
					method: "POST",
					headers: {
						Authorization: `Bearer ${resendKey}`,
						"Content-Type": "application/json",
					},
					body: JSON.stringify({
						from: "CallMagnet <hello@callmagnet.com.au>",
						to: client.email,
						subject: `Two weeks in, ${client.business_name}.`,
						text: `Two weeks in, ${client.business_name}.\n\nMissed calls caught: ${smsCount}\n${clickCount > 0 ? `Customers tapped your booking link: ${clickCount}\n` : ""}${recovered > 0 ? `Estimated revenue recovered: $${recovered}\n` : ""}\nWhen a missed caller books with you, tap "+ Log a booking" in your dashboard.\n\nView your dashboard: https://app.callmagnet.com.au\n\nQuestions? Reply or contact hello@callmagnet.com.au\n\nCallMagnet — callmagnet.com.au\n`,
						html: `<div style="font-family:${BRAND.fontStack};max-width:560px;margin:0 auto;background:${BRAND.cardBackground};color:${BRAND.primaryText};padding:40px 32px;border-radius:14px;border:1px solid ${BRAND.borderColor};">
              <div style="font-family:'DM Mono', ui-monospace, monospace;font-size:22px;letter-spacing:0.15em;color:${BRAND.accent};text-transform:uppercase;margin-bottom:32px;font-weight:700;">★ CallMagnet</div>
              <h1 style="font-size:28px;font-weight:700;color:${BRAND.primaryText};margin-bottom:8px;letter-spacing:-0.02em;">Two weeks in, ${client.business_name}.</h1>
              <p style="font-size:15px;color:${BRAND.secondaryText};margin-bottom:32px;">Here's what's been happening while you've been busy.</p>
              <div style="background:${BRAND.successBg};border:1px solid ${BRAND.accent};border-radius:8px;padding:24px;margin-bottom:32px;text-align:center;">
                <p style="font-family:'DM Mono', ui-monospace, monospace;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.accent};margin-bottom:20px;font-weight:700;">Two weeks</p>
                <p style="font-size:52px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">${smsCount}</p>
                <p style="font-size:14px;color:${BRAND.secondaryText};margin-bottom:${clickCount > 0 ? "24px" : "0"};">missed calls caught</p>
                ${
									clickCount > 0
										? `
                <p style="font-size:36px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">${clickCount}</p>
                <p style="font-size:14px;color:${BRAND.secondaryText};margin-bottom:${recovered > 0 ? "24px" : "0"};">customers tapped your booking link</p>`
										: ""
								}
                ${
									recovered > 0
										? `
                <p style="font-size:36px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">$${recovered.toLocaleString()}</p>
                <p style="font-size:14px;color:${BRAND.secondaryText};">estimated revenue recovered</p>`
										: ""
								}
              </div>
              <p style="font-size:15px;color:${BRAND.primaryText};line-height:1.7;margin-bottom:16px;">Every one of those callers tried to reach your business number and couldn't get through. Without CallMagnet — they would have called someone else.</p>
              <p style="font-size:15px;color:${BRAND.primaryText};line-height:1.7;margin-bottom:32px;">When a missed caller books with you — tap <strong>+ Log a booking</strong> in your dashboard. It keeps your revenue total accurate and shows you exactly what CallMagnet is recovering.</p>
              <a href="${await getDashboardUrl(client.email)}" style="display:inline-block;background:${BRAND.accent};color:#0E1419;padding:12px 24px;border-radius:10px;font-weight:700;text-decoration:none;font-size:14px;margin-bottom:32px;">View your dashboard →</a>
              <p style="font-size:13px;color:${BRAND.mutedText};margin-top:40px;">Questions? Reply to this email or contact hello@callmagnet.com.au</p>
            </div>`,
					}),
				});
				const emailData = await emailRes.json();
				console.log(`Day 14 Resend response: ${JSON.stringify(emailData)}`);

				await fetch(`${supabaseUrl}/rest/v1/clients?id=eq.${client.id}`, {
					method: "PATCH",
					headers: {
						apikey: supabaseKey,
						Authorization: `Bearer ${supabaseKey}`,
						"Content-Type": "application/json",
						Prefer: "return=minimal",
					},
					body: JSON.stringify({ emails_sent: [...emailsSent, "day14"] }),
				});
			}

			// ── DAY 30 ──────────────────────────────────────────────────────────────
			if (daysSinceStart >= 30 && !emailsSent.includes("day30")) {
				const smsRes = await fetch(
					`${supabaseUrl}/rest/v1/sms_events?client_id=eq.${client.id}&select=id`,
					{
						headers: {
							apikey: supabaseKey,
							Authorization: `Bearer ${supabaseKey}`,
						},
					},
				);
				const smsEvents = await smsRes.json();
				const clickRes = await fetch(
					`${supabaseUrl}/rest/v1/link_clicks?client_id=eq.${client.id}&select=id`,
					{
						headers: {
							apikey: supabaseKey,
							Authorization: `Bearer ${supabaseKey}`,
						},
					},
				);
				const clicks = await clickRes.json();
				const bookRes = await fetch(
					`${supabaseUrl}/rest/v1/bookings?client_id=eq.${client.id}&select=id`,
					{
						headers: {
							apikey: supabaseKey,
							Authorization: `Bearer ${supabaseKey}`,
						},
					},
				);
				const bookings = await bookRes.json();

				const smsCount = smsEvents.length;
				const clickCount = clicks.length;
				const bookCount = bookings.length;
				const avgJob = client.avg_job_value || 0;
				const convRate =
					clickCount > 0 && bookCount > 0 ? bookCount / clickCount : 0.7;
				const recovered =
					clickCount > 0
						? Math.round(clickCount * avgJob * convRate)
						: bookCount * avgJob;

				console.log(`Sending day 30 email to ${client.email}`);
				const emailRes = await fetch("https://api.resend.com/emails", {
					method: "POST",
					headers: {
						Authorization: `Bearer ${resendKey}`,
						"Content-Type": "application/json",
					},
					body: JSON.stringify({
						from: "CallMagnet <hello@callmagnet.com.au>",
						to: client.email,
						subject: `Your first month, ${client.business_name}.`,
						text: `Your first month, ${client.business_name}.\n\nMissed calls caught: ${smsCount}\nCustomers tapped your booking link: ${clickCount}\nBookings logged: ${bookCount}\n${recovered > 0 ? `Estimated revenue recovered: $${recovered}\n` : ""}\nThank you for being one of our first clients.\n\nView your dashboard: https://app.callmagnet.com.au\n\nCallMagnet — callmagnet.com.au\n`,
						html: `<div style="font-family:${BRAND.fontStack};max-width:560px;margin:0 auto;background:${BRAND.cardBackground};color:${BRAND.primaryText};padding:40px 32px;border-radius:14px;border:1px solid ${BRAND.borderColor};">
              <div style="font-family:'DM Mono', ui-monospace, monospace;font-size:22px;letter-spacing:0.15em;color:${BRAND.accent};text-transform:uppercase;margin-bottom:32px;font-weight:700;">★ CallMagnet</div>
              <h1 style="font-size:28px;font-weight:700;color:${BRAND.primaryText};margin-bottom:8px;letter-spacing:-0.02em;">Your first month, ${client.business_name}.</h1>
              <p style="font-size:15px;color:${BRAND.secondaryText};margin-bottom:32px;">One month of catching what you would have lost.</p>
              <div style="background:${BRAND.successBg};border:1px solid ${BRAND.accent};border-radius:8px;padding:24px;margin-bottom:32px;">
                <p style="font-family:'DM Mono', ui-monospace, monospace;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:${BRAND.accent};margin-bottom:20px;font-weight:700;">Month one</p>
                <div style="margin-bottom:${recovered > 0 ? "24px" : "0"};">
                  <p style="font-size:36px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">${smsCount}</p>
                  <p style="font-size:13px;color:${BRAND.secondaryText};margin-bottom:16px;">missed calls caught</p>
                  <p style="font-size:36px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">${clickCount}</p>
                  <p style="font-size:13px;color:${BRAND.secondaryText};margin-bottom:16px;">customers tapped your booking link</p>
                  <p style="font-size:36px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">${bookCount}</p>
                  <p style="font-size:13px;color:${BRAND.secondaryText};">bookings logged</p>
                </div>
                ${
									recovered > 0
										? `
                <div style="border-top:1px solid ${BRAND.borderColor};padding-top:20px;text-align:center;">
                  <p style="font-size:48px;font-weight:300;color:${BRAND.accent};letter-spacing:-0.02em;margin-bottom:4px;">$${recovered.toLocaleString()}</p>
                  <p style="font-size:14px;color:${BRAND.secondaryText};">estimated revenue recovered</p>
                </div>`
										: ""
								}
              </div>
              <p style="font-size:15px;color:${BRAND.primaryText};line-height:1.7;margin-bottom:16px;">Those are customers who called your business number, couldn't get through, and still booked — because CallMagnet sent them straight to your booking link before they moved on.</p>
              <p style="font-size:15px;color:${BRAND.primaryText};line-height:1.7;margin-bottom:32px;">At 3 recovered bookings a week at $80 each — CallMagnet pays for itself in the first week of every month. The other three weeks are yours.</p>
              <a href="${await getDashboardUrl(client.email)}" style="display:inline-block;background:${BRAND.accent};color:#0E1419;padding:12px 24px;border-radius:10px;font-weight:700;text-decoration:none;font-size:14px;margin-bottom:32px;">View your dashboard →</a>
              <p style="font-size:13px;color:${BRAND.mutedText};margin-top:8px;">Thank you for being one of our first clients.</p>
              <p style="font-size:13px;color:${BRAND.mutedText};">We will never sell your data. Ever.</p>
            </div>`,
					}),
				});
				const emailData = await emailRes.json();
				console.log(`Day 30 Resend response: ${JSON.stringify(emailData)}`);

				await fetch(`${supabaseUrl}/rest/v1/clients?id=eq.${client.id}`, {
					method: "PATCH",
					headers: {
						apikey: supabaseKey,
						Authorization: `Bearer ${supabaseKey}`,
						"Content-Type": "application/json",
						Prefer: "return=minimal",
					},
					body: JSON.stringify({ emails_sent: [...emailsSent, "day30"] }),
				});
			}
		}

		return new Response(JSON.stringify({ success: true }), {
			headers: { "Content-Type": "application/json" },
		});
	} catch (error) {
		console.log(`Error: ${error.message}`);

		const alertContent = `
      <h1 style="font-size:22px;font-weight:700;color:${BRAND.primaryText};margin:0 0 4px;letter-spacing:-0.01em;">⚠️ send-email-sequence failed</h1>
      <p style="font-size:14px;color:${BRAND.secondaryText};margin:0 0 16px;">A nightly run errored before completing.</p>
      <p style="font-size:13px;color:${BRAND.primaryText};margin:0 0 8px;"><strong>Function:</strong> send-email-sequence</p>
      <p style="font-size:13px;color:${BRAND.primaryText};margin:0 0 8px;"><strong>Error:</strong> ${escapeHtml(String(error.message ?? error))}</p>
      <p style="font-size:13px;color:${BRAND.primaryText};margin:0 0 16px;"><strong>Time:</strong> ${new Date().toISOString()}</p>
      <p style="font-size:13px;color:${BRAND.secondaryText};margin:0;">Investigate in Supabase logs.</p>
    `;

		await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from: "CallMagnet <hello@callmagnet.com.au>",
				to: "hello@callmagnet.com.au",
				subject: "⚠️ CallMagnet — send-email-sequence failed",
				html: renderEmailShell(
					alertContent,
					"send-email-sequence run errored — check Supabase logs",
				),
			}),
		}).catch(() => {});

		return new Response(JSON.stringify({ error: error.message }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
});
