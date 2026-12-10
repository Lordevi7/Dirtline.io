# Release validation - December 8, 2026

The branching Career release adds six chapter maps, 36 bonus races, repeatable finish purses and 140,400 DC in unique rewards. The full suite now has **208 passing tests**. Desktop, touch, landscape and offline browser checks pass with no page errors, including branch launch/retry/next, route payouts, reload persistence, replay/photo and ordinary Career. Detailed rules, sources and reproduction are in [BRANCHING_CAREER.md](BRANCHING_CAREER.md); current browser results are in `artifacts/career-branches-report.json`.

Removed the first-person camera and the complete interior renderer: cabin geometry and materials, dashboard, steering wheel and hands, animated paddles, mirror render targets, shader warmup, camera button, C shortcut and saved camera preference. Races render the world directly through the chase camera. In-game help, body reward descriptions and documentation reflect the removal.

| Validation | Result |
| --- | --- |
| Full npm test suite | 201 passed, 0 failed |
| Production npm run build | Passed; self-contained dist/index.html rebuilt |
| Source and production inspection | No first-person modules, imports, camera settings or interior rendering references remain |
| Desktop and touch browser checks | Passed driving, manual shifting, signature ability, viewport bounds, reduced motion and all four car bodies; no browser errors |
| Replay and photo | Passed transitions and profile isolation |
| Legacy save migration | Retired camera preference removed; credits, inventory, records and body progress preserved |
| Offline production | Root launcher, all four special modes, chase HUD, Career objectives and body workshop passed with networking disabled |
| git diff --check | Passed |

Running the browser checks writes `artifacts/evolution-browser-report.json` and `artifacts/evolution-offline-report.json`. Current screenshots use evolution-chase-* and evolution-body-* names. Historical cabin screenshots and review logs describe the removed feature and are retained only as prior review artifacts.

Reproduction commands and storage design are in [DRIVER_EVOLUTION.md](DRIVER_EVOLUTION.md). Browser test hooks are injected into development responses and do not ship in the offline build.
