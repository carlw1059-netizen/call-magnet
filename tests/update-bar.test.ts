// Updates reach phones (Carl, 19 Dec): the update number is set by the deploy from the
// save's id, and the app shows "New version ready - tap to update" whenever the live
// version differs, checked on open and every time the app comes back on screen. Proven on a test copy with a second save, and on Carl's iPhone.
import { assert, assertEquals } from "jsr:@std/assert";

const read = (p: string) => Deno.readTextFile(p);

const buildStep = (yml: string) => {
	const m = yml.match(/- name: Set the update number[\s\S]*?(?=\n {6}- |\n*$)/);
	assert(m, "deploy must have the 'Set the update number' step");
	return m[0];
};

Deno.test("live and test-copy deploys both set the update number from the save's id", async () => {
	const live = buildStep(await read(".github/workflows/deploy-app.yml"));
	const prev = buildStep(await read(".github/workflows/deploy-preview.yml"));
	assertEquals(live, prev, "both deploys use the same step");
	assert(live.includes("GITHUB_SHA"), "uses the save's id");
	assert(live.includes("var BUILD="), "sets BUILD in index.html");
	assert(live.includes("version.json"), "writes version.json");
	assert(live.includes(">build "), "corner label shows the same number");
});

// Run the real update script from index.html with a pretend browser.
async function runScript(liveBuild: string) {
	const html = await read("index.html");
	const m = html.match(/<script>\s*(\(function\(\)\{\s*\/\/ Updates reach phones[\s\S]*?)<\/script>/);
	assert(m, "update script found in index.html");
	const added: { id?: string; textContent?: string }[] = [];
	const listeners: Record<string, () => void> = {};
	let fetches = 0;
	const fake = {
		document: {
			body: { appendChild: (el: { id?: string }) => added.push(el) },
			visibilityState: "visible",
			createElement: () => ({ style: {} }),
			addEventListener: (ev: string, fn: () => void) => (listeners[ev] = fn),
		},
		fetch: () => {
			fetches++;
			return Promise.resolve({ json: () => Promise.resolve({ build: liveBuild }) });
		},
		addEventListener: () => {},
	};
	new Function("document", "fetch", "addEventListener", "localStorage", "sessionStorage", m[1])(
		fake.document, fake.fetch, fake.addEventListener, {}, {},
	);
	await new Promise((r) => setTimeout(r, 0));
	const build = m[1].match(/var BUILD='([^']*)'/)![1];
	return { added, listeners, fetches: () => fetches, build };
}

Deno.test("same version: no bar", async () => {
	const html = await read("index.html");
	const build = html.match(/var BUILD='([^']*)'/)![1];
	const r = await runScript(build);
	assertEquals(r.added.length, 0);
});

Deno.test("newer version live: the tap-to-update bar shows, once", async () => {
	const r = await runScript("newer123");
	assertEquals(r.added.length, 1);
	assert(r.added[0].textContent!.includes("New version ready"), "bar text");
	r.listeners.visibilitychange();
	await new Promise((x) => setTimeout(x, 0));
	assertEquals(r.added.length, 1, "never two bars");
});

Deno.test("checks again every time the app comes back on screen", async () => {
	const r = await runScript("same-for-now");
	assert(r.listeners.visibilitychange, "listens for the app coming back");
	const before = r.fetches();
	r.listeners.visibilitychange();
	assertEquals(r.fetches(), before + 1);
});

Deno.test("no more 'check once and give up' skip", async () => {
	const html = await read("index.html");
	assert(!html.includes("localStorage.getItem(STORED_KEY)===BUILD"), "old skip removed");
});

Deno.test("build number sits in the bottom middle, above the iPhone home bar (Carl, 19 Dec)", async () => {
	const tag = (await read("index.html")).match(/<div id="buildStamp" style="([^"]*)"/)![1];
	assert(tag.includes("left:50%") && tag.includes("translateX(-50%)"), "centred");
	assert(tag.includes("safe-area-inset-bottom"), "clear of the home bar");
	assert(!tag.includes("right:"), "no longer pinned to the corner");
});
