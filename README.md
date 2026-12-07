# Dirtline — Stock Car Racing

This build resets all saved game progress once on first opening after the December 7 update: money, purchases, Career and other race records, daily rewards, milestones, sponsors, rivalries, and team progress start fresh. New progress then saves normally. Graphics and sound preferences are retained. The separate unlimited Copy edition's save is preserved.

Double-click **`index.html`** to play in your desktop browser. It opens the self-contained, offline game at `dist/index.html`. If you want to move or share the game as a single file, use `dist/index.html`.

### Publish on GitHub Pages

Push this project to the repository's `main` or `master` branch. The **Build and publish Dirtline** workflow runs the tests, builds the game, and publishes `dist/` to GitHub Pages. In repository **Settings → Pages**, choose **GitHub Actions** as the build and deployment source. After the first successful workflow, the game is available at `https://<your-account>.github.io/<repository>/`.

The game uses PeerJS for rooms and WebRTC for direct multiplayer connections. If a router blocks WebRTC, joining automatically tries an encrypted WebSocket relay after 3.5 seconds. No account, API key, TURN credentials, or additional deployment is required. Both players need to use the updated HTTPS Pages link and keep the host's invite room open while friends join. Connection setup allows up to 30 seconds.

The December 7, 2026 update resets all previous progress once when the updated game opens: **0 DC**, the stock Inline engine, included medium tyres, default cosmetics, no purchased engines, tyres or upgrades, and no Career records, stars or championship points. Daily Reward claims and unlocks also start fresh. It removes previous Dirtline/Driftline progress from localStorage, sessionStorage, and accessible game cookies while keeping graphics and sound preferences and the separate Copy save. Newly earned progress saves normally after this reset.

Start in the 3D garage and drag to inspect your stock car. The garage menus are along the bottom, the fitted car's stats are on the left, and all twelve **Quick Race** circuits are in the scrollable panel on the right. Outrace five AI drivers over three laps from the last row of the grid. Use **?** in the header or **Driving Guide** on the pause screen for the controls and Perfect Start instructions.

The interface now uses an Asphalt Legends inspired arcade style: midnight violet panels, cyan highlights, bold white headings, square event cards, a lime race button, and a bottom navigation bar. The same styling covers the garage, shops, leagues, Driver HQ, daily rewards, settings, multiplayer screens, replay/photo controls, race HUD, pause and results. Existing progress and multiplayer race rules are preserved.

Quick Race now keeps a separate local record for every circuit. The circuit panel shows your best race time, best lap, wins and finishes, and a completed solo race calls out any new personal best. These records persist with the profile and are independent of Career, Purist, Endurance, and multiplayer results.

The **Race** menu fills the screen with three large arcade-style league cards: blue for **Career**, amber for **Purist League**, and violet for **Endurance Masters**. Each card uses a static racing image exported from the game's stock cars and circuits; names and race types are always visible, with no animated previews. The opaque menu covers the garage car and its stats. **Career** keeps the six-season event browser, season selector, and **Level 01–60** progression. **Purist League** is a repeatable three-lap club race at Cedar Creek. **Endurance Masters** has its own event selection with 6, 9, and 12-lap races. The league chooser and Endurance Masters events scroll horizontally with touch swipes, the mouse wheel, arrow buttons, or the keyboard, without vertical scrolling. Multiplayer opens directly to compact **Invite Friends** and **Join a Friend** controls.

**Purist League** requires an Inline, V, W, Rotary, or Flat engine, Turbo/Supercharger/Nitro fitted to **Off (Tier 0)**, and at least **2 combined equipped tiers in Handling + Aerodynamics** (2+0, 1+1, or 0+2). Live badges show every requirement on the race card and entry screen. **Enter Purist Spec** saves the previous loadout, switches off the three boost upgrades, and fits available owned chassis tiers to meet the minimum. It never buys or removes parts. If tiers are missing, the entry screen explains what to buy or fit in Upgrades. **Restore Previous Setup** restores the saved loadout, including after a browser reload. Both setup buttons are also in Upgrades; individual fitted-stage selectors still let you toggle owned parts freely.

