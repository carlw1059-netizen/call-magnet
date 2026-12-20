// Hidden 3-line menu (Carl, 19 Dec): owners never see it. It shows only on test copies
// (<branch>.callmagnet-app.pages.dev) and on a phone that opened the secret ?menu=on address.
import { assert, assertEquals } from "jsr:@std/assert";

async function run(host: string, search: string, stored: Record<string, string> = {}, holdCss = false) {
	const html = await Deno.readTextFile("index.html");
	const m = html.match(/<script>\s*(\(function\(\)\{\s*\/\/ Hidden menu[\s\S]*?)<\/script>/);
	assert(m, "hidden menu script found in index.html");
	assert(html.includes('id="cmMenu" hidden'), "menu starts hidden in the page");
	const el = () => ({ hidden: true, onclick: null as null | ((e: unknown) => void), setAttribute() {}, querySelectorAll: (_: string) => items, querySelector: () => null, insertBefore() {} });
	const item = (pack: string, name: string) => ({ dataset: { pack, name }, textContent: "", onclick: null as null | (() => void) });
	const items = [item("classic", "Classic (today's look)"), item("space", "Space"), item("nightsky", "Night Sky"), item("doodles", "Doodles"), item("miami", "Miami"), item("aurora", "Aurora")];
	const els: Record<string, ReturnType<typeof el>> = { cmMenu: el(), cmMenuBtn: el(), cmMenuList: el() };
	const store = { ...stored };
	const localStorage = {
		getItem: (k: string) => store[k] ?? null,
		setItem: (k: string, v: string) => { store[k] = v; },
		removeItem: (k: string) => { delete store[k]; },
	};
	const docClicks: (() => void)[] = [];
	const classes = new Set<string>();
	const links: { href: string; onload?: () => void }[] = [];
	const scripts: { src: string }[] = [];
	const document = {
		getElementById: (id: string) => els[id],
		addEventListener: (type: string, f: () => void, capture?: boolean) => { if (type === "click" && !capture) docClicks.push(f); },
		documentElement: { classList: { toggle: (c: string, on: boolean) => on ? classes.add(c) : classes.delete(c) } },
		createElement: () => ({ rel: "", href: "", src: "", defer: false, className: "", innerHTML: "" }),
		head: { appendChild: (l: { href: string; onload?: () => void }) => { links.push(l); if (!holdCss && l.onload) l.onload(); } }, // a style file arrives at once unless holdCss
		body: { appendChild: (x: { src: string }) => scripts.push(x) },
		readyState: "complete",
	};
	const win: Record<string, unknown> = {};
	new Function("location", "localStorage", "document", "window", m[1])({ hostname: host, search }, localStorage, document, win);
	return { shown: () => !els.cmMenu.hidden, els, store, docClicks, items, classes, links, scripts, win };
}

Deno.test("owners on the live app never see the menu", async () => {
	assertEquals((await run("app.callmagnet.com.au", "")).shown(), false);
	assertEquals((await run("callmagnet-app.pages.dev", "")).shown(), false);
});

Deno.test("test copies always show the menu", async () => {
	assertEquals((await run("feature-hidden-menu.callmagnet-app.pages.dev", "")).shown(), true);
});

Deno.test("secret ?menu=on turns it on for this phone, ?menu=off turns it off", async () => {
	const on = await run("app.callmagnet.com.au", "?menu=on");
	assertEquals(on.shown(), true);
	assertEquals((await run("app.callmagnet.com.au", "", on.store)).shown(), true, "stays on next visit");
	const off = await run("app.callmagnet.com.au", "?menu=off", on.store);
	assertEquals(off.shown(), false);
	assertEquals((await run("app.callmagnet.com.au", "", off.store)).shown(), false, "stays off next visit");
});

Deno.test("tapping the button opens and closes the list; tapping elsewhere closes it", async () => {
	const r = await run("app.callmagnet.com.au", "?menu=on");
	const tap = () => r.els.cmMenuBtn.onclick!({ stopPropagation() {} });
	tap();
	assertEquals(r.els.cmMenuList.hidden, false);
	tap();
	assertEquals(r.els.cmMenuList.hidden, true);
	tap();
	r.docClicks.forEach((f) => f());
	assertEquals(r.els.cmMenuList.hidden, true);
});

// Winter was deleted (Carl, 21 Dec: "i dont like it").
const OWNER = "app.callmagnet.com.au";
Deno.test("Winter is gone: a phone that remembered it gets Classic, or Space for a switched-on business", async () => {
	const html = await Deno.readTextFile("index.html");
	assert(!/winter/i.test(html), "no Winter left in index.html");
	const test = await run(OWNER, "?menu=on", { cm_pack: "winter" });
	assertEquals(test.classes.size, 0, "Classic");
	assertEquals(test.links.length, 0, "no Winter files asked for");
	const owner = await run(OWNER, "", { cm_client_cache: JSON.stringify({ styles_on: true }), cm_pack: "winter" });
	assertEquals(owner.classes.has("pk-space"), true, "Space");
	assertEquals(owner.links.length, 1);
	assert(owner.links[0].href.startsWith("/assets/css/pack-space.css?v="));
});

Deno.test("picking Space loads only its own files once (Carl, 20 Dec)", async () => {
	const r = await run(OWNER, "?menu=on");
	r.items[1].onclick!();
	assertEquals(r.classes.has("pk-space"), true);
	assertEquals(r.store.cm_pack, "space");
	assertEquals(r.links.length, 1, "Space style file");
	assert(r.links[0].href.startsWith("/assets/css/pack-space.css?v="));
	assert(r.scripts[0].src.startsWith("/assets/js/pack-space.js?v="));
	assert(r.items[1].textContent.startsWith("\u2713"), "Space has the tick");
	r.items[1].onclick!(); r.items[1].onclick!();
	assertEquals(r.links.length, 1, "nothing loaded twice");
	assertEquals(r.scripts.length, 1);
	r.items[0].onclick!();
	assertEquals(r.classes.has("pk-space"), false, "Classic goes straight back");
	const again = await run(OWNER, "", { ...r.store, cm_pack: "space" });
	assertEquals(again.classes.has("pk-space"), true, "remembered next visit");
	const owner = await run(OWNER, "", { cm_pack: "space" });
	assertEquals(owner.classes.has("pk-space"), false, "owners never get Space");
	assertEquals(owner.scripts.length, 0);
	const junk = await run(OWNER, "", { cm_menu: "on", cm_pack: "nonsense" });
	assertEquals(junk.links.length, 0, "an unknown stored pack falls back to Classic");
});

Deno.test("every Space rule is locked to Space, so Classic cannot change", async () => {
	const css = (await Deno.readTextFile("assets/css/pack-space.css")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"/g, '""');
	const body = css.replace(/@keyframes[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@media[^{]*\{/g, "");
	const selectors = [...body.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((x) => x[1].trim()).filter(Boolean);
	assert(selectors.length > 20, "rules found");
	for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) assert(part.trim().startsWith("html.pk-space"), "not locked to Space: " + part.trim());
});

Deno.test("picking Night Sky loads only its own files once and switches Space off (Carl, 20 Dec)", async () => {
	const r = await run(OWNER, "?menu=on");
	r.items[1].onclick!();
	r.items[2].onclick!();
	assertEquals(r.classes.has("pk-nightsky"), true);
	assertEquals(r.classes.has("pk-space"), false, "only one pack at a time");
	assertEquals(r.store.cm_pack, "nightsky");
	assertEquals(r.links.length, 2, "Space + Night Sky style files");
	assert(r.links[1].href.startsWith("/assets/css/pack-nightsky.css?v="));
	assert(r.scripts[1].src.startsWith("/assets/js/pack-nightsky.js?v="));
	r.items[1].onclick!(); r.items[2].onclick!();
	assertEquals(r.links.length, 2, "nothing loaded twice");
	r.items[0].onclick!();
	assertEquals(r.classes.has("pk-nightsky"), false, "Classic goes straight back");
	const owner = await run(OWNER, "", { cm_pack: "nightsky" });
	assertEquals(owner.classes.has("pk-nightsky"), false, "owners never get Night Sky");
	assertEquals(owner.scripts.length, 0);
});

Deno.test("every Night Sky rule is locked to Night Sky, so Classic cannot change", async () => {
	const css = (await Deno.readTextFile("assets/css/pack-nightsky.css")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"/g, '""');
	const body = css.replace(/@keyframes[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@media[^{]*\{/g, "");
	const selectors = [...body.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((x) => x[1].trim()).filter(Boolean);
	assert(selectors.length > 20, "rules found");
	// the one other rule only hides Night Sky's own sky layers while another look is picked
	for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) assert(part.trim().startsWith("html.pk-nightsky") || part.trim() === "html:not(.pk-nightsky) .n-sky", "not locked to Night Sky: " + part.trim());
});

Deno.test("picking Doodles loads only its own files once and switches Night Sky off (Carl, 20 Dec)", async () => {
	const r = await run(OWNER, "?menu=on");
	r.items[2].onclick!();
	r.items[3].onclick!();
	assertEquals(r.classes.has("pk-doodles"), true);
	assertEquals(r.classes.has("pk-nightsky"), false, "only one pack at a time");
	assertEquals(r.store.cm_pack, "doodles");
	assertEquals(r.links.length, 2, "Night Sky + Doodles style files");
	assert(r.links[1].href.startsWith("/assets/css/pack-doodles.css?v="));
	assert(r.scripts[1].src.startsWith("/assets/js/pack-doodles.js?v="));
	r.items[2].onclick!(); r.items[3].onclick!();
	assertEquals(r.links.length, 2, "nothing loaded twice");
	r.items[0].onclick!();
	assertEquals(r.classes.has("pk-doodles"), false, "Classic goes straight back");
	const owner = await run(OWNER, "", { cm_pack: "doodles" });
	assertEquals(owner.classes.has("pk-doodles"), false, "owners never get Doodles");
	assertEquals(owner.scripts.length, 0);
});

Deno.test("every Doodles rule is locked to Doodles, so Classic cannot change", async () => {
	const css = (await Deno.readTextFile("assets/css/pack-doodles.css")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"/g, '""');
	const body = css.replace(/@keyframes[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@media[^{]*\{/g, "");
	const selectors = [...body.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((x) => x[1].trim()).filter(Boolean);
	assert(selectors.length > 20, "rules found");
	// the one other rule only hides Doodles' own doodle layers while another look is picked
	for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) assert(part.trim().startsWith("html.pk-doodles") || part.trim() === "html:not(.pk-doodles) .d-fx", "not locked to Doodles: " + part.trim());
});

Deno.test("picking Miami loads only its own files once and switches Doodles off (Carl, 20 Dec)", async () => {
	const r = await run(OWNER, "?menu=on");
	r.items[3].onclick!();
	r.items[4].onclick!();
	assertEquals(r.classes.has("pk-miami"), true);
	assertEquals(r.classes.has("pk-doodles"), false, "only one pack at a time");
	assertEquals(r.store.cm_pack, "miami");
	assertEquals(r.links.length, 2, "Doodles + Miami style files");
	assert(r.links[1].href.startsWith("/assets/css/pack-miami.css?v="));
	assert(r.scripts[1].src.startsWith("/assets/js/pack-miami.js?v="));
	r.items[3].onclick!(); r.items[4].onclick!();
	assertEquals(r.links.length, 2, "nothing loaded twice");
	r.items[0].onclick!();
	assertEquals(r.classes.has("pk-miami"), false, "Classic goes straight back");
	const owner = await run(OWNER, "", { cm_pack: "miami" });
	assertEquals(owner.classes.has("pk-miami"), false, "owners never get Miami");
	assertEquals(owner.scripts.length, 0);
});

Deno.test("every Miami rule is locked to Miami, so Classic cannot change", async () => {
	const css = (await Deno.readTextFile("assets/css/pack-miami.css")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"/g, '""');
	const body = css.replace(/@keyframes[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@media[^{]*\{/g, "");
	const selectors = [...body.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((x) => x[1].trim()).filter(Boolean);
	assert(selectors.length > 20, "rules found");
	// the one other rule only hides Miami's own picture layers while another look is picked
	for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) assert(part.trim().startsWith("html.pk-miami") || part.trim() === "html:not(.pk-miami) .m-sky", "not locked to Miami: " + part.trim());
});

Deno.test("picking Aurora loads only its own files once and switches Miami off (Carl, 21 Dec)", async () => {
	const r = await run(OWNER, "?menu=on");
	r.items[4].onclick!();
	r.items[5].onclick!();
	assertEquals(r.classes.has("pk-aurora"), true);
	assertEquals(r.classes.has("pk-miami"), false, "only one pack at a time");
	assertEquals(r.store.cm_pack, "aurora");
	assertEquals(r.links.length, 2, "Miami + Aurora style files");
	assert(r.links[1].href.startsWith("/assets/css/pack-aurora.css?v="));
	assert(r.scripts[1].src.startsWith("/assets/js/pack-aurora.js?v="));
	r.items[4].onclick!(); r.items[5].onclick!();
	assertEquals(r.links.length, 2, "nothing loaded twice");
	r.items[0].onclick!();
	assertEquals(r.classes.has("pk-aurora"), false, "Classic goes straight back");
	const owner = await run(OWNER, "", { cm_pack: "aurora" });
	assertEquals(owner.classes.has("pk-aurora"), false, "owners never get Aurora");
	assertEquals(owner.scripts.length, 0);
});

Deno.test("every Aurora rule is locked to Aurora, so Classic cannot change", async () => {
	const css = (await Deno.readTextFile("assets/css/pack-aurora.css")).replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"/g, '""');
	const body = css.replace(/@keyframes[^{]*\{([^{}]*\{[^{}]*\})*[^{}]*\}/g, "").replace(/@media[^{]*\{/g, "");
	const selectors = [...body.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((x) => x[1].trim()).filter(Boolean);
	assert(selectors.length > 20, "rules found");
	// the one other rule only hides Aurora's own background layers while another look is picked
	for (const sel of selectors) for (const part of sel.split(/,(?![^(]*\))/)) assert(part.trim().startsWith("html.pk-aurora") || part.trim() === "html:not(.pk-aurora) .a-sky", "not locked to Aurora: " + part.trim());
});

Deno.test("a look's code waits until its style file has arrived, so the top bar is measured in the right place (Carl, 21 Dec)", async () => {
	// before: the code could run first and measure the top bar with no style yet - tiles started ~1100px down (seen on Miami)
	const r = await run(OWNER, "?menu=on", {}, true);
	r.items[4].onclick!();
	assertEquals(r.links.length, 1, "style file asked for");
	assertEquals(r.scripts.length, 0, "code not started before its style file arrives");
	r.links[0].onload!();
	assertEquals(r.scripts.length, 1, "code starts once the style file is in");
	assert(r.scripts[0].src.startsWith("/assets/js/pack-miami.js?v="));
});

// Styles per business (Carl, 21 Dec): a business with its switch ON gets the menu for its owner.
// First open on a phone = Space, then the owner's last pick on that phone. Switch OFF = today's look.
const biz = (on: boolean) => JSON.stringify({ id: "x", styles_on: on });
Deno.test("an owner whose business switch is ON sees the menu and opens on Space the first time", async () => {
	const r = await run(OWNER, "", { cm_client_cache: biz(true) });
	assertEquals(r.shown(), true);
	assertEquals(r.classes.has("pk-space"), true, "first open = Space");
	assertEquals(r.store.cm_pack, "space");
});

Deno.test("an owner whose switch is ON keeps their last pick on this phone", async () => {
	const r = await run(OWNER, "", { cm_client_cache: biz(true), cm_pack: "miami" });
	assertEquals(r.classes.has("pk-miami"), true);
	r.items[0].onclick!();
	const again = await run(OWNER, "", { ...r.store });
	assertEquals(again.classes.size, 0, "Classic picked = Classic next time, not Space");
});

Deno.test("an owner whose switch is OFF gets today's look, even if the phone remembers a style", async () => {
	const r = await run(OWNER, "", { cm_client_cache: biz(false), cm_pack: "winter" });
	assertEquals(r.shown(), false);
	assertEquals(r.classes.size, 0);
	assertEquals(r.links.length, 0);
});

Deno.test("signing in fresh with the switch ON turns the menu on, opening on Space", async () => {
	const r = await run(OWNER, "");
	assertEquals(r.shown(), false, "nothing before sign-in");
	(r.win.cmStylesOn as () => void)();
	assertEquals(r.shown(), true);
	assertEquals(r.classes.has("pk-space"), true);
	(r.win.cmStylesOn as () => void)();
	assertEquals(r.links.length, 1, "a second call changes nothing");
});

Deno.test("test copies still open on Classic when nothing is remembered", async () => {
	const r = await run("feature-x.callmagnet-app.pages.dev", "");
	assertEquals(r.classes.size, 0);
});

Deno.test("sign-in tells the menu when the business switch is ON (owners only, not staff)", async () => {
	const js = await Deno.readTextFile("assets/js/dashboard.js");
	assert(/if \(clients\[0\]\.styles_on && !_staffMember && window\.cmStylesOn\) window\.cmStylesOn\(\);/.test(js), "dashboard.js calls cmStylesOn after sign-in");
});

Deno.test("no look's own menu still offers Winter (Carl, 21 Dec: it showed on every look except Classic)", async () => {
	for (const p of ["space", "nightsky", "doodles", "miami", "aurora"]) {
		const js = await Deno.readTextFile(`assets/js/pack-${p}.js`);
		assert(!js.includes('data-pack="winter"'), `${p} menu still has Winter`);
	}
});
