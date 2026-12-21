// Renewal counter (Carl, 21 Dec): once a free period had ended, the counter said "Today" forever
// (29th Apartment: free period ended 4 Dec). After the free period it must count to the next monthly date.
import { assertEquals } from "jsr:@std/assert@1";

const src = await Deno.readTextFile(new URL("../assets/js/dashboard.js", import.meta.url));
const s = src.indexOf("function renewalDays(");
const renewalDays = new Function(src.slice(s, src.indexOf("\n}\n", s) + 2) + "return renewalDays;")() as
	(c: Record<string, string | null>, today: Date) => number;

Deno.test("free period still running: counts to its end", () => {
	assertEquals(renewalDays({ subscription_start: "2026-12-01", free_period_ends_at: "2026-12-24T00:00:00" }, new Date(2026, 11, 21, 12)), 3);
});

Deno.test("free period ended: counts to the next monthly date, not 'Today' forever", () => {
	const c = { subscription_start: "2026-11-04", free_period_ends_at: "2026-12-04T09:00:00" };
	assertEquals(renewalDays(c, new Date(2026, 11, 21, 12)), 14, "21 Dec -> 4 Jan");
	assertEquals(renewalDays(c, new Date(2027, 0, 2, 12)), 2, "2 Jan -> 4 Jan");
});

Deno.test("no free period: monthly from the start date, as before", () => {
	assertEquals(renewalDays({ subscription_start: "2026-06-21", free_period_ends_at: null }, new Date(2026, 11, 21, 12)), 31);
	assertEquals(renewalDays({ subscription_start: "2026-06-21", free_period_ends_at: null }, new Date(2026, 11, 19, 12)), 2);
});
