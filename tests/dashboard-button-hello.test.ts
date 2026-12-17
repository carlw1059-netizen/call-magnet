// Carl, 17 Dec: the "View your dashboard" button is a one-time auto-login
// link for whoever the email is addressed to. Emails to hello@ logged Carl in
// as a stray hello@ account with no business. Every login-link helper must
// return the plain login page for hello@ before making any auto-login link.
import { assert } from "jsr:@std/assert";

const files = [
	"_shared/weekly-email.ts",
	"monthly-report/index.ts",
	"SEND-EMAIL-SEQUENCE/index.ts",
	"create-client/index.ts",
];

for (const f of files) {
	Deno.test(`${f}: hello@ gets the plain login page, not an auto-login link`, async () => {
		const src = await Deno.readTextFile(
			new URL(`../supabase/functions/${f}`, import.meta.url),
		);
		const fn = src.slice(src.indexOf("async function getDashboardUrl"));
		const guard = fn.indexOf('"hello@callmagnet.com.au"');
		const link = fn.indexOf("generateLink");
		assert(guard > 0, "no hello@ guard in getDashboardUrl");
		assert(guard < link, "hello@ guard must come before the auto-login link");
	});
}
