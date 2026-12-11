# RIVALRY development

This checkout and private https://github.com/sullivantyler/rivalry are the permanent source history. Preserve the original ten commits and milestone tags. Do not rewrite published history or invent missing snapshots.

For each substantive fix or feature: implement only the requested scope, run `npm test` (builds first), create a descriptive commit, push authorized changes, and verify the deployment once Workers Builds is connected. Tag stable verified milestones. Never force-push main.

Current work is frontend development on `main`, which Cloudflare Workers deploys automatically on push (build `npm run build`, deploy `npx wrangler deploy`; live at https://rivalryff.win). Redesigns and new features are in scope when the owner asks for them. Keep changes to the requested scope and avoid unrelated refactoring. Do not touch the `feature/kdst-intelligence` branch or the predictive-modeling work.

After a frontend change: run `npm test` and `npm run build`, confirm `# fail 0` in the test output (never push with failing tests), commit and push to `main`, then confirm the commit is on `origin/main`, the Cloudflare deploy landed, and the live site serves the change.

Do not change production infrastructure, database bindings, secrets or scheduled jobs. Keep ChatGPT Sites available until independent deployment is verified. Ask the owner before creating Cloudflare resources, connecting new privileged integrations, changing DNS, or switching production hosting.

Keep secrets in Cloudflare secrets or ignored local configuration, never Git. Keep live database backups outside dist and outside Git. Test authorization failures as well as success. Do not trust caller-supplied Sites or Cloudflare identity headers. See HOSTING.md for rollout gates.
