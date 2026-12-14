# ⚑ Fordwatch

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Niuyyuy/fordwatch-tactics-2026/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Niuyyuy/fordwatch-tactics-2026/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entry for the make.fun bounty **Make the best turn-based tactics game**:
https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600

Raiders hold the river fords. You command the Fordwatch — knight, rider,
archer, mage, cleric and spearman — through a three-chapter campaign on a
15×11 grid: the Shallow Ford, the Pinewood Ambush, and Bannerfall against
Warlord Cassian himself.

## How it plays

- **Initiative turn order** — every unit acts in speed order, shown on the
  strip across the top; fast stalkers jump the queue, slowed units slip back.
- **Move, then strike** — blue tiles are your reach over real terrain costs;
  the amber diamond ring is your strike range (a bow's 2–3 band included),
  drawn from the tile you are hovering. A dotted path previews the route.
- **Enemy threat, honestly drawn** — pale red tiles are everywhere a raider
  can strike next activation (move + range, not just where they stand);
  hatched tiles they can hit without moving at all. Press **T** to toggle.
- **Danger forecast** — hovering any blue tile prices that stand: how many
  foes can reach it and roughly how much damage to expect next round.
- **Honest forecasts** — damage, hit, crit and counterattack are shown before
  you commit, from the same maths that resolves the blow. Hovering a foe
  forecasts from your safest reachable striking stand.
- **Rally** — when a unit falls, its nearby allies rally (+2 Atk, +10 Hit
  for a round), so finishing someone inside their friends' reach has a
  price. The objective tracker, both rosters and a chapter-clear grade
  (S/A/B/C by rounds vs par, units standing, health kept) stay on screen.
- **Terrain matters** — pinewood and reeds hide you, high banks extend bow
  range, forts and villages heal, the river blocks.
- **Signature skills** — Shieldwall, Volley, Ember Nova, Bright Mend, River
  Charge, Brace, and the raiders' own Sunder, Wither and Bannerfall.
- **An AI that plans** — raiders score every stand-and-strike pair by expected
  damage, lethality, counter risk and cover before they move.

## Controls

Mouse: click a blue tile to move, click a foe in range to strike; hover any
tile to price its danger.
Keyboard: arrows/WASD move the cursor, Enter confirms, Q skill, Space wait,
Esc undo move, T threat overlay, M sound.

## Run it

Static files, no build step, no network: open `game/index.html` in a desktop
browser, or `node serve.ts` and visit http://localhost:8080.
Hand-in program: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
(Node 22, standard library only).

## Layout

- `game/src/data.js` — terrain, classes, rosters, the three maps
- `game/src/rules.js` — initiative, movement, combat maths, skills, raider AI
- `game/src/render.js` — the canvas stage: grid, overlays, tokens, panel
- `game/src/main.js` — controller: input, animation, campaign flow
- `game/src/shots.js` — deterministic `?shot=` screenshot scenes
- `game/src/audio.js` — synthesized sound, no audio files
- `game/src/rng.js` — seeded random stream for every roll
