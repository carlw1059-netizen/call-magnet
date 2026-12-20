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

A theme is a complete new look for the owner app (app.callmagnet.com.au) that sits on top of the normal app ("Classic"). Winter (pack 1) was the first, live on 20 Dec 2026 (main a75f16d). This section explains how themes work and is the checklist for building the next one.

### How it works (read this first)

- **Classic stays underneath and does all the work.** `assets/js/dashboard.js` still signs in, loads the business, builds the real tiles (`#mmGrid .mm-tile`), the renewal days (`#renewalValue`) and the slide-out (`#mmPanel`). A theme never talks to the database.
- **A theme is its own screen, not a recolour.** `assets/js/pack-<name>.js` builds a full-screen element (Winter: `#pkw`) from the mock-up. It copies from the hidden Classic screen with MutationObservers:
  - the business name from `#bizNameLarge`
  - one theme tile per real tile: label, count, and `--mm-neon` / `--mm-neon-rgb` colours
  - the renewal text, shown only when 3 days or fewer are left
- **Taps go to the real thing.** A theme tile calls `.click()` on the matching real tile, so the real slide-out opens with real records, Done, remove and notes. The theme only restyles the slide-out with CSS.
- **Two files per theme, both loaded only when picked:**
  - `assets/css/pack-<name>.css`: every selector starts with `html.pk-<name>` (a test enforces this). It hides Classic with `html.pk-<name> #dash>:not(.mm-panel):not(.mm-panel-overlay){display:none!important}`.
  - `assets/js/pack-<name>.js`: builds the screen and adds the effects, such as snow and the bear.
- **The switch lives in `index.html`** (the hidden menu script after `#cmMenuList`):
  - `apply(p)` sets `localStorage cm_pack`, loads the two files once, and toggles the `pk-<name>` class on `<html>`.
  - `window.cmPack(p)` lets the theme's own menu switch back.
- **Who can see it:** only phones with the menu on, which means test copies (`*.callmagnet-app.pages.dev`) or a phone that opened `app.callmagnet.com.au/?menu=on`. Owners never load a theme. `tests/hidden-menu.test.ts` proves it.
- **Mock-ups** live in `docs/packs/`:
  - `01-frozen-pillow.html` and the other packs, `themes/*.css`, `_base.html`
  - `THEME-GUIDE.md`: Carl's look rules for every pack, such as tile colours, rims, the Done button and the close ✕
  - `packs.json`: pack numbers and names

  **Warning:** as of 20 Dec 2026 `docs/packs/` is only on Carl's computer, not in git.

### Decisions every theme must follow (Carl, 18 Dec 2026)

- Not on the theme screen:
  - Missed call patterns (email reports only)
  - the "Messages sent this month" counter and Reset counter
  - Socials tiles
  - the "Pull every customer back" tagline
- Tiles always 2 across, mock-up shape, month centred at the tile bottom.
- Tile words bright, bold, thin white outline.
- Renewal box: bright red #FF2020 writing and border, pulsing, shown only in the last 3 days.
- No dark strip behind the logo. Content fades softly under it.
- Card ✕ is red on white.
- The menu sits right of Sign out (Carl, 19 Dec). It switches the whole pack. Classic is the "off" position.
- Up to 20 tiles must scroll smoothly.
- Pack numbers: Winter = 1, Space = 3, Night Sky = 10, Doodles = 14, Miami = 15, Aurora = 18. First sign-in will open on pack 3.

### Recipe for a new theme (follow in order)

1. **Read first, build second.** Read:
   - the pack's mock-up in `docs/packs/`, plus `THEME-GUIDE.md`
   - the decisions above
   - the memory note on the dashboard redesign rules

   List the differences between the mock-up and Classic before writing code.
2. **Branch.** Make `feature/pack-<name>` from `main`. The push builds a test copy at `https://feature-pack-<name>.callmagnet-app.pages.dev`, which has the menu on.
3. **Copy Winter's two files** to `pack-<name>.css` / `pack-<name>.js`:
   - Rename `pk-winter` to `pk-<name>`, `#pkw` to the new id, and the `w-` class prefix.
   - Keep the parts every theme needs: the copy-tiles, copy-text, show/hide and fit logic, the tile tap, and the slide-out move (below).
   - Replace only the look and the effects with the mock-up's.
