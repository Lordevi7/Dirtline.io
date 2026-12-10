# Dirtline driving guide

Open `index.html` to launch the rebuilt offline game. Saves stay in the browser and origin where they were earned. Keep using the same browser and file location to retain file-origin storage.

## Controls and cameras

| Input | Action |
| --- | --- |
| W / S | Accelerate / brake then reverse |
| A / D | Steer |
| Space | Brake; tap while turning to initiate a drift |
| Tab | Toggle nitro |
| Shift | Clutch |
| G | Automatic / manual transmission |
| Q / E | Manual downshift / upshift |
| F or signature button | Activate the fitted body's ability |
| R | Recover in solo play |
| Esc | Pause solo play |

Touch steering, pedals, boost, transmission, shifts and ability controls use the same actions. Press W at GO for a Perfect Start, or stage with W + Shift and release Shift on green.

Races use the chase camera, with speed, gear and RPM on the HUD. Replays offer Chase, Orbit, Overhead and Photo Mode.

## Career and upgrades

Career's six chapters each contain ten main races and two optional three-race branches. Scroll the map sideways or use its arrow controls; keyboard users can use Left/Right, Home and End while the map is focused. Select a locked node to see its unlock requirement. Chapter tabs let you preview later chapters.

Clear main race 2 in a chapter for **Credit Run**, and main race 5 for **Skill Contract**. Finish each bonus race at its stated placing target to unlock the next node in that branch. Both branches stay available. Every finish pays Dirt Credits, even when you miss the target. A first clear, an optional contract and completing all three races add separate one-time bonuses. The event panel shows the maximum remaining payout, the finish purse and the contract. The contract also appears during racing. Replaying pays the finish purse again; a missed contract can be collected on a later successful clear. Bonus races do not advance main-tour stars, championship points, sponsors, rivalries or body mastery.

Route records and paid rewards survive reload. Career reset clears race results and unlock progress while retaining coins and paid flags, so one-time bonuses cannot be collected again after a reset.

Normal Career and championship features run **two laps**. Qualifying remains **one lap**. Time targets scale with distance; finishing purses and first-clear bonuses keep their existing values. Normal Quick Race and Purist stay three laps; Endurance keeps its own distances.

Choose an optional objective before entry:

- **Clean lap:** complete a full lap with no contact, recovery or off-track driving. A later lap can still qualify if the first was spoiled.
- **Slipstream:** accumulate five seconds of actual drafting above 30 km/h.
- **No nitro:** reach the finish without using nitro. Turbo and body abilities are allowed.

Live progress and the result appear on screen. On an event's first completed race, meeting the objective pays **100 DC once**. It is independent of track challenges and stars. Qualifying, abandoned races, repeat events and replay playback do not award it. An already-completed legacy event remains completed. Resetting Career does not clear paid objective flags.

| Stage | Engine price | Cumulative engine spend |
| --- | ---: | ---: |
| 1 | 700 DC | 700 DC |
| 2 | 2,200 DC | 2,900 DC |
| 3 | 5,200 DC | 8,100 DC |
| 4 | 10,000 DC | 18,100 DC |
| 5 | 16,000 DC | 34,100 DC |
| 6 | 24,000 DC | 58,100 DC |
| 7 | 34,000 DC | 92,100 DC |

Handling costs 45%, aerodynamics 60%, acceleration 75%, turbo 90%, nitro 70% and supercharger 105% of that stage's engine price, rounded to 50 DC. Handling and aero provide affordable control improvements. There are no season locks; daily rewards, sponsors and repeat-race earnings can accelerate purchases. Owned parts refit freely; no retroactive charges apply. Engine swap and tyre prices are unchanged.

## Quick Race event types

Select a circuit and **Event Type** in Quick Race. All four special modes use your fitted car and award **records and medals only: no credits**. They do not advance Career, standard Quick Race records, sponsors, rivalries, team standings, body mastery or rival experience. Retry keeps the mode and circuit.

