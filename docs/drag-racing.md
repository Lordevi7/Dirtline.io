# Drag racing

The Drag Race card uses original game artwork (`src/assets/race-drag.webp`),
rendered with the same car models, scenery and renderer as the Career cards.
Re-export it with `node artifacts/capture-drag-art.cjs` while Vite runs on port 5176.

Reference checked: [NHRA, Race Day 101](https://www.nhra.com/nhra-101).
The layout follows the standing start, two lanes, staging beams and independently
timed runs described there. NHRA uses pre-stage/stage indicators, amber lamps,
green and red; Dirtline deliberately uses the requested custom five lamps that
switch from red to green together after a random 2–6 second delay.

The strip is flat asphalt, from -60 m to 750 m, with the starting beam at 0 m.
Cars spawn at -22 m in the -30 to -10 m burnout box. Burnout takes two seconds
of throttle and brake together, with the clutch released. The simplified beam
sensor is 2.5 m ahead of the car center. Stage at center -3 m ±0.35 m, below
0.3 m/s, for one second. Backing out before green cancels the pending start.
Progress, projection, road geometry and minimap use the same straight track;
neither endpoint wraps onto a return road.

Entry costs 200 DC for 201 m and 300 DC for 402 m. Winner payouts are 400 DC
and 500 DC total. Every attempt, including a retry, pays entry. Leaving or a
false start forfeits it. Weekly rewards are additional and identified separately.
An opponent's false start awards the win and purse but no personal best or weekly
completion. Pause freezes simulation time, including the sampled light delay.

Validation: `node --test test/drag-race.test.js test/competitive.test.js`,
`npm test`, `npm run build`, and `node artifacts/drag-race-qa.cjs` with the Vite
dev server on port 5176. The browser checks save isolation, menus at desktop
and phone sizes, burnout, staging, lights, pause, fees, both distances and results.
