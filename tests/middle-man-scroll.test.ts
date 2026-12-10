// The Middle Man admin page must open at the top.
// switchSocialTab runs on page load. If it calls scrollIntoView, the browser
// scrolls the whole page down to the Socials tabs. It must only slide the
// tab strip sideways (scrollLeft), like the Customer Buttons tabs do.
//
// Run: deno test -A tests/

import { assert } from "jsr:@std/assert@1";

const src = await Deno.readTextFile(
  new URL("../assets/js/middle-man-admin.js", import.meta.url),
);
const start = src.indexOf("function switchSocialTab(");
const body = src.slice(start, src.indexOf("\n}\n", start));

Deno.test("switchSocialTab never scrolls the whole page", () => {
  assert(start !== -1, "switchSocialTab not found");
  assert(!body.includes("scrollIntoView"), "switchSocialTab calls scrollIntoView, which scrolls the page");
});
