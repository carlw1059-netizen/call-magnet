# How to write a pack theme

Each pack is `_base.html` plus one theme file, `themes/NN-slug.css`. `_build.py` puts the theme CSS at the end of the base `<style>`, so a theme only overrides. The base already gives every pack:
- the screens and markup
- count-up numbers, the month name on the tiles
- the springy press, the tilt and the glint
- the Done logic and the slide-out

Read `_base.html` first. Every class below is defined there.

## Classes you can style
- **App screens (login + dashboard phones):** `.app` (screen background), `.fx` (background effect layer, absolute, inset −20%; style it, or use `display:none`), `.scr`, `.dh` ("Customer requests" heading).
- **Tiles:** `.tile` (has `--n` = tile colour hex and `--nr` = "r,g,b"), `.tile::after` (glint), `.tile::before` (free to use), `.tl` label, `.tc` number, `.ts` month.
- **Slide-out:** `.pnl` (also has `--n`/`--nr`), `.ph`, `.pt`, `.ps`, `.px` (close ✕), `.pb`, `.rc` (request card), `.rc.is-done`, `.rh`, `.rt`, `.done`, `.done.on`, `.dis`, `.rr`, `.more`.
- **Login:** `.box`, `.logo`, `.box h2`, `.sub`, `.field label`, `.field input` (+ `::placeholder`, `:focus`), `.eye`, `.forgot`, `.back`, `.btn` (+ `::after` shine, `:active`), `.msg`.
- **Admin (laptop):** `.admin` (page background), `.ah` header, `.ah-t` title, `.abody`, `.search`, `.cgrid`, `.cc` client card, `.cc-name`, `.cc-owner`, `.cc-lab`, `.cc-det`, `.badge.active/.pending/.suspended/.plan`, `.ab` buttons (`.ab.activate`, `.ab.suspend`, `.ab.dash`, `.ab.edit`, `.ab.backb`, `.ab.ghost`, plain `.ab` = black), `.swrow`, `.sw i` track, `.sw b` knob, `.sw input:checked~i`.
- **Switches:** `body{--tilt:0}` turns the tilt off. `--spring` is the springy easing.

## Carl's rules (must all hold)
1. **Tile colours exact.** `.tl` and `.tc` stay `color:var(--n)` and must stand out. If you choose a light app background, protect readability, for example with a thin dark outline/shadow on the text. Dark backgrounds are preferred.
2. **Coloured rim.** Every tile has a rim on its top and left edges in `var(--n)`, replacing any white highlight rim.
3. **Slide-out cards match the tiles.** `.rc` uses the same surface as `.tile` plus a 2px all-round rim in `var(--n)`. Cards never move: no hover, press, tilt or animation. `.rc.is-done` has a red #CC0000 rim.
4. **Done button.** Green #06D6A0 with dark text, then red #E5484D with white text when `.on`. Shape may follow the style. Colours may not change.
5. **Close ✕.** `.px` is big (at least 38px) and must clearly stand out against the panel.
6. **Login writing.** All login writing is CallMagnet emerald #06D6A0: logo, heading, subtext, labels, typed text, faded-emerald placeholders, links and eye. The `.box` rim is emerald instead of any white rim. `.btn` text stays readable: dark on an emerald button, or emerald on a dark button.
7. **Admin is LIGHT.** A white or near-white work page, easy on the eyes. It's a calm, toned-down light version of the pack's style. Fixed button colours: `.activate` emerald #06D6A0, plain `.ab` black, `.suspend`/`.dash` red #CC0000, `.edit`/`.backb` blue #1D4ED8. Text must be dark and readable. A switch that is ON is emerald.
8. **Motion.** It must be purposeful and restrained: confirm the tap, never distract. Keep `prefers-reduced-motion` working; the base rule already covers it, so don't use `!important` animations that dodge it.
9. **Readable everywhere.** Body text contrast should be about 4.5:1 or better.

## File format
- Start with a one-line comment that names the style and its source.
- Plain CSS only. No `@import`, no external URLs or fonts. Inline SVG data URIs are fine.
- Aim for 40–120 lines.

# Round 2 (Carl, 18 Dec) — update every theme

The base now shows the **full live dashboard** at **live phone sizes**:
- top bar `.topbar` / `.topbar-logo` / `.logout-btn`
- `.biz-name`, `.biz-tag`
- `.sec-title` headings
- Customer requests tiles `#g6`
- the "Missed call patterns" fold `.heat`, `.heat-h`, `.heat-arrow`, `.hm`, `.hm i`
- Socials page tiles `#g6b`
- `.bottom` holding `.renewal` (`.renewal-l`, `.renewal-v`) and `.smsblock` (`.odo span`, `.odo i`, `.sms-l`, `.reset-btn`)
- footer `.foot`

Tiles are **2 per row**, with live sizes: radius 20, padding 20/16/36, min-height 110, label 14px italic serif, number 34px, month 11px.

For each theme:
1. **Background.** Decide the right app background for this style, for example pure black, live navy #0E1419, sunset or ice. Put one line at the top of the file: `/* Background: <choice> — <why, in plain words> */`. Make `.app` (and `.fx`, if used) match that choice.
2. **Live sizes.** Remove any rules that change tile **size or layout**: grid columns, padding, min-height, and the font sizes of `.tl`/`.tc`/`.ts`. The style's shape (radius), surface, rim, shadows and motion stay.
3. **Cards are tiles.** Slide-out cards are now `<div class="rc tile">` with the title in `.rt.tl`, so they automatically get the exact tile styling. Delete old `.rc` rules that make cards look different from tiles. If the tile surface is light, set `.pnl{--card-ink:#1a1d21}` (or similar) so the card text is readable. A `::before`/`::after` decoration on `.tile` also appears on cards. That's fine, unless it covers text. The rule checker fails if the card's background, border, radius or box-shadow differs from a tile's.
4. **New parts.** Style the new live parts in the pack's style: topbar surface, renewal strip, odometer, reset button and footer. Keep their live layout, sizes and order. Keep emerald text emerald. The Reset counter button stays burnt orange #CC5500.
5. **Light admin.** Leave it as it is, unless it breaks.
