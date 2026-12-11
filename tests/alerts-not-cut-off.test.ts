// Alerts must not be cut off (bug B12).
// These helpers reply to the page first, then send alerts in the background.
// A background send that is not wrapped in EdgeRuntime.waitUntil can be
// stopped by Supabase before it leaves. So a bare "fetch(" statement
// (one nobody awaits or wraps) is not allowed in these files.
//
// Run: deno test -A tests/

import { assert } from "jsr:@std/assert@1";

const files = [
  "log-middle-man-tap",
  "submit-middle-man-form",
  "send-client-notification",
];

for (const name of files) {
  Deno.test(`${name}: every background send waits until it finishes`, async () => {
    const src = await Deno.readTextFile(
      new URL(`../supabase/functions/${name}/index.ts`, import.meta.url),
    );
    // A fetch( at the start of a line is fine only when the line above opens
    // EdgeRuntime.waitUntil( — that is how the formatter lays out the wrapper.
    const lines = src.split("\n");
    const bare = lines.filter((l, i) =>
      /^\s*(void\s+)?fetch\(/.test(l) &&
      !lines[i - 1]?.trimEnd().endsWith("EdgeRuntime.waitUntil(")
    );
    assert(bare.length === 0, `unwrapped background send: ${bare.join(" | ")}`);
  });
}
