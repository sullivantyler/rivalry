# RIVALRY design system

Owner: frontend. Backend, models and data contracts belong to the Codex track. This file is the contract between the two: anything visual follows it, anything analytical is passed in as data.

Reference implementation: `design/prototype/index.html` (single file, no build, open it in Chrome). Every token, component and rule below exists there and can be lifted into `dist/`.

## 0. What ships today (December 2026)

The prototype below is the origin of the look. The live product has since settled into one consistent style, "the Home style", and this section is the current truth where it differs from later sections.

**Look.** Graphite page, ice-blue accent (`--rv-ice`), glass-material cards and hero panels with a 1px rim and soft inner highlight. Every top-level page opens with the same hero (`.rv-lh`: small caps kicker, large Archivo title, one sentence, a strip of four stat tiles) followed by pill controls. Cards use `--rv-r-card` (22px) or 20px for panels; controls are 999px pills.

**Shared pieces (all live in `dist/`):**

| Piece | Where | Use |
|---|---|---|
| Page hero | `.rv-lh` / `.rv-mh` (`rv-home.css`) | Markets, D/ST & Kicker, League history, Playoffs, Matchups. Four tiles, never more. |
| Pill controls | `.market-controls select`, `.rv-seg` (`rv-polish.css`) | Selects are glass pills. Two-way and three-way switches are `.rv-seg` radio groups. |
| Filter pills | `.market-filter` (`rv-polish.css`) | CSS-only radios; `:has()` hides non-matching items. No script state, resets on re-render. |
| Player card | `.rv-player-card.rv-pc` (`rv-player-card.css`) | Roster, Players, D/ST and kicker grids. Defense and kicker cards reuse it with the team logo as the art. |
| Popup | `#dialog.rv-player-dialog` | Player profile, game popout and D/ST & kicker forecast. Same hero, tab bar and stat strip. |
| Week bars | `dist/rv-bars.js` | Reads the game-log table the profile already renders and prepends bars. |
| Venue wording | `dist/venue.js` | One place for roof and venue labels. |

**Stylesheet order** (`dist/index.html`): `courtside`, `reference`, `polish`, `premium`, `rivalry-ui`, `rv-tokens`, `rv-player-card`, `rv-home`, `rv-polish`, `rv-kdst`. Later files win. New work goes in the `rv-*` files only; the first five are legacy and are only trimmed, never extended. `rv-polish.css` holds cross-page refinement (materials, hover and press feedback, filters, popup overrides); `rv-kdst.css` holds the D/ST & Kicker page.

**Motion today.** Popups (player, game, D/ST, compare) open and close instantly. There is no card-to-profile expansion, sheet slide-in or blurred backdrop; they were removed because they lagged on phones. Press feedback (`:active` scale), the week-pill thumb, score rolls and bar growth remain. Anything new must respect `prefers-reduced-motion` and must not animate on open or close of a popup without the owner asking.

**Dropped from the prototype, not shipped:** the shared-element flight and `#ghost` clone, `Spring()` as a JS primitive, `lensFilter` refraction, `RIVALRY.registerPanel`, and the 340px intelligence column. Sections 4 to 6 describe the prototype; read them as intent, not as a description of `dist/`.

**Labels.** "Projection evidence" is called "Matchup breakdown" on D/ST and kicker forecasts. Games that have finished show actual points and the pregame projection side by side, labelled "Actual points" and "Projected".

## 0b. v2 redesign layer (December 2026)

`dist/rv-v2.css` loads last and is the current look. Rollback point: tag `pre-redesign-2026-12` (local) and branch `backup/pre-redesign-ui` (pushed), both at the commit before this layer.

