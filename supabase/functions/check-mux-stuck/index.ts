import { createClient } from "npm:@supabase/supabase-js@2";

const INTERNAL_SECRET = Deno.env.get("INTERNAL_SECRET");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

const supabase = createClient(
	SUPABASE_URL,
	Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
	{ auth: { autoRefreshToken: false, persistSession: false } },
);

Deno.serve(async (req) => {
	if (
		req.headers.get("x-internal-secret") !== INTERNAL_SECRET ||
		!INTERNAL_SECRET
	) {
		return new Response(JSON.stringify({ error: "Unauthorized" }), {
			status: 401,
		});
	}

	const { data: stuck, error } = await supabase
		.from("clients")
		.select("id, business_name, video_processing_status")
		.in("video_processing_status", ["processing", "mux_failed"])
		// C33: only videos that became stuck in the last 10-minute window, so each
		// is reported once. ponytail: a missed cron run skips that window's alert.
		.lt(
			"middle_man_updated_at",
			new Date(Date.now() - 10 * 60 * 1000).toISOString(),
		)
		.gte(
			"middle_man_updated_at",
			new Date(Date.now() - 20 * 60 * 1000).toISOString(),
		);

	if (error) {
		console.error("[check-mux-stuck] query error:", error.message);
		return new Response(JSON.stringify({ error: error.message }), {
			status: 500,
		});
	}

	// C33: wait for every alert to send before replying.
	await Promise.allSettled(
		(stuck ?? []).map((client) =>
			fetch(`${SUPABASE_URL}/functions/v1/send-pushover-alert`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"X-Internal-Secret": INTERNAL_SECRET,
				},
				body: JSON.stringify({
					title: "⚠️ Mux stuck",
					message: `⚠️ Mux issue: ${client.business_name} — status: ${client.video_processing_status}`,
				}),
			}),
		),
	);

	return new Response(
		JSON.stringify({ checked: true, stuck: (stuck ?? []).length }),
		{
			headers: { "Content-Type": "application/json" },
		},
	);
});
