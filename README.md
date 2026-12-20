# CallMagnet

CallMagnet is a missed-call recovery platform for Australian small businesses. When a customer calls and can't get through, Twilio detects the missed call and automatically sends the caller an SMS within seconds containing a booking link. The link opens the business's branded **Middle Man** page where the customer can book, enquire, or submit a request. The business owner receives a push notification on their PWA and can view all submissions from their dashboard.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Cloudflare Pages (PWA + marketing site + Middle Man pages) |
| Backend | Supabase (PostgreSQL, Edge Functions, Storage) |
| SMS | Twilio (phone numbers, Studio flows, SMS API) |
| Push notifications | Progressier (PWA install + push) |
| Payments | Stripe (subscriptions, webhooks) |
| Email | Resend |

## Environment variables

The following secrets must be set in the Supabase vault before deploying edge functions:

| Variable | Used by |
|---|---|
| `TWILIO_ACCOUNT_SID` | Twilio SMS functions |
| `TWILIO_AUTH_TOKEN` | Twilio SMS functions |
| `TWILIO_FROM_NUMBER` | `send-twilio-sms` |
| `STRIPE_SECRET_KEY` | Stripe webhook handlers |
| `STRIPE_WEBHOOK_SECRET` | `stripe-payment-succeeded`, `stripe-subscription-deleted` |
| `RESEND_API_KEY` | All email functions |
| Internal cron authentication secret | Cron-triggered internal functions |
| `PROGRESSIER_APP_ID` | `send-client-notification` |
| `PUSHOVER_USER_KEY` | `send-pushover-alert` |
| `PUSHOVER_API_TOKEN` | `send-pushover-alert` |

## Deployment

All changes deploy directly to `main`. Cloudflare Pages rebuilds automatically on push.

Edge functions are deployed via the Supabase CLI:

```bash
supabase functions deploy <function-name>
```

## Themes (style packs) for the owner app

A theme is a complete new look for the owner app (app.callmagnet.com.au). It sits on top of the normal app ("Classic"). Two are live: **Winter** (pack 1, 20 Dec 2026, main a75f16d) and **Space** (pack 3, 20 Dec 2026, main 70777a1). This section is the framework: how themes work, the exact process that built both, and the checks that catch the known traps. Follow it step by step for every new theme.

### How it works

- **Classic does all the work.** `assets/js/dashboard.js` signs in, loads the business, and builds the real tiles (`#mmGrid .mm-tile`), the renewal days (`#renewalValue`) and the slide-out (`#mmPanel`). A theme never touches the database.
- **A theme is its own screen, never a recolour.** `assets/js/pack-<name>.js` builds a full-screen element (`#pkw` Winter, `#pks` Space) from the mock-up. MutationObservers copy into it from the hidden Classic screen:
  - the name (`#bizNameLarge`)
  - one theme tile per real tile: label, count, and `--mm-neon` / `--mm-neon-rgb`
  - the renewal text, shown only at 3 days or fewer