All Purist League cars use the same stock-car chassis and meet those same restrictions, including the AI. The league removes the normal base turbo, Inline boost surge, and nitro tank as well as boost upgrades; recovery and lap refills cannot re-enable them. A win pays **2,500 DC**, a premium over normal repeat-event payouts; other positions also earn a finishing purse. Purist wins, finishes, best position, and best time save separately from Career event records and unlocks.

Use the **Settings** gear in the garage header to select **High**, **Medium** or **Low** graphics. All presets have the same **60 FPS rendering limit**; actual frame rate depends on the device. High uses full scenery, soft shadows and reflections, Medium reduces scenery and shadow quality, and Low reduces resolution and disables shadows. Your choice saves in this browser and applies to the garage immediately and to the next race. Multiplayer, Career, qualifying, and Quick Race keep that resolution throughout each race and rematch, even when frames slow down. The workshop now has a brighter inspection deck, segmented edge lighting, an inspection gantry, tool wall, helmets and a service trolley.

Open the gift button for **Daily Rewards**. Your first calendar begins on your first login after this update. Claim once per local calendar day: day 1 gives **600 DC**, days 3/7/12 unlock **Solar/Arctic/Pulse** paints, and days 5/10 unlock **Rally/Endurance** tyre compounds. All other days give DC. A missed or unclaimed day is skipped, and the calendar advances without resetting or awarding missed prizes. A new 14-day calendar repeats automatically; already-owned paint and tyre rewards pay DC instead. Equip claimed rewards in **Upgrades**. Rewards, unlocks and the current calendar save alongside your existing progress; resetting Career keeps them.

The garage features an illuminated circular service pad, ribbed walls, a race-engineering display, broad overhead lighting, soft shadows and restrained paint/glass reflections. A unified graphite-and-lime interface includes illustrated previews of every circuit, live vehicle performance meters, upgrade-stage indicators and a ten-seat private multiplayer grid. The menus adapt to desktop, portrait and landscape screens.

The chase camera uses a fixed lens and following distance, a smoothed aim and gentle corner lean. Speed, turbo and nitro no longer change its zoom or add high-frequency camera shake. Multiplayer snapshot playback advances monotonically so uneven packet arrival cannot pull cars backwards toward the camera.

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

Each Career event also has a track challenge and awards tour points. Choose **Qualify + Championship Feature** to run a one-lap qualifying session, then start the feature from the qualifying order. The Career panel tracks the season standings. Rivals have distinct passing styles and react to slipstreams and developing dirt grooves. Heavy impacts affect the cars directly, while the race continues at full pace.

Rivals now develop after every completed race in both Quick Race and Career, reaching their experience cap after 18 races. Higher Career events also set a minimum rival skill. Their cars gain upgrades, visible aero kits, and distinct engines as they develop, capped at stage 2 until the final Career event (Season 6, Race 10), where every rival uses stage 7 handling, engine, acceleration, aerodynamics, turbo, nitro, and supercharger upgrades. Rivals plan corner entry and exits, adjust braking for grip and wear, use short handbrake drifts on loose surfaces, and spend their finite nitro supply on clear straights. Their equipment is fixed at the start of each race and does not copy your upgrades. Qualifying and abandoned races do not advance rival experience; resetting Career also resets it.

The final Career event also gives every rival an elite driving profile: faster passing decisions, higher corner speeds, later braking, stronger throttle on exits, and earlier nitro deployment on clear straights. These drivers prioritize grip over handbrake slides and use the same vehicle physics and finite boost supply as the player.

Each race has three independent stars: **finish first**, **beat the time target on the dashboard**, and **finish after a Perfect Start**. Press `W` just as the screen says **GO!** for a short launch boost. In a combustion car, you can also hold `Shift` and `W` to stage the revs and release `Shift` on green. Holding `W` alone through the countdown gives a regular launch. Career stars carry over across replays, and rivals get better at looking ahead and finding room to pass in higher levels.

