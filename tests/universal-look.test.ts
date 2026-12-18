// Universal look (Carl, 18 Dec): every account gets the Arcane Fairies look.
// No revenue/SMS boxes, no Week/Month, no period arrows, no Refresh, no
// restaurant/hairdresser switch. Runs the real dashboard.js functions on a fake page.
//
// Run: deno test -A tests/

import { assert, assertEquals } from "jsr:@std/assert@1";

const src = await Deno.readTextFile(new URL("../assets/js/dashboard.js", import.meta.url));
const grab = (name: string) => {
  const s = src.indexOf(`function ${name}(`);
  assert(s !== -1, `${name} not found`);
  return src.slice(s, src.indexOf("\n}\n", s) + 2);
};

function fakeEl() {
  const cls = new Set<string>();
  return {
    style: { display: "" },
    classList: {
      add: (c: string) => cls.add(c),
      remove: (c: string) => cls.delete(c),
      toggle: (c: string, on?: boolean) => (on ?? !cls.has(c)) ? cls.add(c) : cls.delete(c),
      contains: (c: string) => cls.has(c),
    },
  };
}

function run(client: unknown, isAdmin: boolean, stored?: string) {
  const ids = ["hairdresserMetrics", "vtRestaurant", "vtHairdresser", "mmSection", "mmBioSection",
    "refreshBtn", "periodNav", "toggleRow", "verticalToggle"];
  const els: Record<string, ReturnType<typeof fakeEl>> = {};
  ids.forEach((i) => els[i] = fakeEl());
  const hero = fakeEl(), lbr = fakeEl();
  const document = {
    getElementById: (i: string) => els[i] ?? null,
    querySelector: (q: string) => q === ".hero" ? hero : q === ".log-booking-row" ? lbr : null,
  };
  const localStorage = { getItem: () => stored ?? null, setItem() {} };
  const fn = new Function("document", "localStorage", "currentClient", "_isAdminCached",
    `let mmRefreshInterval = null;
     ${grab("isAdminToggleUser")}
     ${grab("getDashboardMode")}
     ${grab("renderTilesForMode")}
     ${grab("refreshVerticalToggleVisibility")}
     renderTilesForMode(getDashboardMode());
     refreshVerticalToggleVisibility();`);
  fn(document, localStorage, client, isAdmin);
  return { els, hero };
}

const accounts: [string, unknown, boolean, string?][] = [
  ["restaurant business", { vertical: "restaurant", middle_man_enabled: true }, false],
  ["hairdresser business", { vertical: "hairdresser", middle_man_enabled: true }, false],
  ["business with Phone page off", { vertical: "hairdresser", middle_man_enabled: false }, false],
  ["admin, no business, switch left on hairdresser", null, true, "hairdresser"],
];

Deno.test("universal look: admin sign-in path sets the look before it returns", () => {
  const s = src.indexOf("async function loadDashboard(");
  const adminBranch = src.slice(s, src.indexOf("return true;", s));
  assert(adminBranch.includes("renderTilesForMode(getDashboardMode())"), "admin path never sets the look");
});

for (const [name, client, admin, stored] of accounts) {
  Deno.test(`universal look: ${name}`, () => {
    const { els, hero } = run(client, admin, stored);
    assertEquals(hero.style.display, "none", "revenue box shown");
    assertEquals(els.hairdresserMetrics.style.display, "none", "SMS/link boxes shown");
    for (const id of ["refreshBtn", "periodNav", "toggleRow"]) {
      assert(els[id].classList.contains("hidden"), `${id} shown`);
    }
    assert(!els.verticalToggle.classList.contains("visible"), "restaurant/hairdresser switch shown");
  });
}
