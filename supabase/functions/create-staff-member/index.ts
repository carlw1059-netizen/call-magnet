// create-staff-member
//
// Creates a staff login (Supabase Auth) + public.staff row, then emails the
// staff member a one-time link to set their password.
//
// Auth: X-Internal-Secret header OR the admin login token (verify_jwt = false).
// Request: POST application/json { client_id, name, email }
// Response: 200 { ok: true, staff_id } | 400 | 401 | 500 { ok: false, error }

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, isSecretOrAdmin } from "../_shared/admin-or-secret.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

function json(status: number, body: unknown): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { ...corsHeaders, "Content-Type": "application/json" },
	});
}

Deno.serve(async (req) => {
	if (req.method === "OPTIONS")
		return new Response("ok", { headers: corsHeaders });
	if (req.method !== "POST")
		return new Response("Method Not Allowed", { status: 405 });
	const supa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
	if (!(await isSecretOrAdmin(req, supa)))
		return json(401, { ok: false, error: "unauthorized" });

	const body = (await req.json().catch(() => null)) as Record<
		string,
		unknown
	> | null;
	const clientId =
		typeof body?.client_id === "string" ? body.client_id.trim() : "";
	const name = typeof body?.name === "string" ? body.name.trim() : "";
	const email =
		typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
	if (!clientId || !name || !email || !email.includes("@"))
		return json(400, {
			ok: false,
			error: "client_id, name and a valid email are required",
		});

	let newUserId: string | null = null;
	let staffRowCreated = false;

	try {
		const { data: clientRow, error: clientErr } = await supa
			.from("clients")
			.select("business_name")
			.eq("id", clientId)
			.single();
		if (clientErr || !clientRow) throw new Error("client not found");

		const { data: created, error: createErr } =
			await supa.auth.admin.createUser({
				email,
				email_confirm: true,
				password: crypto.randomUUID(),
			});
		if (createErr || !created?.user) {
			throw new Error(createErr?.message ?? "createUser failed");
		}
		newUserId = created.user.id;

		const { error: insertErr } = await supa
			.from("staff")
			.insert({ id: newUserId, client_id: clientId, name, email });
		if (insertErr) throw new Error(insertErr.message);
		staffRowCreated = true;

		const { data: linkData, error: linkErr } =
			await supa.auth.admin.generateLink({
				type: "recovery",
				email,
				options: { redirectTo: "https://app.callmagnet.com.au" },
			});
		const link = linkData?.properties?.action_link;
		if (linkErr || !link) {
			throw new Error(linkErr?.message ?? "generateLink failed");
		}

		if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY not configured");
		const emailRes = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${RESEND_API_KEY}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				from: "hello@callmagnet.com.au",
				to: email,
				subject: `You've been added to ${clientRow.business_name} on CallMagnet`,
				text: `Hi ${name}, your manager has set up a CallMagnet staff account for you. Click the link below to set your password and get started.\n\n${link}\n\nThis link expires in 24 hours.`,
			}),
		});
		if (!emailRes.ok) {
			throw new Error(`Resend ${emailRes.status}: ${await emailRes.text()}`);
		}

		return json(200, { ok: true, staff_id: newUserId });
	} catch (e) {
		const message = (e as Error)?.message ?? String(e);
		console.error(`create-staff-member: ${message}`);
		// Don't leave a login with no staff row behind (staff row cascades from auth user).
		if (newUserId && !staffRowCreated) {
			await supa.auth.admin.deleteUser(newUserId).catch(() => {});
		}
		return json(500, { ok: false, error: message });
	}
});
