# RIVALRY development

This checkout and private https://github.com/sullivantyler/rivalry are the permanent source history. Preserve the original ten commits and milestone tags. Do not rewrite published history or invent missing snapshots.

For each substantive fix or feature: implement only the requested scope, run `npm test` (builds first), create a descriptive commit, push authorized changes, and verify the deployment once Workers Builds is connected. Tag stable verified milestones. Never force-push main.

Current work is hosting migration only: no redesign, new features, or unrelated refactoring. Keep ChatGPT Sites available until independent deployment is verified. Ask the owner before creating Cloudflare resources, connecting new privileged integrations, changing DNS, or switching production hosting.

Keep secrets in Cloudflare secrets or ignored local configuration, never Git. Keep live database backups outside dist and outside Git. Test authorization failures as well as success. Do not trust caller-supplied Sites or Cloudflare identity headers. See HOSTING.md for rollout gates.
