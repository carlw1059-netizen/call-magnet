// Hole 2 (Carl, 17 Dec): send-missed-call-sms must NOT text when it can't find
// a live business for the number, or when the lookup fails. Otherwise the
// stop list, monthly limit and "Reply STOP" line are all skipped.
import { assert } from "jsr:@std/assert";

const src = await Deno.readTextFile(
	new URL("../supabase/functions/send-missed-call-sms/index.ts", import.meta.url),
);
const sendAt = src.indexOf("lookups.twilio.com");

Deno.test("no live business found → no text (returns before sending)", () => {
	const at = src.indexOf('reason: "no_active_client"');
	assert(at > 0, "missing no_active_client stop");
	assert(at < sendAt, "stop must come before the send");
});

Deno.test("business lookup fails → no text (returns before sending)", () => {
	const at = src.indexOf('error: "client_lookup_failed"');
	assert(at > 0, "missing client_lookup_failed stop");
	assert(at < sendAt, "stop must come before the send");
});

Deno.test("old 'lookup failed but carry on' warning is gone", () => {
	assert(!src.includes("client lookup failed: ${clientRes.status}`,\n\t\t\t\t);\n\t\t\t}"));
	assert(!src.includes("any failure here falls through and the SMS sends"));
});
