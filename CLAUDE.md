# CallMagnet — CLAUDE.md

## NEVER-BREAK RULES
Do not remove, weaken or reword these without asking Carl first.
- SMS must never contain "callmagnet.com.au". B2B invisibility is absolute.
- iOS video must autoplay via canplay listener. Never call vid.play() outside canplay listener.
- Bump middleman.js version in BOTH b.html AND cm1site/b.html on every change.
- cm1site/b.html must always use absolute URLs.
- Never hard delete from clients table. Set account_status = 'cancelled' only.
- Unique constraints on clients must exclude cancelled rows (WHERE account_status != 'cancelled').
- Never delete any file, function, page, or database entry without first explaining what it is and asking Carl to confirm.
- Never commit or push to main directly. Work on a branch and push that branch only. Merge to main only after Carl has tested the preview and said YES. Until the preview exists, merge only after Carl says YES, and say plainly that it was not tested on a preview.
- A caller must never hear recorded audio anywhere in the call chain. The call ends silently and the SMS arrives.
- Never delete or move anything in the "Do not touch" list in CLEANUP.md.
- assets/js/middleman.js must match cm1site/assets/js/middleman.js exactly. Same for middleman.css.
- Never use the deploy override ("skip the checks" + OVERRIDE). Only Carl starts it, by hand.

### From ARCHITECTURE.md (word for word)
- Number porting permanently off the table   [ARCHITECTURE.md:146]
- iOS background video must autoplay without user gesture — never add touch-to-play. Never hide it with display none.   [ARCHITECTURE.md:147, display none added]
- Videos must be H.264, faststart-encoded, audio stripped, max 15MB   [ARCHITECTURE.md:148]
- Never change `middleman.js`, `b.html`, or `service-worker.js` to fix iOS autoplay   [ARCHITECTURE.md:150]

## Start of every session
Read SYSTEM-MAP.md first. Update it after every change.

## Output style
Write in plain English. Short sentences. One idea per sentence. Active voice.
No jargon. No filler. Stop when the answer is complete.

## Debugging rules
1. Never guess. Get runtime logs before fixing.
2. Never say "done" or "fixed" until the tests have run and passed. Show Carl the test output. If no test covers it, show other proof or get Carl's confirmation.
3. Circuit breaker: if a fix fails twice, stop, revert, explain in plain English what you think is wrong, and ask for real logs.

## Code rules
- Minimum code that solves the problem. Nothing extra.
- Touch only the file and function specified. No adjacent changes.
- Match existing style.

## Diagnosing a failed flow — do these first, in order
1. Query the clients row: pricing_package, is_test_account, account_status, stripe_customer_id, created_at.
2. Pull edge function logs for that exact timestamp.
3. Compare event time against git commit times — was the fix live when the test ran?
4. Fetch the live JS from app.callmagnet.com.au and confirm expected code is in it.
Only after all four: state root cause.

## Stack
- Frontend: Cloudflare Pages, deployed from GitHub — callmagnet.com.au, app.callmagnet.com.au, cm1.au
- Backend: Supabase production ref iskvvnhacqdxybpmwuni
- SMS/calls: Twilio | Payments: Stripe live | Email: Resend hello@callmagnet.com.au
- GitHub: carlw1059-netizen/call-magnet — main = production
- Languages: plain JavaScript/HTML/CSS front end (no framework, no build step).
- Edge functions: TypeScript running on Deno (Supabase Edge Functions).
- Database: PostgreSQL on Supabase.
- Tests: `tests/` folder, run with `deno test -A --no-check tests/`.

## Architecture rules
- Column is middle_man_slug, not slug.
- Before any merge to main: grep "staging" b.html cm1site/b.html — zero output required.
- Bump ?v= version string on every JS and CSS file that changed, in every HTML file that loads it.
- Admin (car312@hotmail.com) has no client row. loadDashboard must return true for admin without querying clients table.
- onAuthStateChange: check email against REAL_ADMIN_EMAIL before app_metadata. Email check first.
- Only the Activate button is green (emerald). Other action buttons: black. Suspend: red. Edit Client: blue.
- All admin back buttons go to / (main dashboard). Admin never redirects to a specific admin page on login.
- schedule-test.html must have an auth gate — same pattern as clients.html.
- is_test_account = true skips Stripe entirely, sets account_status = active. Turn it OFF to test Stripe flow.
- DeepSeek must never be used as the Claude Code backend.

## Working with Carl
- Carl has no coding background. Plain English only.
- Never ask Carl to manually edit files or navigate menus.
- Always provide complete command blocks ready to copy, or tell Carl to ask Claude Code.
- Never assume Carl can verify file contents. Claude reads, diagnoses, writes. Carl decides.
- Work on one file and one problem at a time.
- Before any fix: show the current code of the function, say in one sentence why it is broken, then fix it.
- After every passing change, commit to Git with a plain-English message.
- Before changing anything, tell Carl in plain English exactly what you are about to do, which files you will touch, and what success looks like. Then wait for his yes.
- Only do what Carl asked. Do not redesign, rename, tidy up, or fix anything else. If you spot something else, add it to the list in SYSTEM-MAP.md and leave it alone.
- If Carl's request could mean more than one thing, ask him. Do not guess.
- If you did something Carl did not ask for, undo it and tell him.
- When Carl corrects you on something, ask him whether to add it as a permanent rule in CLAUDE.md.
