# RIVALRY development

This checkout and private https://github.com/sullivantyler/rivalry are the permanent source history. Preserve the original ten commits and milestone tags. Do not rewrite published history or invent missing snapshots.

For each substantive fix or feature: implement only the requested scope, run `npm test` (builds first), create a descriptive commit, push authorized changes, and verify the deployment once Workers Builds is connected. Tag stable verified milestones. Never force-push main.

Current work is frontend development on `main`, which Cloudflare Workers deploys automatically on push (build `npm run build`, deploy `npx wrangler deploy`; live at https://rivalryff.win). Redesigns and new features are in scope when the owner asks for them. Keep changes to the requested scope and avoid unrelated refactoring. The predictive D/ST and kicker model (`dist/kdst-model.js`, `kdst-evaluation.js`, `scripts/*kdst*`, `dist/data/kdst-*.json`) belongs to the Codex track: do not change it, its training scripts or its numbers. Its presentation (`dist/kdst-research-ui.js`, `dist/rv-kdst.css`) is frontend work and was redesigned at the owner's request; keep the test-checked wording there. Do not touch the `feature/kdst-intelligence` branch.

After a frontend change: run `npm test` and `npm run build`, confirm `# fail 0` in the test output (never push with failing tests), commit and push to `main`, then confirm the commit is on `origin/main`, the Cloudflare deploy landed, and the live site serves the change.

Do not change production infrastructure, database bindings, secrets or scheduled jobs. Keep ChatGPT Sites available until independent deployment is verified. Ask the owner before creating Cloudflare resources, connecting new privileged integrations, changing DNS, or switching production hosting.

Keep secrets in Cloudflare secrets or ignored local configuration, never Git. Keep live database backups outside dist and outside Git. Test authorization failures as well as success. Do not trust caller-supplied Sites or Cloudflare identity headers. See HOSTING.md for rollout gates.

## Frontend map

- New styling goes in `dist/rv-*.css` only (`rv-tokens`, `rv-player-card`, `rv-home`, `rv-polish`, `rv-kdst`, loaded in that order after the legacy sheets). Do not extend the legacy sheets (`courtside`, `reference`, `polish`, `premium`, `rivalry-ui`); trim them only. Every linked stylesheet is listed in `dist/index.html`; an unlinked stylesheet is dead and should be deleted.
- New page logic goes in new modules, with pure functions separated from DOM code so `node --test` can reach them. `dist/app.js` stays a router and event layer.
- Look: the "Home style" (graphite, ice-blue, glass cards, a hero with four stat tiles, pill controls). Read `DESIGN_SYSTEM.md` section 0 before changing visuals. Do not add pages or navigation without being asked.
- Popups open and close instantly. Do not add open/close animation or a blurred backdrop.
- Before a CSS clean-up or refactor, screenshot every page and dialog at 1440x900 and 390x844 (sample league, external requests blocked, reduced motion), make the change, and confirm the pixel diff is zero. The sandbox cannot reach Sleeper or ESPN, so portraits, logos and live Sleeper data can only be checked on the live site.
