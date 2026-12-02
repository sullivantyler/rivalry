# Independent hosting

## Status

Private GitHub history is established. Cloudflare resources, Git integration and DNS changes have not been authorized or performed. Wrangler's database ID is deliberately a placeholder until resource creation is approved. The existing Sites deployment remains unchanged.

## Architecture

The existing build embeds the frontend and data into a Worker ES module. Keep this architecture: `node build-worker.mjs` creates `dist/server/index.js`; D1 binding `DB` provides forecast_archive and game_line_history. The frontend is unchanged. `.openai/hosting.json` remains historical metadata and is not required by Wrangler.

Use Node 24 and `npm ci`, then `npm test`. Tests include the generated Worker, so pretest builds it. Deployment tooling is pinned in package-lock.json.

## Proposed resources (owner approval required)

- Worker `rivalry`, initially only on its assigned workers.dev URL.
- D1 database `rivalry-db` with binding `DB`; replace the placeholder ID with the actual returned ID.
- Cloudflare Access application restricted to `/api/capture-*` on each deployment hostname, with a narrow owner-approved capture policy. Do not protect public pages or read APIs. Set CAPTURE_ACCESS_AUD to that application's audience tag.
- Cloudflare GitHub integration restricted to sullivantyler/rivalry; Workers Builds main branch, build command `npm test`, deploy command `npx wrangler deploy`. Build failure must prevent deploy. Disable branch preview deploys until separate preview D1 storage is configured.

## Capture authentication

Worker capture POSTs require the Cloudflare-authenticated `ctx.access.aud` to equal CAPTURE_ACCESS_AUD. A forged oai-authenticated-user-id, oai-service-principal-id, or cf-access-jwt-assertion cannot authorize them. Missing configuration fails closed. Existing Origin checks remain. Public assets and read APIs require no ChatGPT account.

Cloudflare Access login/session behavior for the existing capture button must be verified on the temporary host before cutover; any required login redirect is migration work, not a feature redesign. Do not claim capture parity until a real authorized capture succeeds. The bundled-asset architecture is intentional: Cloudflare documents that its separate Static Assets router does not forward ctx.access.

Optional ODDS_API_KEY belongs in Worker secrets if the existing paid provider was configured. Do not retrieve or commit its value. Without it, the original optional-provider unavailable behavior remains.

## Data import and verification

Original migrations are in drizzle; the added migration creates game_line_history without modifying existing migrations. Apply migrations to the new database, import the separately preserved live export using explicit column names and escaped values, then compare every primary key and payload and both row counts. Preserve original capture and observation timestamps. Seed files alone are not a complete live database backup.

The initial December 2 export contains 681 forecast_archive and 87 game_line_history rows. It was paginated while Sites remained live, so it is not a transactional snapshot. Re-export and reconcile before switching DNS. Keep exports and SQL backups outside dist; never deploy them as public assets.

## Release and rollback gates

1. Obtain resource approval, provision resources, and connect GitHub with repository-limited access.
2. Deploy to workers.dev, verify homepage/assets and every API, test access without ChatGPT, and test both denied and approved capture requests. Compare desktop/mobile with the existing UI.
3. Verify database parity and push a meaningful verification commit to prove automatic deployment.
4. Record existing rivalryff.win DNS/custom-domain configuration and refresh database export.
5. Present evidence and ask explicit approval for the domain cutover. Only then bind rivalryff.win and alter DNS as needed.
6. Verify HTTPS, public access, API results and capture after switching. Keep Sites and the previous DNS configuration for rollback; do not disconnect it preemptively.

Database rollback requires a preserved backup as well as a prior Worker version. Restoring code alone cannot undo data migrations. Browser preferences are origin-specific and do not automatically transfer from chatgpt.site to workers.dev.

References: https://developers.cloudflare.com/workers/ci-cd/builds/ and https://developers.cloudflare.com/workers/configuration/cloudflare-access/
