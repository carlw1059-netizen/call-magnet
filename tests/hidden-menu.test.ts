// Hidden 3-line menu (Carl, 19 Dec): owners never see it. It shows only on test copies
// (<branch>.callmagnet-app.pages.dev) and on a phone that opened the secret ?menu=on address.
import { assert, assertEquals } from "jsr:@std/assert";

async function run(host: string, search: string, stored: Record<string, string> = {}) {
	const html = await Deno.readTextFile("index.html");
	const m = html.match(/<script>\s*(\(function\(\)\{\s*\/\/ Hidden menu[\s\S]*?)<\/script>/);
	assert(m, "hidden menu script found in index.html");
	assert(html.includes('id="cmMenu" hidden'), "menu starts hidden in the page");
	const el = () => ({ hidden: true, onclick: null as null | ((e: unknown) => void), setAttribute() {} });
	const els: Record<string, ReturnType<typeof el>> = { cmMenu: el(), cmMenuBtn: el(), cmMenuList: el() };
	const store = { ...stored };
	const localStorage = {
		getItem: (k: string) => store[k] ?? null,
		setItem: (k: string, v: string) => { store[k] = v; },
		removeItem: (k: string) => { delete store[k]; },
	};
	const docClicks: (() => void)[] = [];
	const document = { getElementById: (id: string) => els[id], addEventListener: (_: string, f: () => void) => docClicks.push(f) };
	new Function("location", "localStorage", "document", m[1])({ hostname: host, search }, localStorage, document);
	return { shown: !els.cmMenu.hidden, els, store, docClicks };
}

Deno.test("owners on the live app never see the menu", async () => {
	assertEquals((await run("app.callmagnet.com.au", "")).shown, false);
	assertEquals((await run("callmagnet-app.pages.dev", "")).shown, false);
});

Deno.test("test copies always show the menu", async () => {
	assertEquals((await run("feature-hidden-menu.callmagnet-app.pages.dev", "")).shown, true);
});

Deno.test("secret ?menu=on turns it on for this phone, ?menu=off turns it off", async () => {
	const on = await run("app.callmagnet.com.au", "?menu=on");
	assertEquals(on.shown, true);
	assertEquals((await run("app.callmagnet.com.au", "", on.store)).shown, true, "stays on next visit");
	const off = await run("app.callmagnet.com.au", "?menu=off", on.store);
	assertEquals(off.shown, false);
	assertEquals((await run("app.callmagnet.com.au", "", off.store)).shown, false, "stays off next visit");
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