- **Taps go to the real thing.** A theme tile calls `.click()` on the matching real tile. That opens the real slide-out with real records, Done, remove and notes. A tap effect (such as Space's bubble pop) plays first, then the real click follows 0.7s later.
- **The slide-out is moved out of `#dash` to `<body>`** when the theme loads. If it stays inside `#dash`, iPhone Safari draws it under the theme screen. This is built into every theme.
- **Two files per theme.** Both load only the first time that theme is picked.
  - `assets/css/pack-<name>.css`: every selector starts with `html.pk-<name>` (a test enforces this). It hides Classic with `html.pk-<name> #dash>:not(.mm-panel):not(.mm-panel-overlay){display:none!important}` and restyles the slide-out and sign-in.
  - `assets/js/pack-<name>.js`: builds the screen, its menu and its effects.
- **The switch** is in `index.html` (the hidden menu script):
  - `PACKS = { winter: [css, js], space: [css, js] }` lists each theme's two files.
  - `apply(p)` loads a theme's files once, puts exactly one `pk-<name>` class on `<html>` and remembers it in `localStorage cm_pack`. Unknown names fall back to Classic.
  - `window.cmPack(p)` lets each theme's own menu switch looks.
- **Each theme's menu** lists Classic and every theme. Its tick follows the look on screen (`ticks()` runs on every look change), never the last tap inside that menu.
- **Who can see themes:** only phones with the menu on, meaning test copies (`*.callmagnet-app.pages.dev`) or a phone that opened `app.callmagnet.com.au/?menu=on`. Owners never load a theme. `tests/hidden-menu.test.ts` proves this.
- **Mock-ups** are in `docs/packs/`:
  - `NN-slug.html`: the pack shown in a phone frame
  - `themes/NN-slug.css`: that pack's look
  - `_base.html`: shared parts and effects, such as the bubble pop and `openP`
  - `THEME-GUIDE.md`: Carl's look rules
  - `packs.json`: numbers and names

### Decisions every theme must follow (Carl, 18-20 Dec 2026)

- Not on a theme screen:
  - Missed call patterns (email reports only)
  - the "Messages sent this month" counter
  - the Reset counter
  - Socials tiles
  - the "Pull every customer back" tagline
- Tiles are always 2 across, in the mock-up's shape, with the month centred at the tile bottom.
- Renewal box: bright red #FF2020 writing and border, pulsing, shown only in the last 3 days.
- No dark strip behind the logo. Content fades softly under it. The green line sweeps under the top bar.
- The gap between the business name and "Customer requests" is 40% smaller than the mock-up (`margin:5.3px 0 12px`).
- The 3-line menu sits right of Sign out and switches the whole theme. Classic is the "off" position.
- Card ✕ is red on white. The slide-out ✕ is white, 40px, 16px from the screen edge.
- Done is green #06D6A0, then red #E5484D. A done card has a red #CC0000 edge.
- Up to 20 tiles must scroll smoothly.
- Pack names: Winter = 1, Space = 3, Night Sky = 10, Doodles = 14, Miami = 15, Aurora = 18. First sign-in will open on Space (pack 3).

### The process (used for Winter and Space)

Each step has a gate. Don't start the next step until the gate is passed. Carl decides at every gate marked **Carl**.

| # | Step | Who | Gate / proof |
|---|---|---|---|
| 1 | **Read only.** Open the pack's mock-up `docs/packs/NN-slug.html` and its `themes/NN-slug.css`, plus any effect code it uses from `_base.html` (search the mock-up for its `--press`, its background and `openP`). List what the pack has, compared with Classic, in plain words. | Claude | **Carl** says yes to the list and any open choices (for example, keep the smaller name gap). |
| 2 | **Branch** `feature/pack-<name>` from `main`. | Claude | Branch exists. |
| 3 | **Copy the frame.** Copy the newest theme's two files and rename them (see the table below). Keep the frame parts. Replace only the look and the effects with the mock-up's. Copy effect code word for word where possible (the bear, the bubble pop). | Claude | `node --check` passes on the JS. |
| 4 | **Wire the menu.** Add the pack to `PACKS` and to `#cmMenuList` in `index.html`, and to the `data-pack` buttons in **every** theme's menu. Bump `?v=` on every file that changed. | Claude | Every menu lists every theme. |
| 5 | **Tests.** Extend `tests/hidden-menu.test.ts`: the files load once, only one `pk-` class at a time, the choice is remembered, owners never get it, and every CSS rule starts with `html.pk-<name>`. Run `deno test -A --no-check tests/` and `node scripts/check.mjs`. **Read the results before committing.** | Claude | All tests pass. |
| 6 | **Push the branch.** The test copy builds at `https://feature-pack-<name>.callmagnet-app.pages.dev`. Wait for "Deploy branch preview" to show success. | Claude | Build number on the test copy = the commit. |
| 7 | **Check at iPhone size** (402×874, then 375×812) with made-up data (snippet below). Use real taps, not script clicks, and run the checklist below. Fix anything found, then go back to step 5. | Claude | Every checklist line passes. Screenshot matches the mock-up. |
| 8 | **Carl checks on his iPhone** on the test copy, signed in with his test business. | **Carl** | "Looks right". If it's wrong and the computer can't show it, see "When it only fails on the iPhone". |
| 9 | **Pre-live checks:** `grep -c staging b.html cm1site/b.html` gives 0/0; the middleman files match (`cmp`); tests and checks pass; `main` can fast-forward; read the whole diff once more as a code review. | Claude | All pass. |
| 10 | **Carl types YES.** | **Carl** | The typed word YES, in this session. |
| 11 | **Go live:** `git push origin <sha>:refs/heads/main`. Wait for Automatic checks, Deploy app and Security Review to show success. Then check the live app: build number = `version.json`, the theme's files are served, owners see no theme, no menu and no strip. | Claude | All green and checked. |
| 12 | **Carl taps it on the live app** (`app.callmagnet.com.au/?menu=on`). | **Carl** | "It works". |
| 13 | **Log it:** a line in `.claude/progress-log.md` and in the status list in `CLAUDE.local.md`. | Claude | Done. |

### What to copy and rename

| Part | Winter | Space | New theme |
|---|---|---|---|
| Screen id | `#pkw` | `#pks` | `#pk` + letter |
| Class on `<html>` | `pk-winter` | `pk-space` | `pk-<name>` |
| Class prefix inside the screen | `w-` | `s-` | one new letter |
| Keyframe prefix | `pkw…` | `pks…` | `pk<letter>…` |
| Files | `pack-winter.css/js` | `pack-space.css/js` | `pack-<name>.css/js` |

**Keep these frame parts unchanged:**
- the screen build, top bar, Sign out and menu
- `show()`, `fit()`, `ticks()`
- `copyText()`, `copyTiles()`, `countUp()`
- the tile tap that clicks the real tile
- the slide-out move to `<body>`
- the renewal and footer markup
- the hide-Classic rule
- the reduced-motion block

**Change these to match the mock-up:**
- the colours and background
- the tile surface and shape
- the tap effect
- the slide-out look and timing
- the sign-in look
- any characters or effects (snow, bear, stars)

### Checks at iPhone size (step 7)

Paste this into the test copy's console. It pours made-up data into the real Classic parts, so the theme fills in:

```js
cmPack('<name>'); await new Promise(r=>setTimeout(r,1500));
document.getElementById('loginScreen').style.display='none';
currentClient={id:'00000000-0000-0000-0000-000000000000'};
document.getElementById('dash').style.display='block';
document.getElementById('bizNameLarge').textContent='Arcane Fairies';
document.getElementById('renewalValue').textContent='Tomorrow';
const N=['#00D4FF','#FF6B00','#39FF14','#FF10F0','#FFE600','#BF00FF'],R=['0,212,255','255,107,0','57,255,20','255,16,240','255,230,0','191,0,255'];
const g=document.getElementById('mmGrid'); g.innerHTML='';
N.forEach((c,i)=>{const t=document.createElement('div');t.className='mm-tile';t.style.setProperty('--mm-neon',c);t.style.setProperty('--mm-neon-rgb',R[i]);
  t.innerHTML='<div class="mm-tile-label">Tile '+i+'</div><div class="mm-tile-count">'+i+'</div>';
  t.addEventListener('click',()=>openMmPanel('Tile '+i,'Tile '+i,'x',c,'x',false,'phone'));g.appendChild(t)});
```

Checklist:
- The theme screen shows, Classic is hidden, and the background matches the mock-up.
- 6 tiles in 3 rows (2 across) at both 402 and 375 wide. Each tile shows its label, its number and the month.
- No Missed call patterns, counter, Reset, Socials or tagline.
- The red renewal box shows at "Tomorrow" and hides at "10 days".
- **Real tap** on a tile: the effect plays, then the slide-out opens. `document.elementFromPoint(innerWidth-40, innerHeight/2)` must be inside `#mmPanel` (the slide-out is on top).
- Slide-out ✕: 40px, and `innerWidth - closeButton.right` = 16. It closes the slide-out.
- Cards look like tiles, and a done card has a red edge. To test cards, fill `#mmPanelBody` with `buildMmCard(...)` using two made-up records, one with `done:true`.
- Menu: every theme is listed. Switch back and forth several times with real taps. The look on screen and the tick in **every** theme's menu always match.
- Classic comes back fully. The sign-in screen matches the mock-up (box, border, writing, button).
- Reset the browser size to desktop when finished.

### When it only fails on the iPhone

The computer browser isn't iPhone Safari. Winter's slide-out bug only showed on the iPhone.
1. Make a throw-away branch `debug/<name>-<problem>` from the theme branch.
2. Add an on-screen yellow tracker line. It shows each step of the tap: the finger down, the tile found, the slide-out open, and what is on top. See branch `debug/winter-tap`.
3. Carl taps and sends a screenshot of the line.
4. Fix the cause it shows on the debug copy. Carl confirms. Then copy only the fix (never the tracker) to the theme branch.
5. Never merge a `debug/*` branch.

### Problems found on Winter and Space (and the rule now)

| Theme | What went wrong | Why | Rule now |
|---|---|---|---|
| Winter | First build recoloured the Classic screen: 3 tiles a row, old shapes, removed parts still showing, no bear. Carl rejected it. | Coding started before reading the mock-up and the decisions. | Step 1: read only, list it, get Carl's yes. A theme is its own screen. |
| Winter | Tiles showed 3 per row. | Classic's grid goes 3 across above 400px wide. An iPhone 17 is 402 wide. | The theme has its own 2-column grid. Check at 402 and 375. |
| Winter | Claimed the counter had been removed by an earlier clean-up. | That clean-up was rolled back. | Check the live code, not the history. |
| Winter | The sign-in logo size was ignored. | An invalid `font:` shorthand (`… inherit`) drops the whole line. | Use separate font properties and confirm the computed style. |
| Winter | **Tile tap did nothing on iPhone** (fine on the computer). | The slide-out inside `#dash` was drawn under the theme screen in iPhone Safari. | Move `#mmPanelOverlay` and `#mmPanel` to `<body>` (now in the frame). Check with a real tap and `elementFromPoint`. |
| Winter | Gap change ("reduce by 40%"). | n/a | Measure the pixels before and after. Change one margin so everything below moves together. |
| Space | Slide-out ✕ sat 46px in from the edge. | Space's slide-out is 30px wider off-screen, but the header (the ✕'s box) already ends at the screen edge. | Measure `innerWidth - ✕.right` = 16. |
| Space | **The menu ticked the wrong theme** after switching from the other theme's menu. | Each menu only updated its tick on its own taps. | `ticks()` follows the look on screen and runs on every change (now in the frame). Check with real taps in both directions. |
| Space | A stored name like "constructor" counted as a theme. | `PACKS[name]` sees built-in names. | Use `PACKS.hasOwnProperty(name)`. |
| Both | Tests were committed while one was failing (chained commands). | Test, commit and push ran in one line. | Run the tests, read the result, then commit. |

### Speed notes

- Copying the newest theme's two files and changing only the look took Space from start to "looks right" in one pass. Winter took three passes.
- Pour in made-up data with the snippet, then check with real taps at both phone sizes **before** Carl looks. The ✕ position was caught this way. The menu tick problem would have been caught too, by the back-and-forth menu check, which is now on the checklist.
- Wait for the test copy build to show success before checking. Check that the build number matches the commit.

### Not built yet

- **Turning a theme on for a business** (rather than one phone) doesn't exist yet. Today the choice is stored per phone (`cm_pack`) and only with the menu on.
- Plan step 6 needs a per-business setting:
  - Turn it on for one business first, then everyone.
  - First sign-in opens on Space, then the owner's last choice.
- Charging for themes isn't built.
- The admin screens have no themes yet.

## License

Copyright (c) 2026 Nextpak Pty Ltd (ABN 78 686 984 789). All Rights Reserved.
