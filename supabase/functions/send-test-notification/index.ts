// send-test-notification: sends a test push via OneSignal to the admin's phone(s).
// Called by the "Send test notification" buttons (dashboard, admin menu, onboarding).
// Auth: deployed with verify_jwt = false (so CORS preflight works). The caller's
// token is verified here by asking Supabase Auth who it belongs to. Only the admin
// email may use this function.
// Targets (OneSignal external_id): the client_id passed in the body (or the admin's
// own client row, or the test account), PLUS the admin's own auth user id, so it
// reaches the admin's phone whichever way that phone is linked.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ONESIGNAL_APP_ID = Deno.env.get("ONESIGNAL_APP_ID");
const ONESIGNAL_REST_API_KEY = Deno.env.get("ONESIGNAL_REST_API_KEY");
const ADMIN_EMAIL = "car312@hotmail.com";

const PUSH_TITLE = "CallMagnet — Test Alert";
const PUSH_BODY =
	"📱 Test — missed call from 0412 000 000. SMS sent to caller.";
const PUSH_URL = "https://app.callmagnet.com.au";

const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers":
		"authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
	if (req.method === "OPTIONS")
		return new Response("ok", { headers: corsHeaders });

	if (new URL(req.url).searchParams.get("warmup") === "1") {
		return json(200, { warmup: "ok" });
	}
	if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

	try {
		// ── Verify the caller's token with Supabase Auth ─────────────────────────
		const token = (req.headers.get("Authorization") ?? "").replace(
			/^Bearer\s+/i,
			"",
		);
		if (!token)
			return json(401, { error: "unauthorized", detail: "missing token" });

		const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
			headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
		});
		if (!userRes.ok)
			return json(401, { error: "unauthorized", detail: "invalid token" });
		const user = (await userRes.json()) as { id?: string; email?: string };
		const userEmail = (user.email ?? "").trim().toLowerCase();
		if (userEmail !== ADMIN_EMAIL) {
			return json(403, { error: "forbidden", detail: "admin access required" });
		}
		const adminUserId = typeof user.id === "string" ? user.id : null;

		// ── Work out which client id to target ───────────────────────────────────
		const body = (await req.json().catch(() => ({}))) as Record<
			string,
			unknown
		>;
		let clientId: string | null =
			typeof body.client_id === "string" && body.client_id.trim()
				? body.client_id.trim()
				: null;

		const restHeaders = {
			apikey: SUPABASE_SERVICE_ROLE_KEY,
			Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
		};

		if (!clientId) {
			const r = await fetch(
				`${SUPABASE_URL}/rest/v1/clients?email=eq.${encodeURIComponent(ADMIN_EMAIL)}&select=id&limit=1`,
				{ headers: restHeaders },
			);
			if (r.ok) {
				const rows = (await r.json()) as { id: string }[];
				if (rows.length > 0) clientId = rows[0].id;
			}
		}
		if (!clientId) {
			const r = await fetch(
				`${SUPABASE_URL}/rest/v1/clients?is_test_account=eq.true&select=id&limit=1`,
				{ headers: restHeaders },
			);
			if (r.ok) {
				const rows = (await r.json()) as { id: string }[];
				if (rows.length > 0) clientId = rows[0].id;
			}
		}

		const externalIds = [clientId, adminUserId].filter(
			(v, i, a): v is string =>
				typeof v === "string" && v.length > 0 && a.indexOf(v) === i,
		);
		if (externalIds.length === 0) {
			return json(422, {
				error: "no_recipient",
				detail: "No client id or admin user id to send to.",
			});
		}

		// ── Send via OneSignal ───────────────────────────────────────────────────
		if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
			return json(500, {
				error: "config_error",
				detail: "OneSignal keys not set",
			});
		}
		const res = await fetch("https://api.onesignal.com/notifications", {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Authorization: `Key ${ONESIGNAL_REST_API_KEY}`,
			},
			body: JSON.stringify({
				app_id: ONESIGNAL_APP_ID,
				include_aliases: { external_id: externalIds },
				target_channel: "push",
				headings: { en: PUSH_TITLE },
				contents: { en: PUSH_BODY },
				url: PUSH_URL,
			}),
		});
		const responseText = await res.text();
		if (!res.ok) {
			console.error(
				`send-test-notification: OneSignal ${res.status}: ${responseText}`,
			);
			return json(502, {
				error: "onesignal_error",
				status: res.status,
				detail: responseText,
			});
		}
		console.log(
			`send-test-notification: sent to ${externalIds.join(", ")} — ${responseText}`,
		);
		return json(200, {
			ok: true,
			external_ids: externalIds,
			onesignal: safeJson(responseText),
		});
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		console.error(`send-test-notification fatal: ${msg}`);
		return json(500, { error: "internal_error", detail: msg });
	}
});

function safeJson(t: string): unknown {
	try {
		return JSON.parse(t);
	} catch {
		return t;
	}
}

function json(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...corsHeaders, "Content-Type": "application/json" },
	});
}