In **Upgrades**, buy and equip up to seven stages for handling, engine, acceleration, aerodynamics, turbo, nitro, and the supercharger. Each aerodynamics stage increases top speed, reduces drag, adds downforce, and adds more aggressive bodywork, from splitters and wider fenders through stacked wings, canards, and a full time-attack kit. Handling upgrades improve control and reduce sideways sliding while retaining deliberate handbrake drifts. Engine torque is displayed in **Nm (newton meters)**; engine and supercharger stages increase it. The supercharger makes steering under power harder. Standard tyre compounds cost **200 DC each**, with medium tyres included on the starter car. Select an unowned compound and press **Buy**; owned compounds and claimed Daily Reward tyres can be refitted for free. Pick a paint color and race number in the same panel for free cosmetic changes. Your credits, parts, tyres, cosmetics and Career records save in your browser.

### Liveries, rivalries and team career

In **Upgrades > Custom Livery**, choose factory, clean, twin-stripe, diagonal or chevron graphics; factory sponsors, no decals, lightning bolts, trail stars or checkered flags; six wheel finishes; and race italic, block, outline or digital numbers. Pick a custom stripe color or restore the factory livery. Changes are free, preview immediately in the garage and Body Shop, and save with your profile. All four bodies support the artwork, including Ravager RX. Liveries do not change performance or the fixed multiplayer specification.

Open **Race > Rivalries** to track the same five named drivers across completed solo races. Accept one active challenge: beat that driver once (350 DC), twice (650 DC), then win a clean duel with no contacts and less than three seconds off-course (1,000 DC). Each driver's three challenges pay once. Switching or pausing keeps progress. Head-to-head wins, losses and streaks save; qualifying, replay playback, abandoned races and multiplayer never advance them.

Open **Race > Team Career** to name your team and recruit one of those drivers. **T. Wynn is free**; other signings cost 1,500-6,000 DC once. Signed drivers can be selected again for free. In Career, your teammate wears your livery, retains their race number and own vehicle performance, and contributes championship points alongside you. A teammate cannot be your active rivalry challenge.

Each Career season has a separate three-team championship. Both drivers earn 100/75/60/50/40/30 points for P1-P6 using the race classification. The other four opponents form Ridge Union and Summit Motorsport. Each event stores your best combined team score; racing it again only adds an improvement, and changing teammates never reassigns existing points. Recruit before entering an event to score; past solo results are not awarded retrospectively. Team points use Career features only. A Career reset clears team results while keeping signings, rivalry progress and already-paid challenge rewards. This update migrates existing saves without another reset.

### Endurance Masters, photo mode and workshop

Open **Race > Endurance Masters** for Ridge Enduro (6 laps), Floodplain 9 (9 laps), and Coast Marathon (12 laps). These events have separate saved finishes, wins, best positions and times, plus repeat finishing purses. A first win in each pays an extra **600 DC** and earns a garage trophy. Completed endurance races also count toward eligible sponsor and rivalry objectives; they do not award Career event or team championship points.

Endurance wear includes a distance-based charge, making soft tyres wear faster than medium and hard compounds. Grip drops sharply above 50% wear. Boost only refills 8% of its tank each lap. Floodplain repeats its shower/drying cycle every five minutes. Choose an owned compound before starting and manage it over the full race distance. Rivals also keep their starting tyres for the whole event. Multiplayer keeps its existing specification and race rules.

After a solo race, choose **Watch Replay > Photo Mode** or press **P** in a replay. The replay freezes while a free camera moves around that moment: drag to look, **WASD** to move, **R/F** to rise/lower, arrow keys to look, **Shift** to move faster and the wheel to move forward/back. Touch movement buttons are included. Adjust the field of view, hide controls with **H**, and press **P** or **Save PNG** for a screenshot at screen or 2x resolution. PNGs contain only the rendered scene. **Esc** returns to the paused replay; it does not change race results or rewards.

Open **Upgrades > Personalize Your Garage** for Workshop, Ice Blue, Sunset Amber or Night Violet lighting, 60-140% brightness, team/checkered/champion banners, race-day or lounge decorations, and an earned trophy display. **View Garage** hides the menus for inspection; drag to turn the view and use the return button or **Esc** to restore the menus. Clear a Career season or win an Enduro to earn trophies. The champion banner unlocks with the first trophy. All workshop options are free, save automatically, and earned trophies remain after a Career reset. Existing saves migrate without a new reset.

