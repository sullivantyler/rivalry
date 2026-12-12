# RIVALRY v3 roadmap (Azure + The Field)

Status key: [x] shipped on the branch, [ ] not done. Each milestone is one commit; tags are `v3-N-name`.

## Immersion: The Field
1. [x] Both lineups face off on a tilted pitch (v3-4-field)
2. [x] Bench sideline under the field
3. [x] Injury badges on tokens
4. [x] Hot-hand glow on each side's top scorer
5. [x] Formation label in the scoreboard HUD
6. [x] Haptic tick on token tap (where supported)
7. [x] Field for any matchup on the Matchups page
8. [ ] Field keyboard and screen-reader list alternative

## Chrome and navigation
9. [x] Large-title collapse: top bar shows the page title once the hero scrolls away
10. [x] Consistent 1.75px stroke on nav icons
11. [x] Accent themes (Azure, Mint, Gold) persisted per device
12. [x] iOS standalone meta: black status bar, apple-touch-icon, safe-area top inset
13. [ ] Tablet icon-only sidebar check at 760 to 1050px
14. [ ] Boot screen in the Azure language

## Surfaces and content
15. [x] Edge-fade masks on horizontal carousels
16. [ ] Playoff odds ring refined to the system palette
17. [ ] Empty and loading states restyled
18. [ ] content-visibility on long tables (Players, Standings)
19. [x] Press feedback and overscroll behaviour on tappable cards
20. [ ] Number tabular alignment audit on tables

## System and quality
21. [x] Contrast test: every v3 text/background token pair meets WCAG AA
22. [x] DESIGN_SYSTEM.md section 0c (Azure + Field)
23. [ ] Reduced-motion audit of every new effect
24. [ ] Phone pass: every page at 390x844 reviewed
25. [ ] Stress pass: long team names on the field and HUD
26. [ ] Retire unused legacy selectors (needs the zero-pixel-diff check, owner sign-off)
27. [ ] Home hero rebuilt as a live strip (needs owner call)
28. [ ] Player profile as full-screen sheet (needs owner call, popups stay instant)
29. [x] Field on box scores (shipped without waiting: it sits above the existing box score)
30. [ ] Merge to main and verify on the live site (needs owner go-ahead)
