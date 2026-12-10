# Dirtline — Stock Car Racing

This update preserves credits, purchases, Career progress, records and unlocks. It migrates the existing profile into a versioned cloud/local save and retains the old key as a mirror. If only an older profile exists, it is adopted without deleting its source save, preferences or the separate Copy edition.

Double-click **`index.html`** to play Dirtline single-player in your desktop browser. It opens the self-contained, offline game at `dist/index.html`. If you want to move or share the game as a single file, use `dist/index.html`.


### Play with friends and Quick Play

Open **Multiplayer > Invite Friends** or **Join a Friend** to keep using private room codes. **Quick Play** is a separate button in the same section and finds public races across portal builds. All builds share Trystero app ID `car-game-cross-portal-v1`.

Races support **8 drivers and 3 laps**. Each driver keeps their fitted car and upgrades; every equipped upgrade category must be within **two stages of the host**. Ready up, vote for a map, and wait for every browser to load before the synchronized countdown. Finish rewards are **400 / 350 / 300 / 100 DC** for first / second / third / remaining finishers. DNF and disconnects do not pay. Race IDs prevent duplicate payouts.

**Start with AI Bots** fills a ready lobby. Public solo hosts can auto-fill after 12 seconds; **Race AI Now** starts offline practice immediately without multiplayer payouts. F3 displays peer count, send rate and packet ages. R respawns at the last checkpoint with a 1.5-second penalty. The host validates checkpoint order and timing, then starts a 20-second finish window after the winner. Host departure elects the lowest remaining peer ID and continues the race.

Trystero provides public discovery/signaling and browser-to-browser WebRTC. No backend, PeerJS, MQTT relay or paid service is required. Physics runs locally at 90 Hz; a separate 40 ms timer sends unreliable poses, with bounded remote extrapolation. Restrictive firewalls can still block WebRTC; AI remains available. Host-refereed validation cannot prevent a malicious host from cheating.

Engine stages now belong to individual engines in every mode. A newly fitted engine starts at stage zero; refitting restores its own purchases/stage. Existing purchases migrate to the currently fitted engine without losing progress.

Set `PLATFORM` in `src/platform.js` to `crazygames`, `poki` or `web` before building. The adapter provides safe lifecycle, cloud-save and rewarded-ad fallbacks. **No midgame/commercial ads** are requested. Map leaderboards show personal/session records; the published CrazyGames SDK supports a configured career-score submission path, but exposes no global map-board/rank query API. See [cross-portal implementation and limitations](docs/CROSS_PORTAL_MULTIPLAYER.md).

Validation: `npm test`, `npm run build`, and `node artifacts/cross-portal-browser-qa.mjs`. Browser QA uses two real browsers and public Trystero signaling, and saves screenshots plus a report.

### Engine Series

Open **Race > Engine Series** for Rotary, V, W, Inline and Flat championships. Each has **five races with three laps each**, ending at its own named finale. Unlock and fit the matching engine to enter. Builds, opponents and standings save between races. See [the full schedules and finale notes](docs/engine-series.md).

### Driver evolution update

Career now has an Asphalt-inspired chapter map: six chapters, 60 championship races and **36 optional bonus races**. Clear main race 2 in a chapter to open its **Credit Run**, or main race 5 to open its **Skill Contract**. Each branch has three connected two-lap races. Both routes can be completed; choosing one does not close the other.

Every bonus finish pays **310–1,035 DC**, depending on chapter, race and placing. First clears pay another **1,250–3,250 DC**, contracts add **300–800 DC**, and completing a route pays **1,800–4,800 DC**. There are **140,400 DC in unique bonus rewards** across the branches, plus repeatable finish purses. Rewards, records and paid flags save automatically. Career reset keeps paid flags to prevent duplicate first-clear, contract and route rewards.