| Mode | Rules | Bronze / Silver / Gold |
| --- | --- | --- |
| Drift Events | Solo, 90 seconds. Drift forward above 30 km/h on track. Score = km/h × slip angle in radians × 4 × multiplier per second. Add 0.25× each three continuous drifting seconds, up to 3×. Bank after one second without a drift. Contact, recovery or leaving track loses the chain; banked points remain. A clean chain also banks at time-up. | 1,500 / 3,500 / 6,000 points |
| Ghost Time Trial | Solo, three laps. The previous best valid lap is a translucent non-colliding ghost. Recovery/off-track invalidates the current lap; later laps can qualify. First attempts work without a ghost. Best records identify the car, engine, tyres, upgrades and body build. | 120% / 110% / 100% of the circuit's standard three-lap target divided by three |
| Elimination | Six cars. Last place is removed at 60 seconds, then every 30 seconds. Progress decides position; initial grid order breaks exact ties. Eliminated cars stop participating in collisions and simulation. Your run ends on elimination or victory. | P3 / P2 / P1 |
| Police Pursuit | Drive 1.5 circuits to the green escape gate. Police chase, intercept and reinforce as pressure increases. Roadblock arrows and HUD warnings show the gap. If blocked, reverse and aim for that gap. Being pinned near police fills BUSTED in about seven seconds; breaking free drains it. Recovery adds 20% to BUSTED. | Escape / escape within 120% of the chase target / beat the chase target with peak BUSTED under 35% |

The pursuit time target is half the standard three-lap race target, matching its 1.5-circuit chase distance. It is a checkpoint escape, with no lose-the-police timer or endless survival requirement.

Ghost poses use bounded browser IndexedDB storage, one best valid lap per circuit. Only a faster valid lap replaces it. If storage is blocked or full, the trial still runs and local profile records remain available. File-origin IndexedDB behavior varies by browser.

## Car body progression

Open **Upgrades > Car Body**. Every car respects your fitted engine and normal upgrades.

Clear a season's ten event targets and claim its milestone before buying a new body: **Season 1 / Comet Fastback / 10,000 DC**, **Season 4 / Apex Coupe / 30,000 DC**, **Season 6 / Ravager RX / 50,000 DC**. Claiming unlocks the purchase; buying equips the body. Owned bodies refit freely. Unlocks and purchases survive reloads and Career resets, and older saves keep bodies already owned.

| Body | Strengths | Tradeoffs | Signature (duration / cooldown from activation) |
| --- | --- | --- | --- |
| Trail Stock | Forgiving control, predictable brakes; original starter performance | Less power and speed than reward cars | None |
| Comet Fastback | Launches and straight-line pull | Wheelspin, wider cornering | Launch Surge: acceleration burst, 3 s / 22 s |
| Apex Coupe | Precise steering, asphalt grip | Reduced mud/rough grip | RAPID-SHIFT MODE: removes shift torque cuts in manual and automatic, 5 s / 24 s |
| Ravager RX | Loose-surface traction and stability | Heavy feel, slower rotation | Traction Burst: loose-surface delivery and grip, 5 s / 25 s |

Abilities use F or the ability button. The button shows readiness, remaining active time and cooldown. Purist disables them with other boosts.

Each reward body offers five mastery challenges:

1. Win three completed races: exclusive heritage livery (championship livery for RX).
2. Complete five clean laps: progress toward the final Works version.
3. Activate its signature ten times in completed eligible races: signature exhaust effects.
4. Clear both exclusive series rounds: race vents, arches and wings.
5. Win its exclusive duel/invitational and finish all four prior challenges: Works package, switchable in Bodywork.

Mastery counts Career, standard Quick Race, eligible leagues and body series. Qualifying, abandoned races, replay playback and the four record-only modes do not advance it. Mastery survives reload and Career reset.

| Body | Two build branches | Price per branch | Exclusive series |
| --- | --- | ---: | --- |
| Comet | Drag Pack: more launch/torque, wider turning. Touring: stability/braking, less launch. | 1,800 DC | Muscle Mile, Coast Thunder, then Cruz Muscle Duel |
| Apex | Sprint Gearbox: acceleration and four-second shorter ability cooldown. Apex Chassis: asphalt grip/steering, slightly less torque. | 2,400 DC | Precision Lines, Summit Accuracy, then Vale Precision Duel; clean finishes required |
| Ravager | Rally Raid: rough grip/torque, slower rotation. Rallycross: steering/launch, less stability. | 3,200 DC | Mud Masters, Quarry Assault, then difficult Champions Invitational |

Buy a branch once and switch freely between owned branches or Factory. Each body series uses two laps, awards mastery, and stays separate from ordinary race rewards. Fit the matching body to enter. Clear both rounds before its duel. The Works package adds racing equipment and a small speed improvement while retaining the fitted engine.

Career reward claims display a concise strengths/weaknesses/ability summary. The same summary stays in Bodywork; no introduction or test drive is required. Ravager's Season 6 claim has a special champion presentation. Existing Ravager and retired Vesper ownership stays intact.
