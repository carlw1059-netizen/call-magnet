// Sign-in page must not scroll (Carl, 21 Dec: it scrolled on iPhone, in Safari and the home-screen app).
// It is pinned to the screen; only the tiles page scrolls. No look may un-pin it.
import { assert } from "jsr:@std/assert@1";

Deno.test("sign-in and forgot-password pages are pinned to the screen and cannot scroll", async () => {
	const css = await Deno.readTextFile("assets/css/dashboard.css");
	const m = css.match(/\.login-screen, \.forgot-screen \{([^}]*)\}/);
	assert(m, "sign-in rule found");
	assert(/position:\s*fixed/.test(m[1]) && /inset:\s*0/.test(m[1]), "pinned to the screen");
	assert(/overflow:\s*hidden/.test(m[1]), "no scrolling");
	assert(!/min-height:\s*100vh/.test(m[1]), "not taller than the screen");
});

Deno.test("no look un-pins the sign-in page", async () => {
	for (const p of ["space", "nightsky", "doodles", "miami", "aurora"]) {
		const css = await Deno.readTextFile(`assets/css/pack-${p}.css`);
		for (const r of css.matchAll(/:is\(\.login-screen,\.forgot-screen\)\{([^}]*)\}/g)) assert(!/position:/.test(r[1]), `${p} moves the sign-in page`);
	}
});