The new screen has chapter tabs, connected race nodes, lock requirements, route progress, event artwork, live contract objectives and a payout preview. Layout and progression references were checked against the [Asphalt career chapter database](https://asphalt9.info/asphalt9/game-mode/career/) and [Gameloft career help](https://gameloft.helpshift.com/hc/en/15-asphalt-legends/search/?q=career). Artwork and branding stay native to Dirtline. See [Branching Career](docs/BRANCHING_CAREER.md) for reward rules and validation.

Races use the chase camera. The first-person view and its cabin, dashboard, hands, wheel, mirrors and camera controls have been removed. Older camera preferences are discarded while earned progress is preserved.

Quick Race now has an **Event Type** selector for normal racing, **Drift Events**, **Ghost Time Trial**, **Elimination**, and **Police Pursuit**. The four new modes use the fitted car and existing circuits, and award **records and medals only, with no DC payouts**. Their records do not advance Career, normal Quick Race, sponsors, rivalries, team points, mastery, or rival experience. Retry uses the same mode and circuit.

Automatic gears, G, Q/E and touch shift controls are available. Replays offer Chase, Orbit, Overhead and Photo Mode cameras.

Before entering Career, choose an optional **clean lap**, **five seconds of slipstream**, or **no nitro** objective. Progress appears live. Completing it on the event's first completed feature pays **100 DC once**, independently of track challenges and stars. Qualifying, abandoned races, repeats, and replay playback do not pay. Existing event results stay completed. Career reset keeps already-paid objective flags.

Engine stages cost **700 / 2,200 / 5,200 / 10,000 / 16,000 / 24,000 / 34,000 DC**, as incremental prices. Stage 4 totals **18,100 DC**. Handling/aero/acceleration/turbo/nitro/supercharger cost **45/60/75/90/70/105%** of the corresponding engine stage, rounded to 50 DC. There are no season locks. Existing parts stay owned without another charge. Engine swap and tyre prices are unchanged.

Open **Upgrades > Car Body** for strengths, weaknesses, signature abilities, mastery rewards, build branches and exclusive series. **F** or the on-screen ability button activates Launch Surge (Comet), **RAPID-SHIFT MODE** (Apex, automatic or manual), or Traction Burst (Ravager). The starter keeps its familiar forgiving baseline.

Comet has two muscle rounds and a Cruz duel; Apex has two clean precision rounds and a Vale duel; Ravager has two difficult mixed-surface rounds and the Champions Invitational. Clear both rounds to enter that body's duel. These two-lap events award body mastery, without ordinary reward progression. Mastery unlocks liveries, exhaust effects, evolving race bodywork and a final Works package. Each body has two purchasable build branches that switch freely once owned. Ravager's award includes a champion presentation.

See [Driving Guide](docs/DRIVING_GUIDE.md) for rules, medal targets, controls and mastery requirements, and [Implementation notes](docs/DRIVER_EVOLUTION.md) for save/storage boundaries and verification commands.

### Publish on GitHub Pages

Push this project to the repository's `main` or `master` branch. The **Build and publish Dirtline** workflow runs the tests, builds the game, and publishes `dist/` to GitHub Pages. In repository **Settings → Pages**, choose **GitHub Actions** as the build and deployment source. After the first successful workflow, the game is available at `https://<your-account>.github.io/<repository>/`.

Start in the 3D garage and drag to inspect your stock car. The garage menus are along the bottom, the fitted car's stats are on the left, and all twelve **Quick Race** circuits are in the scrollable panel on the right. Outrace five AI drivers over three laps from the last row of the grid. Use **?** in the header or **Driving Guide** on the pause screen for the controls and Perfect Start instructions.

The interface now uses an Asphalt Legends inspired arcade style: midnight violet panels, cyan highlights, bold white headings, square event cards, a lime race button, and a bottom navigation bar. The same styling covers the garage, shops, leagues, Driver HQ, daily rewards, settings, replay/photo controls, race HUD, pause and results.

Quick Race now keeps a separate local record for every circuit. The circuit panel shows your best race time, best lap, wins and finishes, and a completed solo race calls out any new personal best. These records persist with the profile and are independent of Career, Purist and Endurance results.

The **Race** menu fills the screen with three large arcade-style league cards: blue for **Career**, amber for **Purist League**, and violet for **Endurance Masters**. Each card uses a static racing image exported from the game's stock cars and circuits; names and race types are always visible, with no animated previews. The opaque menu covers the garage car and its stats. **Career** keeps the six-season event browser, season selector, and **Level 01–60** progression. **Purist League** is a repeatable three-lap club race at Cedar Creek. **Endurance Masters** has its own event selection with 6, 9, and 12-lap races. The league chooser and Endurance Masters events scroll horizontally with touch swipes, the mouse wheel, arrow buttons, or the keyboard, without vertical scrolling.

**Purist League** requires an Inline, V, W, Rotary, or Flat engine, Turbo/Supercharger/Nitro fitted to **Off (Tier 0)**, and at least **2 combined equipped tiers in Handling + Aerodynamics** (2+0, 1+1, or 0+2). Live badges show every requirement on the race card and entry screen. **Enter Purist Spec** saves the previous loadout, switches off the three boost upgrades, and fits available owned chassis tiers to meet the minimum. It never buys or removes parts. If tiers are missing, the entry screen explains what to buy or fit in Upgrades. **Restore Previous Setup** restores the saved loadout, including after a browser reload. Both setup buttons are also in Upgrades; individual fitted-stage selectors still let you toggle owned parts freely.

All Purist League cars use the same stock-car chassis and meet those same restrictions, including the AI. The league removes the normal base turbo, Inline boost surge, and nitro tank as well as boost upgrades; recovery and lap refills cannot re-enable them. A win pays **2,500 DC**, a premium over normal repeat-event payouts; other positions also earn a finishing purse. Purist wins, finishes, best position, and best time save separately from Career event records and unlocks.

Use the **Settings** gear in the garage header to select **High**, **Medium** or **Low** graphics. All presets have the same **60 FPS rendering limit**; actual frame rate depends on the device. High uses full scenery, soft shadows and reflections, Medium reduces scenery and shadow quality, and Low reduces resolution and disables shadows. Your choice saves in this browser and applies to the garage immediately and to the next race. Career, qualifying and Quick Race keep that resolution throughout each race, even when frames slow down. The workshop now has a brighter inspection deck, segmented edge lighting, an inspection gantry, tool wall, helmets and a service trolley.

Open the gift button for **Daily Rewards**. Your first calendar begins on your first login after this update. Claim once per local calendar day: day 1 gives **600 DC**, days 3/7/12 unlock **Solar/Arctic/Pulse** paints, and days 5/10 unlock **Rally/Endurance** tyre compounds. All other days give DC. A missed or unclaimed day is skipped, and the calendar advances without resetting or awarding missed prizes. A new 14-day calendar repeats automatically; already-owned paint and tyre rewards pay DC instead. Equip claimed rewards in **Upgrades**. Rewards, unlocks and the current calendar save alongside your existing progress; resetting Career keeps them.

The garage features an illuminated circular service pad, ribbed walls, a race-engineering display, broad overhead lighting, soft shadows and restrained paint/glass reflections. A unified graphite-and-lime interface includes illustrated previews of every circuit, live vehicle performance meters and upgrade-stage indicators. The menus adapt to desktop, portrait and landscape screens.

The chase camera uses a fixed lens and following distance, a smoothed aim and gentle corner lean. Speed, turbo and nitro no longer change its zoom or add high-frequency camera shake.

| Circuit | Conditions |
| --- | --- | --- |
| Pine Ridge | Clear skies and banked forest turns |
| Cedar Creek | Morning haze and muddy sectors |
| Ironwood Pass | High clouds, steep climbs, and banked descents |
| Floodplain Run | Rain, wet asphalt, and mud spray |
| Frostline | Falling snow, packed snow, and black ice |
| Copper Basin | Warm dust haze and long sweepers |
| Lantern Coast | Coastal twilight, wet stretches, and lit barriers |
| Granite Crown | Alpine ledges and blind crests |
| Blackwater Delta | Flooded causeways and levee bends |
| Red Quarry | Dusty quarry bowl and broken-rock infield |
| Glacier Switchback | Frozen ledges and snow-packed hairpins |
| Apex Divide | Three mountain passes and the hardest Career finale |

**Career Mode** spans six seasons and 60 events, from Rookie Run to the Season 6 finale. Finishing an event earns **Dirt Credits (DC)**, and meeting its target position pays a one-time bonus and unlocks the next event. You start with 0 DC. Each season ends on a unique original circuit.

Career races and championship features now run two laps with distance-adjusted time targets and unchanged purses. Qualifying stays at one lap. Each event also has a track challenge and awards tour points. Choose **Qualify + Championship Feature** to run a one-lap qualifying session, then start the feature from the qualifying order. The Career panel tracks the season standings. Rivals have distinct passing styles and react to slipstreams and developing dirt grooves. Heavy impacts affect the cars directly, while the race continues at full pace.

Rivals now develop after every completed race in both Quick Race and Career, reaching their experience cap after 18 races. Higher Career events also set a minimum rival skill. Their cars gain upgrades, visible aero kits, and distinct engines as they develop, capped at stage 2 until the final Career event (Season 6, Race 10), where every rival uses stage 7 handling, engine, acceleration, aerodynamics, turbo, nitro, and supercharger upgrades. Rivals plan corner entry and exits, adjust braking for grip and wear, use short handbrake drifts on loose surfaces, and spend their finite nitro supply on clear straights. Their equipment is fixed at the start of each race and does not copy your upgrades. Qualifying and abandoned races do not advance rival experience; resetting Career also resets it.

The final Career event also gives every rival an elite driving profile: faster passing decisions, higher corner speeds, later braking, stronger throttle on exits, and earlier nitro deployment on clear straights. These drivers prioritize grip over handbrake slides and use the same vehicle physics and finite boost supply as the player.

Each race has three independent stars: **finish first**, **beat the time target on the dashboard**, and **finish after a Perfect Start**. Press `W` just as the screen says **GO!** for a short launch boost. In a combustion car, you can also hold `Shift` and `W` to stage the revs and release `Shift` on green. Holding `W` alone through the countdown gives a regular launch. Career stars carry over across replays, and rivals get better at looking ahead and finding room to pass in higher levels.

In **Upgrades**, buy and equip up to seven stages for handling, engine, acceleration, aerodynamics, turbo, nitro, and the supercharger. Each aerodynamics stage increases top speed, reduces drag, adds downforce, and adds more aggressive bodywork, from splitters and wider fenders through stacked wings, canards, and a full time-attack kit. Handling upgrades improve control and reduce sideways sliding while retaining deliberate handbrake drifts. Engine torque is displayed in **Nm (newton meters)**; engine and supercharger stages increase it. The supercharger makes steering under power harder. Standard tyre compounds cost **200 DC each**, with medium tyres included on the starter car. Select an unowned compound and press **Buy**; owned compounds and claimed Daily Reward tyres can be refitted for free. Pick a paint color and race number in the same panel for free cosmetic changes. Your credits, parts, tyres, cosmetics and Career records save in your browser.

### Liveries, rivalries and team career

In **Upgrades > Custom Livery**, choose factory, clean, twin-stripe, diagonal or chevron graphics; factory sponsors, no decals, lightning bolts, trail stars or checkered flags; six wheel finishes; and race italic, block, outline or digital numbers. Pick a custom stripe color or restore the factory livery. Changes are free, preview immediately in the garage and Body Shop, and save with your profile. All four bodies support the artwork, including Ravager RX. Liveries are cosmetic.

Open **Race > Rivalries** to track the same five named drivers across completed solo races. Accept one active challenge: beat that driver once (350 DC), twice (650 DC), then win a clean duel with no contacts and less than three seconds off-course (1,000 DC). Each driver's three challenges pay once. Switching or pausing keeps progress. Head-to-head wins, losses and streaks save; qualifying, replay playback and abandoned races never advance them.

Open **Race > Team Career** to name your team and recruit one of those drivers. **T. Wynn is free**; other signings cost 1,500-6,000 DC once. Signed drivers can be selected again for free. In Career, your teammate wears your livery, retains their race number and own vehicle performance, and contributes championship points alongside you. A teammate cannot be your active rivalry challenge.

Each Career season has a separate three-team championship. Both drivers earn 100/75/60/50/40/30 points for P1-P6 using the race classification. The other four opponents form Ridge Union and Summit Motorsport. Each event stores your best combined team score; racing it again only adds an improvement, and changing teammates never reassigns existing points. Recruit before entering an event to score; past solo results are not awarded retrospectively. Team points use Career features only. A Career reset clears team results while keeping signings, rivalry progress and already-paid challenge rewards. This update migrates existing saves without another reset.

### Endurance Masters, photo mode and workshop

Open **Race > Endurance Masters** for Ridge Enduro (6 laps), Floodplain 9 (9 laps), and Coast Marathon (12 laps). These events have separate saved finishes, wins, best positions and times, plus repeat finishing purses. A first win in each pays an extra **600 DC** and earns a garage trophy. Completed endurance races also count toward eligible sponsor and rivalry objectives; they do not award Career event or team championship points.

Endurance wear includes a distance-based charge, making soft tyres wear faster than medium and hard compounds. Grip drops sharply above 50% wear. Boost only refills 8% of its tank each lap. Floodplain repeats its shower/drying cycle every five minutes. Choose an owned compound before starting and manage it over the full race distance. Rivals also keep their starting tyres for the whole event.

After a solo race, choose **Watch Replay > Photo Mode** or press **P** in a replay. The replay freezes while a free camera moves around that moment: drag to look, **WASD** to move, **R/F** to rise/lower, arrow keys to look, **Shift** to move faster and the wheel to move forward/back. Touch movement buttons are included. Adjust the field of view, hide controls with **H**, and press **P** or **Save PNG** for a screenshot at screen or 2x resolution. PNGs contain only the rendered scene. **Esc** returns to the paused replay; it does not change race results or rewards.

Open **Upgrades > Personalize Your Garage** for Workshop, Ice Blue, Sunset Amber or Night Violet lighting, 60-140% brightness, team/checkered/champion banners, race-day or lounge decorations, and an earned trophy display. **View Garage** hides the menus for inspection; drag to turn the view and use the return button or **Esc** to restore the menus. Clear a Career season or win an Enduro to earn trophies. The champion banner unlocks with the first trophy. All workshop options are free, save automatically, and earned trophies remain after a Career reset. Existing saves migrate without a new reset.

### Engine Bay

Open **Engines** from the bottom menu or **Swap Engine** in Upgrades. The Inline engine is included; other engines must be purchased with Dirt Credits. Engine stages carry over between swaps. Hover over a silver engine cutaway to see its pistons, rotors and flames. The race HUD shows the live RPM dial beside the bottom-center speedometer.

The Electric powertrain has been removed. Existing profiles with it fitted switch to the included Inline engine on load; their credits, parts, cosmetics and progress are retained. A previous Purist setup using Electric also restores to Inline with its saved upgrade stages.

| Engine | Price | Driving character |
| --- | --- | --- |
| Inline | Included | Responsive turbo four-cylinder with exhaust pops at the staged limiter and a surge midway through first gear. |
| V Series | 65,000 DC | Low-end V8 torque and rear wheelspin on hard launches. Ease into the throttle as the clutch engages. |
| W Series | 75,000 DC | AWD launch control, heavier steering, and strong high-speed torque. |
| Flat | 50,000 DC | Lower center of gravity, less body roll, and cleaner rotation into corners. |
| Rotary | 55,000 DC | A high-revving six-speed engine. Stage it on the grid to avoid a bog, and shift near redline. |

All five engines use the original **Dirtline v11 audio**, with body-specific exhaust filtering that retains the fitted engine. Its continuous engine voices respond to RPM, throttle, shifting and turbo pressure, with the same engine previews, exhaust effects, tyre sounds, boost cues and mute controls as v11. The original voices remain the basis of the audio module.

The v11 sounds are generated locally and work offline. Earlier v12 recordings and their [audio credits and sources](src/assets/audio/ATTRIBUTION.txt) remain archived in the source folder; the live game uses the v11 audio module.

All speed readouts use **kmph (kilometers per hour)**. Factory or purchased turbos build pressure from 40% to 60% of engine redline; naturally aspirated engines have no turbo pressure. Superchargers add torque as soon as the throttle opens. RPM gauges use engine-specific 6,000–9,000 RPM redlines, with 1,000 RPM idle, a tachometer red zone, and matching shift behavior. **Tap Tab once to keep nitro running, then tap again to stop and save charge**; holding Tab does not repeatedly toggle it. Nitro partially refills each lap and fully refills at the start of a race. Braking, reverse, clutch, recovery, pausing, loss of focus or an empty tank stop it. Touch BOOST uses the same toggle. AI drivers use timed bursts.

| Key | Action |
| --- | --- |
| `W` | Accelerate |
| `A` / `D` | Steer left / right |
| `S` | Slow down, then reverse |
| `Space` | Brake; tap while steering at speed to start a drift, then release and use throttle to carry the slide |
| `Tab` | Toggle continuous nitro on / off |
| `Shift` | Hold to disengage the clutch in a combustion car |
| `G` | Switch between automatic and manual shifting |
| `Q` / `E` | Downshift / upshift in manual |
| `R` | Recover to the track at your current race progress |
| `Esc` | Pause or resume |
| `M` | Toggle sound |

Touch screens have on-screen steering, accelerator, brake/reverse, and boost controls. During a race, the HUD also compares the current lap against your best lap. Cars have no health or lasting damage penalties: collisions cause an immediate physical impact, and the car retains its normal speed, acceleration, steering, and grip afterward. Rain can build and clear during a race, and repeated laps form grooves that affect grip and rival racing lines. Slipstreams add pull when you tuck in behind a car; close side-by-side runs show a battle indicator.

Quick Race and Career races can use optional rules: reverse grid, limited boost, low grip, night lighting, or a one-compound tyre rule. The rules selector is in the Quick Race panel. This release starts a fresh save, clearing previous upgrades and Career progress.

### Driver HQ, bodies, rewards and replays

**Season 6 exclusive: Ravager RX.** Clear all ten Season 6 event targets, then claim **Season 6 graduate** in Driver HQ > Milestones to receive 6,000 DC and unlock this fourth body for purchase. Buy it in **Upgrades > Car Body** for **50,000 DC** to equip it. The unlock and purchased body survive a Career reset. Older saves keep bodies already purchased or awarded, including previous Vesper ownership and selection, which migrate to Ravager RX.

Ravager RX is a new model built from scratch in the game's stock-car style: squared shoulders, riveted wide fenders, a raised cowl hood, hood extractors, scowling rectangular lamps, a recessed mesh grille, full racing cabin with window nets, six-spoke forged wheels, side-exit exhausts, a deep splitter and a braced rear wing. Its Season 6 works package includes fixed maximum-stage aerodynamics. Paints, custom liveries, dirt, brake lights, nitro flames, garage previews and race replays use the new body. Its geometry is authored directly in code.

The garage's **Horsepower** row replaces Race Tyres. It shows estimated peak mechanical hp for the fitted engine and upgrade stages, including full turbo pressure and supercharger torque, before temporary nitro assistance. Engine swaps and upgrades update the figure; all other engine specs and tyre selection controls remain available.

Open **Upgrades > Body Shop / Driver HQ** for **Car Bodies**, **Milestones**, and **Sponsors**. Career's selected-event details also link to Driver HQ. The former Stock Series division is now named **Career**; the Race menu still contains Career and Purist League. The existing save key is unchanged; the old destructive reset is disabled.

- **Car bodies:** Trail Stock is included. Claim the **Season 1** milestone to unlock Comet Fastback for **10,000 DC**, **Season 4** to unlock Apex Coupe for **30,000 DC**, and **Season 6** to unlock Ravager RX for **50,000 DC**. Unlock each body before buying it; milestones do not grant free bodies. Preview every body in 3D, drag or use the rotation buttons, then buy/equip it. Owned bodies refit freely. Each unlock has its own lower-body profile, nose, rear treatment, lighting, wheel design and graphics. Comet Fastback is a tall-shouldered muscle racer with four round lamps, a power-bulge hood, window louvers and a ducktail; Apex Coupe is a low GT with a wedge nose, side intakes, flying buttresses, LED signatures, turbine wheels and a diffuser. Bodies have distinct handling, acceleration, surface grip, signature abilities and mastery. Every body uses the fitted engine and owned normal upgrades. Existing owners keep their bodies. Purist eligibility is unchanged.
- **Milestones:** Claim a reward after clearing all ten targets in each season, and after collecting **30 / 90 / 180 Career stars**. Season rewards pay **1,000-6,000 DC**; star rewards pay **1,500 / 4,000 / 10,000 DC**. Seasons 1, 4 and 6 unlock body purchases. Existing eligible saves can claim them. Already-owned bodies are kept and the listed credits still pay. Each reward can be claimed once per profile.
- **Sponsors:** Choose one of five contracts for finishes, podiums, wins, clean driving, or a Perfect Start. Only the contract active when a solo race starts advances at its finish. Career, Quick Race and Purist count; qualifying, abandoned races and replay playback do not. Switching or pausing preserves progress. Each contract pays automatically once, with its payout shown separately on the results screen.
- **Race replays:** After a completed solo race, select **Watch Replay** on the results screen. Pause/play, restart, scrub the timeline, choose **0.5x / 1x / 2x**, and switch **Chase / Orbit / Overhead** cameras. **Back to Results** or Escape restores the result view. The latest completed solo race is held in memory until starting another race, returning to the garage, or reloading. The recorder retains the full race with a fixed frame budget, reducing sample frequency on longer sessions and interpolating playback. It records car motion; it does not resimulate physics, particles or weather, change results, or pay rewards. Replays are not exported or written to browser saves.

Career reset clears event progress while preserving credits, body unlocks, purchased bodies, milestone claims, and sponsor progress. Repeating a season after resetting cannot pay an already-claimed milestone again. Purchases, claims, equipped bodies and contracts save in the current browser profile; the existing session-only warning still applies if browser storage is unavailable.

Run `node artifacts/body-purchase-qa.cjs` against the dev server on port 5178 after building to check locked bodies, milestone unlocks, exact purchase prices, free refits, save reloads, phone layouts and the offline build. Set `DIRTLINE_QA_URL` for another server address and `PLAYWRIGHT_MODULE` for another Playwright installation. Unit coverage is in `test/driver-expansion.test.js` and `test/ravager.test.js`.

### Develop

```sh
npm install
npm run dev
```

`npm run build` rebuilds the offline HTML game in `dist/`. `npm test` checks powertrains, race physics, lap timing, part purchases, and Career progression.
