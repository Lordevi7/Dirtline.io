# Driver evolution implementation notes

## Integration and persistence

- `profile.js` keeps the existing save key, credits, parts, bodies, challenge flags, records and unlocks. New defaults: `objectiveAwarded`, `soloRecords`, and per-body `bodyCareer` counters/build inventory/cosmetic selections. Retired camera preferences are dropped during normalization.
- `progression.js` retains its historical API but removes destructive reset behavior. A missing current save may adopt an older game profile; original saves, sessions, cookies, settings and Copy saves remain untouched.
- Existing three-lap Career times and stars remain recorded. Shorter completed races can improve those times; old progress is not revoked or charged.
- `career-objectives.js` owns the two-lap constant and optional objective rules. Runtime lap/draft/nitro metrics live on cars. `careerReward` checks first-completion eligibility and persistent paid flags independently of stars and track challenges.
- `body-career.js` adds body traits to the existing tune, surface grip and ability logic to the existing physics, and mastery to eligible completed results. Engine identity and paid part stages are retained.
- `solo-modes.js` owns timed completion, score/validity, elimination, pursuit, medals and records. Its finish branch returns before ordinary race rewards, sponsors, crews, mastery or rival experience. Eliminated cars use the existing finished-car exclusion from driving, collisions, effects and rendering.
- `ghost-store.js` uses optional IndexedDB `dirtline.best-ghosts.v1`, store `laps`, with circuit IDs 0-11. Each record holds time, a bounded setup label and at most 1,800 samples of `[seconds, x, y, z, yaw]`. Decimation preserves the full lap within this budget. One transaction compares and replaces only a faster valid lap. Opening/transactions have bounded waits and storage exceptions return a no-ghost result.
- Races render directly from the chase camera. The first-person cabin geometry, materials, mirrors, camera toggle and warmup passes have been removed.
- `mode-scene.js` adds a non-colliding translucent ghost, police lights, roadblock gaps/warnings and the escape gate to the existing circuit scene. Roadblocks use absolute chase progress so later-lap blocks do not appear on the first passage.

## Verification

Run after completing edits:

```sh
npm test
npm run build
node artifacts/evolution-qa.cjs
node artifacts/offline-release-qa.cjs
node artifacts/evolution-offline-qa.cjs
```

The browser scripts use Playwright already installed on this machine. `PLAYWRIGHT_MODULE` can override the location in the evolution script. The evolution script targets the Vite server on port 5174 and injects QA access into development responses only; no testing hooks ship in `dist/index.html`.

Coverage includes incremental costs and first-clear affordability, save migration, objective awards/exclusions, lap validity, drift scoring/banking/loss, ghost bounds and replacement, elimination/ties, pursuit escapes/busting/gaps, abilities and rapid-shift torque, mastery/builds, mobile controls, chase rendering and replay/photo state. Screenshots and logs go to `artifacts/`.

## Practical limits

Ghost persistence depends on IndexedDB availability, including browser-specific file-origin storage rules. The ghost uses procedural geometry. Automated deterministic and browser checks support these rules; long-term economy and competitive mastery balance still benefit from human playtesting.