### Engine Bay

Open **Engines** from the bottom menu or **Swap Engine** in Upgrades. The Inline engine is included; other engines must be purchased with Dirt Credits. Engine stages carry over between swaps. Hover over a silver engine cutaway to see its pistons, rotors and flames. The race HUD shows the live RPM dial beside the bottom-center speedometer.

The Electric powertrain has been removed. Existing profiles with it fitted switch to the included Inline engine on load; their credits, parts, cosmetics and progress are retained. A previous Purist setup using Electric also restores to Inline with its saved upgrade stages.

| Engine | Price | Driving character |
| --- | --- | --- |
| Inline | Included | Responsive turbo four-cylinder with exhaust pops at the staged limiter and a surge midway through first gear. |
| V Series | 8,000 DC | Low-end V8 torque and rear wheelspin on hard launches. Ease into the throttle as the clutch engages. |
| W Series | 10,000 DC | AWD launch control, heavier steering, and strong high-speed torque. |
| Flat | 9,000 DC | Lower center of gravity, less body roll, and cleaner rotation into corners. |
| Rotary | 11,000 DC | A high-revving six-speed engine. Stage it on the grid to avoid a bog, and shift near redline. |

All five engines use the original **Dirtline v11 audio**. Its continuous engine voices respond to RPM, throttle, shifting and turbo pressure, with the same engine previews, exhaust effects, tyre sounds, boost cues and mute controls as v11. The audio module is copied directly from that version.

The v11 sounds are generated locally and work offline. Earlier v12 recordings and their [audio credits and sources](src/assets/audio/ATTRIBUTION.txt) remain archived in the source folder; the live game uses the v11 audio module.

All speed readouts use **kmph (kilometers per hour)**. Turbo starts spooling above **19.3 kmph** under throttle. Its live pressure bar reflects RPM, throttle and shifts; boost increases acceleration and usable top speed, and higher stages build pressure faster and pull harder. Lifting, braking or using the clutch releases boost. **Tap Tab once to keep nitro running, then tap again to stop and save charge**; holding Tab does not repeatedly toggle it. Nitro partially refills each lap and fully refills at the start of a race. Braking, reverse, clutch, recovery, pausing, loss of focus or an empty tank stop it. Touch BOOST uses the same toggle, including in multiplayer; AI still use timed bursts.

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

### Multiplayer

Choose **Multiplayer → Invite Friend**, copy the five-character code, and share it with up to nine friends. Friends choose **Join a Friend**, enter the code, and press **Accept**. The host is Player 1; friends receive fixed, non-editable Player 2–10 seats in join order. Departed seats can be reused before the host starts; existing drivers keep their numbers. An eleventh driver receives “Lobby is full (10/10)”.

**Start** opens a ten-second vote for everyone. Only the seven default circuits appear; the five Career finale circuits are excluded. Players can change their vote until time runs out. The highest vote count wins; tied maps, or all defaults when nobody votes, are chosen at random. All browsers acknowledge loading the grid before the host begins the countdown.

Every driver receives the identical V Series engine, medium tyres, and Stage 5 handling, engine, acceleration, aero, turbo, nitro, and supercharger. The transmission starts in automatic; each driver can press **G** or click the **Transmission** control to choose manual independently. Use **Q / E** or the on-screen **Gear − / Gear +** buttons to shift, and hold **Shift** for the clutch. Numbered shift requests travel in the compact input packets and are applied once by the host; the selected mode, gear, clutch and limiter states synchronize back to the HUD. Garage upgrades, tuning, and Career unlocks do not enter multiplayer or get granted to your save. Players 1/2 share the front grid row, left/right, followed by 3/4, 5/6, 7/8, and 9/10. The car spawns and white box markings share the same grid coordinates.

Races last exactly four laps. Finishers immediately disappear from collisions, rendering, and the minimap while the race continues. Everyone sees finish announcements and a live leaderboard with millisecond finish times. **Redo Race** becomes available to connected players only after every driver finishes or is eliminated; it starts another map vote using the same room code.

