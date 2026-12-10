# Branching Career — December 8, 2026

The Career map has six chapter tabs, ten championship nodes per chapter and two optional branches of three nodes. Existing main-tour records and season rewards retain their original identities. The new records occupy `branchRecords`; route payout flags occupy `branchRouteClaims` in the existing browser profile. Old saves receive empty branch records without changing earned currency, inventory or main-tour progress.

## Routes and rewards

Credit Run opens after the chapter's second main race. Skill Contract opens after its fifth main race. Each following branch node requires the preceding node's finish target. Neither route excludes the other, and they do not gate the main championship. A returning completed branch remains usable if a legacy save lacks a gate record.

Bonus races use the fitted car, six drivers, two laps, the event's own circuit and predictable event opponents. They ignore Quick Race modifiers. All finishes pay a purse. A finish within the placing target can award the first-clear bonus and its contract. Contracts use real clean laps, nitro usage, final position or finish time. A contract can be earned on a later clear. The third successful race awards the route completion chest. Next Bonus Race, retry, restart, replay and Photo Mode preserve the correct route and circuit.

| Reward | Range |
| --- | --- |
| Finish purse | 310–1,035 DC, repeatable |
| First clear | 1,250–3,250 DC, once per event |
| Contract | 300–800 DC, once per event |
| Route completion | 1,800–4,800 DC, once per three-race route |
| Total unique bonuses | 140,400 DC across 36 events and 12 routes |

Completing both Chapter 1 branches with wins and all contracts pays 17,610 DC, including finish purses. The main event path retains its previous payouts. Bonus races record their own best rank, time and three stars and leave championship records, points, sponsor/rivalry progress and mastery untouched. Qualifying, other leagues, solo challenge modes, unfinished races, wrong circuits and duplicate result processing cannot receive branch rewards. Credits retain the existing 9,999,999 cap.

Career reset clears main and branch race results while retaining paid flags and route claims. This permits replay progression without duplicating one-time payouts.

## Visual references

The visual direction uses chapter navigation, a connected map, dark blue panels, angular cards, bright selected states, a car image and a prominent payout panel. The product uses Dirtline's own existing artwork, names and branding.

- [Gameloft career help](https://gameloft.helpshift.com/hc/en/15-asphalt-legends/search/?q=career): race objectives and flags unlock further Career races.
- [Asphalt career chapter database](https://asphalt9.info/asphalt9/game-mode/career/): chapter and season organization.
- [Chapter 1 visual reference](https://asphalt9.info/asphalt9/game-mode/career/chapter-01-welcome-to-asphalt/): chapter title, car imagery, dark background and strong accent treatment. The reference screenshot is saved only in `artifacts/asphalt-career-reference.jpg`.

## Validation

`npm test`: **208 passed, 0 failed**. The seven additional tests cover all 36 events, unlock chains, save normalization, actual reward formulas, missed targets, delayed contracts, repeat payouts, route chests, invalid contexts, reset protections and the currency cap.

`npm run build`: self-contained offline game rebuilt. `node artifacts/career-branches-qa.cjs`: development and offline browser checks cover map selection, locked previews, actual route entry, restart/retry/next, HUD objectives, wallet payouts, route completion, save/reload, ordinary Career, replay/photo, portrait and landscape layouts, keyboard scrolling and touch interaction. Results are in `artifacts/career-branches-report.json`.

Browser test hooks are injected only into development responses and do not ship in `dist/index.html`. Screenshots use `artifacts/career-*`. Mobile checks use browser touch emulation.
