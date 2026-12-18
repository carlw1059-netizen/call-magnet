// Sign-out fix (Carl, 19 Dec): signing out of a business and then signing in as
// car312 (admin) showed the old business's name and tiles, because sign-out
// left them on the page. Sign-out must now load a fresh page after signing out.
//
// Run: deno test -A tests/

import { assert, assertEquals } from "jsr:@std/assert@1";

const src = await Deno.readTextFile(new URL("../assets/js/dashboard.js", import.meta.url));
const s = src.indexOf("async function handleLogout(");
const handleLogoutSrc = src.slice(s, src.indexOf("\n}\n", s) + 2);

Deno.test("sign-out signs out first, then loads a fresh page", async () => {
  const calls: string[] = [];
  const el = () => ({ style: {}, value: "x", classList: { remove() {} } });
  const document = { getElementById: () => el() };
  const localStorage = { removeItem() {} };
  const sb = { auth: { signOut: async () => { calls.push("signOut"); } } };
  const location = { reload: () => calls.push("reload") };
  const fn = new Function("document", "localStorage", "sb", "location",
    `let mmRefreshInterval = null, currentClient = {}, _staffMember = null;
     function stopAutoRefresh() {}
     ${handleLogoutSrc}
     return handleLogout();`);
  await fn(document, localStorage, sb, location);
  assertEquals(calls, ["signOut", "reload"]);
});

Deno.test("sign-out still loads a fresh page if signing out fails", async () => {
  const calls: string[] = [];
  const el = () => ({ style: {}, value: "x", classList: { remove() {} } });
  const fn = new Function("document", "localStorage", "sb", "location", "console",
    `let mmRefreshInterval = null, currentClient = {}, _staffMember = null;
     function stopAutoRefresh() {}
     ${handleLogoutSrc}
     return handleLogout();`);
  await fn({ getElementById: () => el() }, { removeItem() {} },
    { auth: { signOut: async () => { throw new Error("offline"); } } },
    { reload: () => calls.push("reload") }, { warn() {} });
  assert(calls.includes("reload"), "no fresh page after a failed sign-out");
});
