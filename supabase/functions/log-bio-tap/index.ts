// SOCIALS COPY (13 Dec 2026): same as the Phone function, but finds the business by bio_slug,
// reads bio_buttons and labels every record source = 'socials'. Keep the two in step when fixing one.
// log-bio-tap: records a Middle Man landing page button tap.
//
// Auth: verify_jwt = false — called directly from the customer's browser on /b/<slug>.
//
// Always returns 200 OK. If the slug doesn't resolve to an active client, or if
// any DB write fails, the error is logged server-side but the caller gets 200 so
// the customer's redirect is never blocked by a logging failure.
//
// Request: POST application/json
//   slug            string  — bio_slug value: the Socials link cm1.au/s/<slug> (required)
//   intent          string  — button label tapped, max 60 chars (required)
//   customer_number string  — E.164 phone number, optional (sourced from SMS link context)
//
// Warmup: GET ?warmup=1 → 200 { warmup: 'ok' }
//
// Side-effects on success:
//   1. INSERT into link_clicks: client_id, clicked_at, intent, customer_number
//   2. POST to send-client-notification (event: 'link_tapped') — fire-and-forget

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const INTERNAL_SECRET = Deno.env.get("INTERNAL_SECRET");

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers":
		"authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};

const OK = () =>
	new Response(JSON.stringify({ ok: true }), {
		status: 200,
		headers: { ...corsHeaders, "Content-Type": "application/json" },
	});