The host simulates all cars with a fixed 90 Hz accumulator and targets 20 snapshots per second. Friends predict only their own car's motion at 90 Hz so throttle, braking, steering, clutch, and shifts respond locally. Each host snapshot acknowledges the last input it consumed; clients restore that state, replay unacknowledged inputs, and smooth ordinary position corrections over about 90 ms. Numbered shifts and one-shot boost requests are deduplicated. Other cars play through a 120 ms interpolation buffer with shortest-angle rotation and monotonic playback. A smoothed host-clock estimate prevents arrival jitter from repeatedly shifting the playback target; the extra 20 ms of delay adds headroom when one 50 ms snapshot is lost. Playback holds at the newest received state instead of extrapolating during longer outages. Laps, collisions between cars, weather, race clocks, finishes, and results remain authoritative on the host.

Realtime traffic uses versioned binary `ArrayBuffer`/`DataView` packets on both WebRTC and the encrypted public relay. A full ten-car snapshot is 974 bytes; a redundant input batch holds up to 24 numbered commands. The host encodes each snapshot once and reuses it for all peers. At 20 Hz with nine friends, snapshot payloads total about 175 KB/s of host upload before transport overhead. Control messages such as race start, lap crossings, voting, disconnects and final results remain reliable JSON. Each round-scoped `LAP` event includes the driver slot, completed lap, exact crossing time, lap split and best lap. Duplicate events are ignored, and delayed movement snapshots cannot overwrite confirmed lap timing. Network send deadlines retain their 50 ms phase and skip missed sends instead of bursting after a stall. Each WebRTC movement channel allows at most two outgoing packet sizes of queued data, including the new packet; congested peers skip obsolete sends independently and resume with fresh state when their buffers drain. Reliable controls bypass this movement budget.

Physics runs at most 12 fixed steps per background tick, discarding excess catch-up time after a long stall so a slow host can still service the network. Rendering stays capped at 60 FPS, and multiplayer now uses the same automatic resolution reduction as single-player when frame times exceed 20 ms. Development tools can inspect `session.performance` for physics steps/cost, discarded simulation time, queued realtime payload bytes per second, dropped sends, and prediction correction/replay counts. These payload counters exclude WebSocket/MQTT/WebRTC overhead.

Reliable round IDs prevent old events from affecting a rematch. Race updates, voting, and one-second heartbeats use a Worker clock with an interval fallback independent of rendering. Leaving a tab clears driving input and applies gradual braking; returning immediately restores control. Browsers can still suspend an entire process/device, in which case the four-second connection timeout removes that player. Track loading uses the existing 20-second loading deadline so expensive scene creation does not falsely disconnect a player before the race starts. Protocol version 4 isolates older builds: after an update, refresh the game on every device and create a new room.

A closed/failed channel, offline event, or four seconds without packets removes a driver and announces elimination. In a 1v1, the remaining driver wins immediately. The disconnected browser receives the Connection Lost screen and must leave the race. If the host disappears, a connected 1v1 opponent wins by forfeit; larger races close because the authoritative host is gone. There is no host migration.

The PeerJS 1.5.4 browser library loads from the requested CDN. Drivers connect only to the host. Direct WebRTC uses reliable control channels and unordered realtime channels with retransmission disabled. Both channels must open before a driver claims a seat. Direct and relay attempts can overlap; the first complete pair wins and unused attempts close without adding duplicate players. PeerJS's public signaling service establishes rooms. The game supplies explicit STUN settings instead of PeerJS's unavailable default TURN servers. Serve the game over HTTPS or localhost for consistent browser support.

### Automatic multiplayer relay