4. **Wire the menu** in `index.html`:
   - Add a `data-pack="<name>"` button to `#cmMenuList` and to the theme's own menu list.
   - Teach `apply()` to load the new pair of files, toggle `pk-<name>`, and remove the other packs' classes.
   - The second theme is when `apply()` should change from Winter-only to a short list of packs.
5. **Bump `?v=`** on both file links in `index.html` every time either file changes. The phone's cache keeps old files otherwise.
6. **Tests and checks:**
   - Extend `tests/hidden-menu.test.ts` so the new pack loads once, is remembered, never loads for owners, and every CSS selector starts with `html.pk-<name>`.
   - Run `deno test -A --no-check tests/` and `node scripts/check.mjs`.
7. **Compare with the mock-up at iPhone size:**
   - Use 402×874 (iPhone 17) and 375×812, pouring made-up data into the real Classic elements.
   - Check tiles 2 per row and nothing from the removed list.
   - Check that a **real tap** (not a script `.click()`) on a tile opens the slide-out **on top** (`document.elementFromPoint` at the panel's middle must be inside `#mmPanel`).
   - Check that Classic comes back from the menu.
8. **Carl checks on his iPhone** on the test copy, with a real test business. Then the pre-live checks:
   - staging grep 0/0
   - the middleman files match
   - tests and checks pass
   - code review
9. **Carl's typed YES:**
   - Fast-forward `main` (`git push origin <sha>:refs/heads/main`).
   - Wait for deploy, checks and security review.
   - Check the live files and build number.
   - Carl taps a tile on the live app.

### Mistakes made on Winter (do not repeat)

| What went wrong | Why | Rule now |
|---|---|---|
| First build painted Winter colours over the old Classic screen: 3 tiles a row, old shapes, Missed call patterns, counter and Reset still showing, no bear. Carl rejected it. | Started coding before reading the mock-up and the 18 Dec decisions. | A theme is its own screen built from the mock-up. Read the mock-up and the decisions first. |
| Tiles showed 3 per row. | Classic's grid switches to 3 columns above 400px wide. An iPhone 17 is 402 wide. | The theme sets its own 2-column grid. Test at 402 and 375 wide. |
| Said the counter had already been removed by a clean-up. | That clean-up (18 Dec) was rolled back at 17:01 and never redone. | Check the live code, not the history. |
| Sign-in logo stayed 20px. | `font:800 18px/1.2 inherit` is an invalid shorthand, so the browser silently ignored the whole line. | Use separate font properties. Confirm with the computed style. |
| Tests crashed ("window is not defined"). | Loading the theme JS needed `window` and a `body` in the fake test page. | The test's fake page has `window` and `body`. |
| **Tile tap did nothing on iPhone Safari** (worked on the computer). | The slide-out sat inside `#dash`. iPhone Safari drew all of `#dash`, slide-out included, under the theme screen (`z-index` 500). A yellow tap tracker on Carl's iPhone proved `open=true` with the theme on top. | The theme JS moves `#mmPanelOverlay` and `#mmPanel` to `<body>`. Check with a real tap and `elementFromPoint`. A script `.click()` skips this. |
| Couldn't see the iPhone bug on the computer. | The desktop browser isn't iPhone Safari. | Prove it on Carl's iPhone. If stuck, use a throw-away `debug/*` branch with an on-screen tracker (`debug/winter-tap`). Never merge it. |
| Spacing change request ("reduce the gap by 40%"). | n/a | Measure the pixels before and after, and change only that one margin so everything below moves together. |
| `/tmp` paths failed in Windows Python. | Git Bash `/tmp` isn't Windows `/tmp`. | Use a scratch folder inside the worktree and delete it after. |

### Not built yet

- **Turning a theme on for a business** (rather than one phone) doesn't exist yet. Today the choice is stored per phone (`cm_pack`) and only with the menu on.
- Plan step 6 needs a per-business setting:
  - Turn it on for one business first, then everyone.
  - First sign-in opens on pack 3, then the owner's last choice.
- The admin screens have no themes yet (later job).

## License

Copyright (c) 2026 Nextpak Pty Ltd (ABN 78 686 984 789). All Rights Reserved.
