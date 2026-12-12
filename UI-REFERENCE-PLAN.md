# RIVALRY reference implementation

> Historical. This describes the violet reference-board release. The live look is graphite and ice-blue ("the Home style"); see `DESIGN_SYSTEM.md` section 0.

User direction: implement the supplied mobile reference now, with a desktop experience designed for its width. Focus on UI and interactions; defer NFL modeling and market intelligence development.

- Replace the light shell with graphite surfaces, violet selected states, white typography and restrained green/red result indicators.
- Use five primary destinations across a desktop masthead and mobile bottom bar. Keep contextual navigation and every existing league tool reachable.
- Recompose Home as a purple playoff story, personal team summary, paired matchup scoreboard and compact standings. Desktop uses independent columns; mobile stacks with concise hierarchy.
- Give standings and manager profiles compact rows, real scoring trends, clear selected-manager state and accessible controls. Preserve underlying analytics and label their assumptions.
- Reuse existing data; do not display the reference image's illustrative probabilities, grades or forecasts as facts.
- Verify navigation, dialogs, scenarios and responsive views in the browser; save actual desktop/mobile screenshots, run existing checks and publish the existing private site.

Previously unfinished NFL work is preserved in the workspace's work/deferred-nfl folder outside this UI release.