When a direct connection stalls, the game uses MQTT over secure WebSockets through the public [EMQX](https://www.emqx.com/en/mqtt/public-mqtt5-broker) or [Mosquitto](https://test.mosquitto.org/) community service. Both support anonymous connections. The host listens on both services; each joining player keeps the first working connection. Lobby controls, votes, driving inputs, and race snapshots all use the fallback when selected. No retained messages or persistent broker sessions are used, and leaving closes the connections. Realtime packets are coalesced under congestion instead of queuing old car positions.

The game encrypts relay payloads with AES-GCM using a key derived from the room code and rejects duplicate/out-of-order packets. Five-character invite codes are for casual rooms and are not strong passwords. Only multiplayer game messages use these brokers; browser saves and account credentials are not sent. These are shared public community services without uptime or latency guarantees. Relayed races can have higher latency, and a firewall blocking both WebRTC and the WSS endpoints can still prevent joining.

Dedicated TURN remains optional. To use your own provider, copy `.env.example` to `.env.local` in the project root and set `VITE_TURN_URLS`, `VITE_TURN_USERNAME`, and `VITE_TURN_CREDENTIAL`. Restart development or rebuild after changing them. For GitHub Pages, the workflow also accepts repository Actions variable `TURN_URLS` and Actions secrets `TURN_USERNAME` and `TURN_CREDENTIAL`; leave all three unset for the automatic public fallback. TURN credentials are embedded in the browser build, so use client credentials rather than account passwords or management API keys.

`node artifacts/multiplayer-relay-qa.mjs direct delayed fallback backup` checks real browser connections, prediction with an 800 ms input delay, three-player racing with WebRTC disabled, backup-broker availability, exact results, and rematches. The local Playwright path in that script may need adjustment on another machine. Routine `npm test` uses in-memory transports and needs no public broker; it includes binary validation, 20 Hz cadence, loss/jitter/reconciliation, reliable lap timing, terminal results, two-packet congestion limits, and bounded catch-up checks. `node artifacts/multiplayer-jitter-qa.mjs` compares 100 ms and 120 ms interpolation in two Chromium pages over real unordered WebRTC with 75 ms injected one-way latency, +/-10 ms jitter and isolated 10% snapshot loss; it reports pauses, catch-up speed, backwards motion and extrapolation, and checks reliable lap delivery. This diagnostic uses controlled constant-speed motion to isolate netcode behavior. Set `PLAYWRIGHT_MODULE` to your local Playwright module path if the script default does not exist.

Integration hooks:

| Hook | Location |
| --- | --- |
| Default map allowlist, 10 seats, four laps, shared Stage 5 V preset | `src/multiplayer-rules.js`: `DEFAULT_MAP_INDICES`, `MAX_PLAYERS`, `MULTIPLAYER_LAPS`, `multiplayerTune` |
| Shared white grid boxes and left/right spawn coordinates | `src/track.js`: `startingGridSlot`, `GRID_ROWS`, `GRID_LANE`; consumed by `race.js` and `circuit-scene.js` |
| Existing lap counter and exact finish crossing time | `src/race.js`: `stepRace`; multiplayer finishes have no single-player track penalty |
| Host simulation, compact snapshots, client interpolation | `src/multiplayer-race.js`: `advanceMultiplayerRace`, `snapshotRace`, `createSnapshotBuffer` |
| Local prediction, acknowledged input replay, smooth corrections | `src/multiplayer-prediction.js`: `createLocalPrediction`; `src/race.js`: `stepPredictedCar` |
| Versioned binary input/snapshot codecs | `src/multiplayer-packets.js`: `encodeInput`, `encodeSnapshot`, `decodeRacePacket` |
| Voting, loading acknowledgements, elimination, reliable results, rematches | `src/multiplayer-session.js`: `createMultiplayerSession` |
| PeerJS room codes, star connections, heartbeat timeout | `src/multiplayer.js`: `makeMultiplayer`, `configureRealtimeChannels` |
| Automatic encrypted WebSocket fallback, two public brokers | `src/multiplayer-relay.js`: `createRoomRelay` |
| Menu, circuit artwork, readable code input, live votes/results, lost overlay | `src/multiplayer-ui.js`, `src/circuit-art.js`, `src/index.html`, `src/style.css`, `src/design.css` |
| Scene installation and rAF render hook | `src/main.js`: `installMultiplayerRace`, multiplayer branch of `frame` |
| Independent background clock and one-time save migration | `src/background-clock.js`, `src/progression.js` |

### Driver HQ, bodies, rewards and replays

**Season 6 exclusive: Ravager RX.** Clear all ten Season 6 event targets, then claim **Season 6 graduate** in Driver HQ > Milestones to receive 6,000 DC and this fourth body. It cannot be purchased. Saves that already claimed the Season 6 milestone receive the body automatically on load, without a second credit payout. The reward stays owned after a Career reset. Previous Vesper ownership and selection migrate to Ravager RX.

Ravager RX is a new model built from scratch in the game's stock-car style: squared shoulders, riveted wide fenders, a raised cowl hood, hood extractors, scowling rectangular lamps, a recessed mesh grille, full racing cabin with window nets, six-spoke forged wheels, side-exit exhausts, a deep splitter and a braced rear wing. Its Season 6 works package includes fixed maximum-stage aerodynamics. Paints, custom liveries, dirt, brake lights, nitro flames, garage previews and race replays use the new body. Its geometry is authored directly in code.

The garage's **Horsepower** row replaces Race Tyres. It shows estimated peak mechanical hp for the fitted engine and upgrade stages, including full turbo pressure and supercharger torque, before temporary nitro assistance. Engine swaps and upgrades update the figure; all other engine specs and tyre selection controls remain available.

Open **Upgrades > Body Shop / Driver HQ** for **Car Bodies**, **Milestones**, and **Sponsors**. Career's selected-event details also link to Driver HQ. The former Stock Series division is now named **Career**; the Race menu still contains Career and Purist League. Existing save keys and the release reset marker are unchanged.

- **Car bodies:** Trail Stock is included. Buy Comet Fastback for **4,500 DC** or earn it through the Season 1 milestone; buy Apex Coupe for **9,500 DC** or earn it through Season 4. Preview every body in 3D, drag or use the rotation buttons, then buy/equip it. Each unlock has its own lower-body profile, nose, rear treatment, lighting, wheel design and graphics. Comet Fastback is a tall-shouldered muscle racer with four round lamps, a power-bulge hood, window louvers and a ducktail; Apex Coupe is a low GT with a wedge nose, side intakes, flying buttresses, LED signatures, turbine wheels and a diffuser. The chassis, physics, engine and aero compatibility stay shared. Existing owners receive the new designs automatically. Purist eligibility is unchanged. The private multiplayer grid retains its existing shared specification.
- **Milestones:** Claim a reward after clearing all ten targets in each season, and after collecting **30 / 90 / 180 Career stars**. Season rewards pay **1,000-6,000 DC**; star rewards pay **1,500 / 4,000 / 10,000 DC**. Season 1 and 3 also award bodies. Existing eligible saves can claim them. Already-owned reward bodies are kept and the listed credits still pay. Each reward can be claimed once per profile.
- **Sponsors:** Choose one of five contracts for finishes, podiums, wins, clean driving, or a Perfect Start. Only the contract active when a solo race starts advances at its finish. Career, Quick Race and Purist count; qualifying, multiplayer, abandoned races and replay playback do not. Switching or pausing preserves progress. Each contract pays automatically once, with its payout shown separately on the results screen.
- **Race replays:** After a completed solo race, select **Watch Replay** on the results screen. Pause/play, restart, scrub the timeline, choose **0.5x / 1x / 2x**, and switch **Chase / Orbit / Overhead** cameras. **Back to Results** or Escape restores the result view. The latest completed solo race is held in memory until starting another race, returning to the garage, or reloading. The recorder retains the full race with a fixed frame budget, reducing sample frequency on longer sessions and interpolating playback. It records car motion; it does not resimulate physics, particles or weather, change results, or pay rewards. Qualifying and multiplayer do not offer replays. Replays are not exported or written to browser saves.

Career reset clears event progress while preserving credits, bodies, milestone claims, and sponsor progress. Repeating a season after resetting cannot pay an already-claimed milestone again. Purchases, claims, equipped bodies and contracts save in the current browser profile; the existing session-only warning still applies if browser storage is unavailable.

Run `node artifacts/driver-expansion-qa.cjs` against the dev server on port 5174 after building to check the new menus, body purchase/refit, save reload, reward claims, sponsor payout, replay state isolation, responsive layouts and offline launcher. The script's Playwright path may need adjustment on another computer. Unit coverage is in `test/driver-expansion.test.js`.

### Develop

```sh
npm install
npm run dev
```

`npm run build` rebuilds the offline HTML game in `dist/`. `npm test` checks powertrains, race physics, lap timing, part purchases, and Career progression.
