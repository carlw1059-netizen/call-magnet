// delete-staff-member
//
// Removes a staff member: public.staff row + their Supabase Auth account.
//
// Auth: X-Internal-Secret header OR the admin login token (verify_jwt = false).
// Request: POST application/json { staff_id }
// Response: 200 { ok: true } | 400 | 401 | 500 { ok: false, error }

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, isSecretOrAdmin } from "../_shared/admin-or-secret.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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
	const staffId =
		typeof body?.staff_id === "string" ? body.staff_id.trim() : "";
	if (!staffId) return json(400, { ok: false, error: "staff_id is required" });

	try {
		// Only delete auth accounts that belong to a staff row — never a client or admin login.
		const { data: found, error: findErr } = await supa
			.from("staff")
			.select("id")
			.eq("id", staffId);
		if (findErr) throw new Error(findErr.message);
		if (!found || found.length === 0) throw new Error("staff member not found");

		// C39: remove the login first; the staff row cascades. If this fails,
		// the row stays, so a retry still works.
		const { error: authErr } = await supa.auth.admin.deleteUser(staffId);
		if (authErr) throw new Error(authErr.message);

		return json(200, { ok: true });
	} catch (e) {
		const message = (e as Error)?.message ?? String(e);
		console.error(`delete-staff-member: ${message}`);
		return json(500, { ok: false, error: message });
	}
});
