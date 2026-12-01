// Caller check for functions used by both the admin page and other functions.
// Passes if EITHER the X-Internal-Secret header matches INTERNAL_SECRET,
// OR the Authorization bearer token is a valid login for the admin email.

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const ADMIN_EMAIL = "car312@hotmail.com";

export const corsHeaders = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers":
		"authorization, x-client-info, apikey, content-type",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
};

export async function isSecretOrAdmin(
	req: Request,
	supa: SupabaseClient,
): Promise<boolean> {
	const secret = Deno.env.get("INTERNAL_SECRET");
	if (secret && req.headers.get("X-Internal-Secret") === secret) return true;

	const token = (req.headers.get("Authorization") ?? "").replace(
		/^Bearer\s+/i,
		"",
	);
	if (!token) return false;
	const { data } = await supa.auth.getUser(token);
	return (data?.user?.email ?? "").trim().toLowerCase() === ADMIN_EMAIL;
}