Deno.serve(async (req: Request): Promise<Response> => {
	// ── CORS preflight ──────────────────────────────────────────────────────────
	if (req.method === "OPTIONS") {
		return new Response("ok", { headers: corsHeaders });
	}

	// ── Warmup ─────────────────────────────────────────────────────────────────
	if (new URL(req.url).searchParams.get("warmup") === "1") {
		return new Response(JSON.stringify({ warmup: "ok" }), {
			status: 200,
			headers: { ...corsHeaders, "Content-Type": "application/json" },
		});
	}

	if (req.method !== "POST") {
		return new Response("Method Not Allowed", {
			status: 405,
			headers: corsHeaders,
		});
	}

	// ── Parse body ──────────────────────────────────────────────────────────────
	let body: Record<string, unknown>;
	try {
		const contentType = req.headers.get("content-type") || "";
		body = contentType.includes("application/json")
			? await req.json()
			: JSON.parse(await req.text());
	} catch {
		// Malformed JSON — log and return 200 (don't interrupt the customer's tap flow)
		console.warn("log-bio-tap: malformed JSON body");
		return OK();
	}

	const slug = typeof body.slug === "string" ? body.slug.trim() : "";
	const intent = typeof body.intent === "string" ? body.intent.trim() : "";
	// B10: only phone-number characters may reach the alert text
	const customerNumber =
		typeof body.customer_number === "string" &&
		/^\+?[0-9 ()-]{6,20}$/.test(body.customer_number.trim())
			? body.customer_number.trim()
			: null;

	if (!slug || !intent) {
		console.warn("log-bio-tap: missing slug or intent — tap not logged");
		return OK();
	}
	if (intent.length > 60) {
		console.warn(
			`log-bio-tap: intent too long (${intent.length} chars) — truncating`,
		);
	}
	const intentSafe = intent.slice(0, 60);

	// ── Resolve client from slug ────────────────────────────────────────────────
	const supa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
		auth: { autoRefreshToken: false, persistSession: false },
	});

	const { data: clientRow, error: clientErr } = await supa
		.from("clients")
		.select("id, business_name, bio_buttons")
		.eq("bio_slug", slug)
		.eq("bio_enabled", true) // Socials page switched OFF = nothing recorded
		.eq("account_status", "active")
		.maybeSingle();

	if (clientErr) {
		console.error(
			`log-bio-tap: client lookup error for slug "${slug}":`,
			clientErr.message,
		);
		return OK(); // log failure — never block the customer
	}
	if (!clientRow) {
		// Slug not found or client inactive — return 200 silently (don't expose client existence)
		return OK();
	}

	const clientId = clientRow.id as string;
	const businessName = (clientRow.business_name as string) || "";
	const now = new Date().toISOString();

	// ── B10: only taps on this client's real buttons are recorded or alerted ──
	// A made-up tap (any other text) is dropped: no record, no alert.
	let btns: Array<Record<string, unknown>> = [];
	try {
		btns = Array.isArray(clientRow.bio_buttons)
			? clientRow.bio_buttons
			: JSON.parse(String(clientRow.bio_buttons ?? "[]"));
	} catch {
		btns = [];
	}
	const match = btns.find((b) => {
		if (b.enabled === false) return false;
		const label = typeof b.label === "string" ? b.label.trim() : "";
		const shown =
			`${typeof b.emoji === "string" ? b.emoji : ""} ${label}`.trim();
		return (
			(b.id && String(b.id).trim() === intentSafe) ||
			(label !== "" && (label === intentSafe || shown === intentSafe))
		);
	});
	if (!match) {
		console.warn(
			`log-bio-tap: "${intentSafe}" is not a button on ${slug} — ignored`,
		);
		return OK();
	}

	// ── Insert into link_clicks ─────────────────────────────────────────────────
	const insertPayload: Record<string, unknown> = {
		client_id: clientId,
		clicked_at: now,
		intent: intentSafe,
		source: "socials",
	};
	if (customerNumber) {
		insertPayload.customer_number = customerNumber;
	}

	const { error: insertErr } = await supa
		.from("link_clicks")
		.insert(insertPayload);

	if (insertErr) {
		console.error(
			`log-bio-tap: link_clicks insert failed for client ${clientId}:`,
			insertErr.message,
		);
		// Continue to notification even if insert fails
	}

	// ── Best-effort Pushover alert ──────────────────────────────────────────────
	if (INTERNAL_SECRET) {
		try {
			EdgeRuntime.waitUntil(
				fetch(`${SUPABASE_URL}/functions/v1/send-pushover-alert`, {
					method: "POST",
					headers: {
						"Content-Type": "application/json",
						"X-Internal-Secret": INTERNAL_SECRET,
					},
					body: JSON.stringify({
						title: "★ Link Tapped",
						message: `${businessName} — ${customerNumber ?? "unknown number"}`,
					}),
				}).catch(() => {}),
			);
		} catch {
			// silent
		}
	}

	// ── Fire-and-forget: send-client-notification (event: link_tapped) ──────────
	// Match the tapped button in bio_buttons.
	// URL buttons → notify here. Form buttons → skip (submit-bio-form fires its own).
	let notifyTitle: string | null = null;
	let notifyMessage: string | null = null;
	let pushNotify = true;
	let notifyStaffIds: unknown = [];
	let fallbackStaffId = "";

	if (match) {
		if (match.push_notify === false) pushNotify = false;
		notifyStaffIds = match.notify_staff_ids ?? [];
		fallbackStaffId =
			typeof match.fallback_staff_id === "string"
				? match.fallback_staff_id.trim()
				: "";
		const hasUrl =
			typeof match.url === "string" && (match.url as string).trim() !== "";
		if (!hasUrl) {
			// Form button — submit-bio-form will fire the push on submission
			console.log(
				`log-bio-tap: skipping notification for form button "${intentSafe}"`,
			);
		} else {
			const label =
				typeof match.label === "string"
					? (match.label as string).trim()
					: intentSafe;
			notifyTitle =
				typeof match.push_title === "string" &&
				(match.push_title as string).trim()
					? (match.push_title as string).trim()
					: label;
			notifyMessage =
				typeof match.push_message === "string" &&
				(match.push_message as string).trim()
					? (match.push_message as string).trim()
					: `Someone tapped "${label}" on your page`;
		}
	}

	if (!INTERNAL_SECRET) {
		console.warn(
			"log-bio-tap: INTERNAL_SECRET not configured — skipping send-client-notification",
		);
	} else if (pushNotify && notifyTitle && notifyMessage) {
		EdgeRuntime.waitUntil(
			fetch(`${SUPABASE_URL}/functions/v1/send-client-notification`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Internal-Secret": INTERNAL_SECRET,
					Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
				},
				body: JSON.stringify({
					client_id: clientId,
					event: "link_tapped",
					context: {
						intent: intentSafe,
						customer_number: customerNumber ?? "unknown",
						push_title: notifyTitle,
						push_message: notifyMessage,
						notify_staff_ids: notifyStaffIds,
						fallback_staff_id: fallbackStaffId,
					},
				}),
			}).catch((err) => {
				console.warn(
					`log-bio-tap: send-client-notification fire-and-forget failed: ${err?.message ?? err}`,
				);
			}),
		);
	}

	return OK();
});