- **Planes, not boxes.** Panels, tables, ladders and lists are flat `--v2-plane` surfaces with 1px hairlines; rows are divided by hairlines instead of stacked as bordered cards. Glass stays on floating controls only (top bar, week pill, segmented controls, mobile dock).
- **Hero.** One lead figure (first tile, ice, large) plus three supporting tiles separated by hairlines; the tile content and wording are unchanged.
- **Type.** Tracking and leading follow size: titles `-0.035em` at line-height 1, section titles `-0.02em`, body 0. Numbers are tabular. Scale: 12 / 13 / 15 / 20 / 28 / `clamp(40px, 5.6vw, 68px)`.
- **One active state.** Solid `--rv-ice` with dark ink on every segmented control, tab, week pill and toggle.
- **Contrast.** Inside the app shell `--rv-ink-3` is `#6b7890` (the old `#4d586a` was about 2.7:1 on graphite and is kept only inside protected cards).
- **Protected cards.** Player cards, NFL slate cards and D/ST & kicker cards are not restyled. The redesign changes the `--rv-*` tokens only inside `.premium-app`, and a "card scope" block restores the original values for `.rv-pc`, `.rv-player-card` and `.rv-market-card`. `tests/redesign.test.mjs` checks this. Computed styles of every card element were compared before and after: identical except a 1px grid-column width on the D/ST page, which comes from the container.
- **Motion.** Popups still open and close instantly with no blurred backdrop. Press feedback is `scale(.97)` on pointer-down; the week thumb uses a critically damped ease (no overshoot). Reduced-motion, reduced-transparency and more-contrast all have fallbacks.
- **Liquid Glass.** The desktop sidebar floats (inset 12px, 30px radius): translucent fill over `blur(28px) saturate(1.9)`, a bright-to-clear rim gradient, inner highlights and a specular spot that follows the pointer (`dist/rv-glass.js`, off under reduced motion and on touch). The active nav item is a glass lens capsule. The search pill, week pill and top-bar buttons share the material. A quiet fixed ambient colour field sits behind it so the glass has something to refract; content planes stay near-opaque. Reduced-transparency swaps it for solid `#18212e`. Popups stay instant with no blurred backdrop, and the phone drawer and dock are unchanged.
- **Refraction.** On Chromium the sidebar bends what is behind it: `dist/rv-lens.js` paints a displacement map for the sidebar's exact rounded rectangle and feeds it to `feDisplacementMap` through `backdrop-filter:url(#rv-lens-sb)` (flat in the middle, strongest at the rim). A fixed vivid field (gradient band, ring) sits behind the glass so there is something to bend. Other engines, reduced motion/transparency and phones keep the plain glass. The page, feed, roster and popups have no visible scrollbars (scrolling still works). Home: the content column is capped at 1680px and the feed sits at the right edge (`clamp(300px,20vw,350px)`).
- **Phone.** Floating dock in the thumb zone with safe-area insets, 16px inputs (no iOS zoom), 44px targets, two-column manager grid.

## 0c. v3 "Azure" and The Field (December 2026)

Supersedes 0b. `dist/rv-v2.css`, `rv-glass.js` and `rv-lens.js` are gone. Stylesheets after the legacy ones: `rv-v3-base` (tokens, type), `rv-v3-shell` (sidebar, top bar, week control), `rv-v3-pages` (heroes, controls, grouped surfaces, tables), `rv-v3-polish` (neutral planes, white capsules, phone dock, accent themes), `rv-v3-entry` (league picker, popups, toast), `rv-field` (The Field). Restore points: tags `v3-0-prototypes` to `v3-6-*`, listed with their commits in `docs/V3-ROADMAP.md`.

