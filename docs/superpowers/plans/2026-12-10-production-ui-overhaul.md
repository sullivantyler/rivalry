# RIVALRY Production UI Overhaul Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task by task.

**Goal:** Apply the approved prototype design and interactions across the production app without changing analytics or data integrations.

**Architecture:** Keep the existing `data-page`, `data-action`, and data rendering contracts. Rebuild the shared shell and homepage in `premium-ui.js` around the prototype's rail, glass controls, cards, and feed. Add a final design-system stylesheet for common components and page-specific layouts. Recompose the real player dialog in `app.js` with the same portrait, logo, and tab structure. No illustrative values enter production.

**Tech Stack:** Vanilla JavaScript modules, CSS, Cloudflare Worker static assets, Node tests.

**Spec:** User-approved interactive prototype in `../rivalry-prototype` and current chat requirements.

## Global Constraints

- Preserve all existing backend functions, data integrations, calculations, and routes.
- Use only actual imported league and available market data. Missing values remain unavailable.
- Test desktop and mobile browser interactions before pushing or deploying.

## Review Focus

- Unknown manager or unselected league renders onboarding without sample ownership claims.
- Missing NFL player photo or logo has a readable fallback.
- Historical week changes retain actual week data and do not imply projections.
- Mobile fixed dock remains visible and content can scroll above it.
- Market data and scoring labels preserve source and freshness distinctions.

---

### Task 1: Shared shell and homepage

- [x] Recompose production shell and homepage with real league context, matchup, starters, standings, NFL slate, and feed.
- [x] Retain all existing action and route attributes.
- [x] Add focused DOM tests for data labels and card identities.

### Task 2: Design system and all routes

- [x] Add shared graphite typography, glass controls, page surfaces, tables, tabs, and responsive rules.
- [x] Check all routes on desktop and mobile for overflow, readability, and controls.

### Task 3: Universal player profile

- [x] Use real Sleeper player and NFL logo assets behind the cutout with fallback.
- [x] Preserve market archive, injury, and game log content and tab actions.
- [x] Test profile opening from homepage, player list, and market pages.

### Task 4: Verification and deployment

- [x] Run full tests and production build.
- [x] Inspect actual desktop and mobile browser views for every route.
- [x] Commit and push only after verification, then check the deployed site.
