# Why the current site does not feel premium

Observed on https://rivalryff.win (sample league, 1440×900 and 390×844) and in `dist/`.

1. **Portraits are the first thing that reads as "not a sports app".** `headshotUrl()` in `player-market-projection.js` returns Sleeper's `thumb/{id}.jpg`: a small square JPEG with its own background. It cannot be cut out, so cards fall back to flat initials (TL, RS, JT…) whenever it is missing or fails. A transparent ESPN PNG per player (`espn_id` is on the Sleeper player record) is the single biggest upgrade available.
2. **Everything is a bordered rounded box.** Matchup, feed, stat strip, lineup cards, nav, week selector: same radius, same 1px border, same dark fill. With no change of material there is no depth and no hierarchy between objects and content.
3. **Five stylesheets stacked on each other** (`courtside`, `reference`, `polish`, `premium`, `rivalry-ui`: about 160 KB) each overriding the last. Redesigns have been layered rather than replaced, so spacing, radii and shadows disagree from one screen to the next.
4. **Glass is borrowed, not built.** Controls use a translucent fill and border, but nothing passes beneath them (the top bar is empty), there is no refraction, no rim light and no specular response. The scroll arrow is a grey square floating on a card.
5. **The scoreboard under-delivers.** The score is 48px, the fantasy teams are small avatars, and the most valuable row of the card is "Live projection unavailable. Waiting for current scores…". The vitals (expected wins, all-play, playoff chance) are separated from the matchup they explain.
6. **No source hierarchy.** Sleeper scores, modeled probabilities and market data are the same type and colour, so the product's main differentiator (market intelligence) is invisible.
7. **No motion system.** A player click opens a `<dialog>`; there is no shared element, no springs, no press response beyond default hover, and skeletons are absent.
8. **Mobile is the desktop compressed.** Hamburger, search, bell and avatar sit in a row with a duplicated league switcher and week control; the lineup begins below the fold; the portrait slot is a grey rectangle.
9. **Attention is not directed.** Lineup lock, an injured starter or a line move all look like ordinary feed rows.

What is right and was kept: left rail plus main column plus intelligence column, the feed concept, the league and week controls, the floating mobile tab bar, the information list on the homepage.
