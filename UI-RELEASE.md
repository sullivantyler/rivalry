# Reference-board UI release

> Historical. This describes the violet reference-board release. The live look is graphite and ice-blue ("the Home style"); see `DESIGN_SYSTEM.md` section 0.

Implemented the supplied RIVALRY mobile reference as a responsive web interface: near-black canvas, layered graphite surfaces, violet navigation and actions, a double-slash wordmark, colorful manager identities, and restrained result colors.

Home now combines a featured league story, personal team summary, head-to-head scoreboard, standings preview and exploration links. Desktop uses two independent content columns and a full masthead. Mobile uses a compact stacked composition, contextual tabs and a persistent five-destination bottom navigation.

Standings and manager directories use selectable rows and real weekly scoring trends. Team profiles, matchups, player dialogs, draft, trade, history and scenario screens share the same visual system. The playoff view presents existing simulation results as an odds ring and championship shortlist, with detailed rooting analysis in a disclosure and direct access to scenario controls.

No illustrative odds, trade verdicts, letter grades or player projections from the reference image were copied into league data. This release changes presentation and interactions; the existing analytical engines and market features remain unchanged. Unfinished automatic NFL projection work is preserved separately for later development.

Validation: 71 existing application tests and 3 worker tests passed. Browser checks covered 1440px desktop and 390px mobile, primary/context navigation, ranking filters, team drill-down, matchup/player dialogs, scenario selection and reset. Mobile data tables scroll within their panels; visible data and labels remain readable. Reduced-motion preferences and keyboard focus styling are supported.

Screenshots are saved alongside the project in the task outputs folder.
