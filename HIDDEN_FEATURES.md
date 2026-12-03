# Temporarily hidden analysis

The code remains in Git so these tools can be repaired without recreating them.

| Surface | Why it is hidden | Restoration gate |
| --- | --- | --- |
| Build Trade / hypothetical exchange | Historical recent scores and imported CSV values could be mistaken for reliable current trade values. | Validate player availability, scoring, lineup impact, and missing data for both teams; show evidence and uncertainty. |
| Two-sided trade fits | Uses recent observed scores as a forward-looking offer signal. | Apply the same availability and evidence rules as the exchange builder. |
| Drafting Tendencies | Broad reach labels and positional anecdotes do not establish a manager tendency reliably. | Use sufficient comparable drafts, defensible baselines, and transparent sample sizes. |
| Draft Turn Replay | QB values and alternatives require a trustworthy pre-draft board and positional valuation. | Validate rankings and counterfactual alternatives against archived draft-day inputs. |
| Trade Evidence verdict headings | Generic benefit grades overstated what observed post-trade lineup differences can prove. | Produce evidence-specific conclusions with coverage checks. |

Completed trade facts, draft honors, and other working analytics remain visible. Current roster score indices are labeled as **recent-score estimates**; they require at least three recorded scores and a recent observation. A missing estimate stays unavailable. The lineup desk uses user-imported weekly estimates and excludes confirmed byes and out players. It does not generate its own player projection model.

Weekly bye checks use the current-season NFL schedule from nflverse `nfldata/data/games.csv` and player availability from the latest Sleeper player record. If the schedule is unavailable or incomplete, current-week lineup estimates are withheld. Sleeper status can change after a refresh, so a questionable player is shown with that status rather than treated as confirmed out.