- **Canvas.** True black, neutral greys (`--rv-bg-2/3`, `--v3-plane`), one blue (`--rv-ice` #0a84ff for text and links, `--v3-fill` #0071e3 behind white text). The single large figure on a page uses `--v3-lead`.
- **Selected state.** A white capsule with black ink (`--v3-sel`), everywhere: week control, segmented controls, tabs, radio segments, section tabs. Blue is only for the main action, links, focus and the lead figure.
- **Type.** System UI stack (SF on Apple devices, Geist elsewhere). Titles `clamp(2.75rem,6vw,4.75rem)` at -0.045em and line-height .98; section titles 1.75rem at -0.03em; body 15px; labels 11 to 12px uppercase at .07 to .12em. Bigger means tighter.
- **Materials.** Following Apple's HIG: glass is the functional layer only (top bar, week control, phone dock, the Field scoreboard, toast). Content sits on flat planes with hairlines.
- **Contrast.** `tests/redesign.test.mjs` computes WCAG ratios; every ink token passes 4.5:1 on every surface, white on `--v3-fill` passes, the capsule passes.
- **Accent themes.** `html[data-rv-theme=mint|gold]` swaps `--rv-ice`, `--v3-fill`, `--v3-lead`, `--v3-on`. Cards keep their original ice. Picker lives in the page footer (`rv-chrome.js`), choice stored per device.
- **The Field** (`rv-field.js`, `rv-field.css`). Both lineups on a tilted pitch, home on the near half. `fieldLayout` is pure and tested. Tokens stand upright on the plane (counter-rotation). Gold ring and pill mark each side's top scorer; red badge marks injury status; bench sits in a sideline strip. Pointer tilt is off for reduced motion and touch. Used on Home, the Matchups feature, and the box-score popup.
- **Phone.** The brand in the top bar becomes the page title once the hero scrolls away. iOS standalone meta (black translucent status bar, safe-area inset on the bar).

## 1. Principles

1. **Content is the surface, glass is the control.** Cards, tables and charts sit directly on the graphite page. Glass is only for things that float above content: navigation, segmented selectors, scroll controls, popovers, tooltips, tab bars, close buttons.
2. **Planes and hairlines, not boxes.** Group with space and a 1px `--line`. A bordered rounded rectangle needs a reason. The only recurring "object" in the product is the player card.
3. **Every number states its source.** See section 3. Nothing unverified looks verified.
4. **Motion confirms, never decorates.** Respond on pointer-down, animate with interruptible springs, and never delay content to play an animation.
5. **Mobile is a product, not a breakpoint.** Sheets, floating tab bar, safe areas, thumb reach.

## 2. Tokens

Defined in `:root` of the prototype. Use the names, not the hex values.

| Role | Token | Value |
|---|---|---|
| Page | `--bg-0 … --bg-3` | `#06080d`, `#0a0e15`, `#10161f`, `#18202c` |
| Text | `--ink-0 … --ink-3` | primary, secondary, tertiary, disabled |
| Hairline | `--line`, `--line-2` | 9% and 16% ice-white |
| Accent | `--ice` | `#8ed4ff`. One accent. Used for selection, links, live emphasis, market data. |
| Semantic | `--good --warn --bad` | status only, never decoration |
| Provenance | `--src-market --src-sleeper --src-model` | see section 3 |
| Display type | `--f-display` | Archivo (variable width). Names, scores, big figures. Use `font-variation-settings:"wdth" 78–100`, tabular numerals. |
| UI type | `--f-ui` | Geist |
| Radius | `--r-card:22px --r-panel:30px` | pills use 999px |
| Spring | `--spring` | CSS `linear()` spring for press and hover |

**Team colour.** Each NFL team has one display tint (`TEAM[abbr].c`) tuned to read on graphite, not the official hex. Team colour appears only inside a player card, the profile hero and logos. It never colours UI chrome.

**Type scale.** 12 / 13 / 15 (body) / 19 / 22 (section) / 25–30 (figures) / 38 (greeting) / 64–68 (score, profile name).

## 3. Provenance (non-negotiable)

Three kinds of numbers exist. They are always labelled with the `.src` badge and never share a colour or shape.

| Source | Badge | Shape | Meaning |
|---|---|---|---|
| Market | `<span class="src market">` | solid square, ice | Observed from sportsbooks: lines, totals, props, implied totals. |
| Sleeper | `.src.sleeper` | hollow ring, grey | Sleeper scoring and Sleeper projections. |
| RIVALRY model | `.src.model` | dashed diamond, sand | Independent predictions. Always paired with `.xp` (Experimental) until an accuracy record exists. |

Rules: shape and label carry the meaning, colour only reinforces it (colour-blind safe). A model number is never the largest element in a row that also holds a market or Sleeper number. When a model has no published accuracy, say so in text beside the number. Charts use the same marks: ring = Sleeper, square = market, dashed diamond = model.

## 4. Liquid Glass

Class `.glass`, plus `data-lens` where refraction is wanted.

Layers, bottom to top:
1. Backdrop: `blur(20px) saturate(1.8) brightness(1.08)` over a 34% graphite tint.
2. Refraction (Chromium only, `data-lens`): `lensFilter(w,h,r,bezel,px)` paints a displacement map on a canvas for the element's exact rounded rectangle and feeds it to `feDisplacementMap` through `backdrop-filter:url(#…)`. Content bends along the rim as it slides underneath. Rebuilt by `ResizeObserver`, cached by size. Other engines keep layers 1, 3, 4.
3. Rim: 1px gradient border (bright top-left, ice bottom-right) via masked `::before`, plus an inner top highlight.
4. Specular: `::after` radial highlight that follows the pointer (`--mx/--my`).

Use glass for: top bar pills, week selector, segmented controls, tab bar, scroll buttons, popovers, chart tooltips, close buttons.
Never for: cards, rows, table bodies, hero, feed items.
Always provide the fallback: `prefers-reduced-transparency` swaps to a solid `#1a2432`. Text on glass must keep 4.5:1 against the lightest thing that can pass beneath it; the tint and blur are what guarantee this, so do not lower them to show off refraction.

## 5. Motion

- `Spring(value, {k, c})` is the only animation primitive for position, size and shape. It is interruptible (re-targeting keeps velocity) and accepts a hand-off velocity from a gesture.
- Defaults: UI thumb `k260 c22` (slight overshoot, stretches with velocity), sheet `k190 c25`, drag-dismiss `k300 c30`.
- CSS transitions use `var(--spring)` for press and hover (`:active` scales to .96–.97, applied on pointer-down, not on release).
- Shared element (prototype only, not shipped): the card's stage (portrait and logo) flies to the profile hero by transform only; the panel reveals through an animated `clip-path` from the card's rectangle. A clone of the card (`#ghost`) cross-fades out over the first 25% so there is no pop.
- Live data change: number rolls (`.roll`), the card gets a one-shot ice inset flash (`.flash`), the score gets a soft bloom (`.bump`), the feed gets a new item. No sound, no shake.
- Loading uses `.sk` skeletons on the real elements, so layout does not shift. Never delay data to show them.
- `prefers-reduced-motion`: `Spring` jumps to its target and CSS durations collapse.

## 6. Components

| Component | Where | Contract |
|---|---|---|
| `seg(host, [[value,label]…], value, onChange)` | week selector, feed tabs, profile tabs, mobile tab bar | Glass pill with a spring thumb. Labels may be HTML. |
| `card(player)` | lineup | 176×262. Team gradient, logo at 30% bleeding off the top-right, jersey number at 10%, portrait cutout bottom-anchored with a fade into the name plate, first name small over a condensed uppercase surname, opponent and kickoff or clock, points (live/final) or projection (scheduled, dimmed). Injury chip top-right. |
| `stage(player)` | card and profile | Logo, number, portrait. Same markup at both sizes so it can be shared between them. |
| Profile panel | `openProfile(id, cardEl)` | Desktop: centred 1180px panel. Mobile: full-height bottom sheet with drag-to-dismiss and velocity hand-off. |
| `RIVALRY.registerPanel(id, label, (player, data) => html)` | profile tabs | Adds a tab. Panels get the shared tab bar, `.blk` sections, `.src` badges, `.stat-note`. Waiver/FAAB, trade value, injury intelligence and playoff outlook plug in here. |
| `three(player, data)` | projection sources | One number line comparing Sleeper, market-implied and model values with the historical p10–p90 band. Reuse for D/ST and kicker weekly projections. |
| `scrub(host, n, xAt, yAt, tipFn)` | every chart | Pointer scrubbing, snap-to-point, glass tooltip. Works on touch with `touch-action:pan-y`. |
| `drawTrend`, `drawMove`, `drawWP` | charts | Reference implementations: bars with projection rings, stepped line with reference line, area with live end-point. |
| `.fitem` | feed | Icon, source badge, time, one sentence, optional action. `.pri` marks the single thing that needs attention. |
| `.vit` / `.grid4` | stats | Label above, figure below, hairline dividers. No boxes. |
| `.stat-note` | explanations | Quiet inset for methodology and caveats. |
| `.pop` | popovers, search | Glass sheet anchored to its trigger. |

### Planned features mapped to existing parts

- **D/ST and kicker rankings:** list of `.game`-style rows with a `three()` strip per row, expandable `.stat-note` for the explanation, floor/median/ceiling from p10/p50/p90.
- **Playoff planner heatmap:** new `heat()` component using the team tint scale and the same `scrub()` tooltip. Confidence shown with the `.xp` badge and a width-encoded band, not opacity alone.
- **Historical model accuracy:** a `drawTrend` variant, placed in the Markets tab and in the model popover.
- **Waiver/FAAB, trades, simulations:** register as profile panels and as feed item types. No new navigation chrome.

## 7. Layout

- Desktop ≥1041px: 232px rail, content column, 340px intelligence column. The top bar floats (sticky, gradient scrim at 50% so content visibly passes beneath the glass).
- Mobile ≤1040px: floating glass tab bar, compact header, single column, 16px gutters, `env(safe-area-inset-*)` on top bar, tab bar and sheet.
- Horizontal scrollers: native scroll with snap, floating glass buttons that appear only when scrolling is possible in that direction, edge fades, mouse drag with inertia.
- Touch targets ≥44px. Cards are tap targets of 164×248.

## 8. Data contract for the frontend

The prototype's `PL`, `GAMES`, `STAND`, `FEED` are illustrative fixtures and must never ship. Production binds the same shapes to existing API data:

- Player: `id, first, last, pos, team, num, espn_id, slot, injury, status(live|final|sched), pts, proj, clock/kickoff, opp, home`
- Game: `away, home, spread, favourite, total, kickoff, live clock`. Implied team totals are derived from spread and total, not stored.
- Profile: weekly points with Sleeper projection, percentiles, prop lines with history, injury report and practice log, game log.
- Provenance is a required field on every figure the UI renders.

**Portraits.** Today `headshotUrl()` returns Sleeper `thumb/{id}.jpg`, a small square JPEG with a background; it cannot be cut out. Use the transparent PNG `https://a.espncdn.com/i/headshots/nfl/players/full/{espn_id}.png`, with `espn_id` taken from the Sleeper player record. Keep the silhouette stand-in for missing images (the prototype swaps it out on `load`). Defence cards use the team logo as the portrait.

## 9. Working agreement

- Frontend work is committed to `main` (deployed automatically) and touches `dist/*.css`, markup and presentational JS only. It does not edit predictive code (`kdst-model.js`, `kdst-evaluation.js`, training scripts, model data), `worker/`, `drizzle/` or API shapes.
- New UI reads existing API output. If it needs a field that does not exist, ask for it; do not compute it in the UI.
- Verify by rendering (Playwright screenshots at 1440×900 and 390×844) before and after every UI change. For a refactor or CSS clean-up, screenshot every page and dialog with external requests blocked and animations off, then pixel-compare before and after; the result must be identical.
- Pure logic that a page needs (filters, sorting, flags, chart rows) lives in its own module under `dist/` so it can be tested without a browser (`market-slate.js`, `player-rows.js`, `rv-bars.js`, `kdst-research-ui.js`).
- When the design system changes, change this file in the same commit.
