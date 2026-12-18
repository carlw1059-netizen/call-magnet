// Style packs in the owner app (Carl, 18 Dec): first time = Space (pack 3), then the last menu choice
// on that phone; hidden Classic via ?pack=classic; packs show renewal only in the last 3 days.
// Run: deno test -A --no-check tests/

import { assert, assertEquals } from "jsr:@std/assert@1";

const read = (p: string) => Deno.readTextFileSync(new URL(p, import.meta.url));
const html = read("../index.html");
const dash = read("../assets/js/dashboard.js");

// load packs.js with a fake page, return its helpers
function load() {
	const win: Record<string, unknown> = {};
	new Function("window", read("../assets/js/packs.js") + "\n;")(win);
	return win.CMPacks as {
		pick: (search: string, stored: string | null) => string;
		showRenewal: (days: number, pack: string) => boolean;
		NAMES: Record<string, string>;
	};
}

Deno.test("first time on a phone opens on Space (pack 3)", () => {
	assertEquals(load().pick("", null), "space");
	assertEquals(load().pick("", "nonsense"), "space");
});

Deno.test("app opens on the last menu choice", () => {
	for (const n of ["aurora", "winter", "space", "nightsky", "doodles", "miami"]) assertEquals(load().pick("", n), n);
});

Deno.test("?pack= wins, classic only that way, junk ignored", () => {
	assertEquals(load().pick("?pack=classic", "winter"), "classic");
	assertEquals(load().pick("?pack=miami", "classic"), "miami");
	assertEquals(load().pick("?pack=<script>", "winter"), "winter");
	assertEquals(load().pick("", "classic"), "classic"); // classic is remembered once set
});

Deno.test("menu names are Carl's, exact spelling", () => {
	assertEquals(Object.values(load().NAMES), ["Aurora", "Winter", "Space", "Night Sky", "Doodles", "Miami"]);
	for (const n of Object.values(load().NAMES)) assert(html.includes(`>${n}</button>`), `menu missing ${n}`);
	assert(!html.includes(">Classic</button>"), "Classic must not be in the menu");
});

Deno.test("renewal: packs only in the last 3 days, Classic always", () => {
	const { showRenewal } = load();
	assertEquals([5, 4, 3, 2, 1, 0].map((d) => showRenewal(d, "space")), [false, false, true, true, true, true]);
	assertEquals([30, 4, 1].map((d) => showRenewal(d, "classic")), [true, true, true]);
	assertEquals(showRenewal(Infinity, "space"), false); // no renewal date: packs hide it
	const css = read("../assets/css/packs.css");
	assert(css.includes(".renewal-strip[hidden]{display:none!important}"), "hidden renewal box can still show");
	assert(!css.includes("renewal-strip-label"), "red renewal writing aims at a class that does not exist");
	assert(!/:is\(\.error-msg/.test(css), "login errors must stay red");
});

Deno.test("page loads the pack files, Classic keeps dashboard.css", () => {
	assert(/\/assets\/css\/dashboard\.css\?v=/.test(html));
	assert(/\/assets\/css\/packs\.css\?v=/.test(html), "packs.css not loaded");
	assert(/\/assets\/js\/packs\.js\?v=/.test(html), "packs.js not loaded");
});

Deno.test("tile and panel colours are not written onto the boxes (packs must be able to style them)", () => {
	assert(!dash.includes("tile.style.borderColor"), "tile border still set in JS");
	assert(!dash.includes("panel.style.borderLeftColor"), "panel border still set in JS");
	assert(dash.includes("_esc(emoji + ' ' + rawLabel)"), "tile text no longer escaped");
});
