---
name: rivalry-ui-check
description: Verify a RIVALRY frontend change by building it, screenshotting every page, Playoffs tab and the box-score popup at desktop (1440x900) and phone (390x844) in the sample league, stress-testing long team names, running the tests and reading the results before anything is committed or pushed. Use this skill after ANY change to dist/ (CSS, app.js, rv-*.js, rv-*.css), whenever the user says "check the UI", "screenshot it", "does it look right", "make sure nothing broke", "refine/polish/redesign" a page, or before pushing or deploying frontend work, even if they never mention screenshots. Also use it for the zero-pixel-diff check that AGENTS.md requires before a CSS clean-up.
---

# RIVALRY UI check

`AGENTS.md` makes a frontend change "done" only after tests pass, the build runs, and the result has been looked at. This skill is the looking-at part. Seeing the page catches things tests cannot: text running under a neighbouring column on phones, a stray "?" in copy, a card grid with one orphan, a popup that clips.

## Steps

1. **Build and test first.** Run `npm test` (it builds) and confirm `# fail 0`. Do not screenshot a build that fails its tests.
2. **Serve the app.** Start `node server.mjs` in the background if nothing answers on `http://127.0.0.1:4173/`. Stop only the server you started.
3. **Capture.** From any directory:
   ```
   node <skill-dir>/scripts/shoot.cjs <outdir> [--pages matchups,lab] [--stress]
   ```
   - Put `<outdir>` in the session scratchpad, not the repo.
   - Without `--pages` it covers every page plus all six Playoffs views (Overview, Scenarios, Title odds, Rooting guide, Clinching, What-ifs) and the box-score dialog. Pass `--pages` when only one page changed; capture everything when shared CSS (`rv-tokens`, `rv-polish`) changed.
   - `--stress` replaces team names with a long, realistic one and reports any element that overflows the viewport. Use it for anything that renders names or labels.
   - External requests are blocked and motion is reduced, so Sleeper portraits and logos will be absent. That is expected; they can only be checked on the live site.
4. **Look at the screenshots** with the Read tool, desktop and phone. For each, ask: does anything overlap, clip or overflow; is any section empty or orphaned; do the hero and pill controls still match the Home style in `DESIGN_SYSTEM.md` section 0; is text readable at phone size. Full-page phone shots show the fixed bottom dock floating mid-page. That is a screenshot artifact, so ignore it.
5. **Fix, rebuild, re-shoot** until the screenshots and the `page errors: []` lines are clean.
6. **Report honestly.** Say which pages and sizes you looked at, what you changed because of what you saw, and what you could not check (live data, real device, screen reader).

## Zero-pixel-diff check (CSS clean-ups)

`AGENTS.md` requires an identical result before and after a CSS refactor. Capture a baseline set before editing, make the change, capture again, then:

```
node <skill-dir>/scripts/shoot.cjs --compare <before> <after>
```

It prints every screenshot that differs or is missing. Treat any difference as a regression until explained.

## Rules this skill must not break

- Popups open and close instantly. Do not add open/close animation or a blurred backdrop to make a screenshot look nicer.
- New styling goes in `dist/rv-*.css` only; the legacy sheets are trimmed, never extended.
- Do not touch the D/ST and kicker model files (`AGENTS.md` lists them).
- Push to `main` only when the user has asked for the merge.
