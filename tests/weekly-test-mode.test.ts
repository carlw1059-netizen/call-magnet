// weekly-summary?test=1 crashed (15 Dec) because its practice numbers lacked
// fields added to ClientStats later (socialsVisits, socialsButtonClicks).
// This check fails if any ClientStats field is missing from the test numbers.
import { assertEquals } from "jsr:@std/assert";

Deno.test("weekly-summary test mode has every ClientStats field", async () => {
	const email = await Deno.readTextFile("supabase/functions/_shared/weekly-email.ts");
	const index = await Deno.readTextFile("supabase/functions/weekly-summary/index.ts");
	const iface = email.match(/export interface ClientStats \{([\s\S]*?)\n\}/)![1];
	const fields = [...iface.matchAll(/^\t(\w+)\??:/gm)].map((m) => m[1]);
	const test = index.match(/const testStats: ClientStats = \{([\s\S]*?)\n\t\t\};/)![1];
	const missing = fields.filter((f) => !new RegExp(`^\\t\\t\\t${f}:`, "m").test(test));
	assertEquals(missing, []);
});
