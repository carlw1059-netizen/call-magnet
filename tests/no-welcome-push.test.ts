// No "Thanks for subscribing!" push (Carl, 18 Dec): OneSignal's built-in welcome
// notification must be switched off; the rest of the OneSignal setup stays.
// Run: deno test -A --no-check tests/

import { assert } from "jsr:@std/assert@1";

const html = await Deno.readTextFile(new URL("../index.html", import.meta.url));
const init = html.match(/OneSignal\.init\(\{([\s\S]*?)\}\);/)?.[1] ?? "";

Deno.test("OneSignal welcome notification is switched off", () => {
	assert(init, "OneSignal.init not found in index.html");
	assert(/welcomeNotification:\s*\{\s*disable:\s*true\s*\}/.test(init), "welcomeNotification is not disabled");
});

Deno.test("rest of the OneSignal setup is unchanged", () => {
	for (const keep of [
		'appId: "1ca48908-7d62-4a43-b749-30324e351202"',
		'safari_web_id: "web.onesignal.auto.61cc1b76-79db-483e-a0b9-263210abb193"',
		'serviceWorkerPath: "service-worker.js"',
		'serviceWorkerParam: { scope: "/" }',
	]) assert(init.includes(keep), `init lost ${keep}`);
	assert(html.includes("window.dispatchEvent(new Event('cm-onesignal-ready'))"), "ready signal lost");
});
