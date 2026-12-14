// Deterministic screenshot staging: each ?shot= scene builds a real battle
// state through the same rules the game uses, then freezes it mid-decision so
// the cover shows grid, move/range overlays, turn order and forecast at once.
import {
  attackTilesFrom, buildQueue, chapterGrade, exposureAt, forecast,
  newBattle, pathTo, reachableTiles, strikeTilesNow, targetsFrom, threatTilesFor,
} from './rules.js';

function baseView(state) {
  return {
    state, reach: null, threatTiles: null, path: null, hover: null,
    aimTiles: null, selected: null, inspect: null, forecast: null,
    forecastPair: null, log: [], floaters: [], anims: new Map(),
    banner: null, hint: '', rangeTiles: null, danger: null, showThreat: true,
    threatNow: null,
  };
}

function setHp(state, name, hp) {
  const u = state.units.find(v => v.name === name);
  if (u) u.hp = hp;
  return u;
}
function place(state, name, x, y) {
  const u = state.units.find(v => v.name === name);
  if (u) { u.x = x; u.y = y; }
  return u;
}
// Enemy threat is move + range, exactly as the live game draws it.
const threatOf = state => threatTilesFor(state, 'enemy');

// Cover: Wren the archer mid-activation on the pinewood road — blue move
// tiles, red enemy reach, a dotted path, forecast open on the brute.
function shotMove(seed, t) {
  const state = newBattle(1, seed);
  state.round = 4;
  place(state, 'Bram', 6, 6); setHp(state, 'Bram', 24);
  place(state, 'Sella', 3, 7); setHp(state, 'Sella', 26);
  const wren = place(state, 'Wren', 5, 7); setHp(state, 'Wren', 19);
  place(state, 'Ivo', 4, 8); setHp(state, 'Ivo', 20);
  place(state, 'Odile', 6, 8); setHp(state, 'Odile', 23);
  place(state, 'Tomas', 7, 6); setHp(state, 'Tomas', 21);
  const ghor = place(state, 'Ghor', 8, 4); setHp(state, 'Ghor', 27);
  place(state, 'Veska', 2, 5); setHp(state, 'Veska', 15);
  place(state, 'Pell', 7, 5); setHp(state, 'Pell', 28);
  place(state, 'Mother Sable', 9, 2);
  place(state, 'Rook', 11, 3); setHp(state, 'Rook', 18);
  place(state, 'Nyx', 10, 5);
  state.queue = buildQueue(state);
  // Wren acts now; two raiders already spent this round.
  state.queue = [wren.id, ...state.queue.filter(id => id !== wren.id)];
  state.activeId = wren.id;
  const view = baseView(state);
  view.selected = wren;
  view.inspect = wren;
  view.reach = reachableTiles(state, wren);
  view.threatTiles = threatOf(state);
  view.threatNow = strikeTilesNow(state, 'enemy');
  view.path = pathTo(view.reach, 6, 5);
  view.hover = { x: 6, y: 5 };
  // Forecast and range ring are priced from the hovered stand (6,5), where
  // Ghor is inside Wren's 2–3 bow band; danger prices that same tile.
  const ghost = { ...wren, x: 6, y: 5, movedTiles: 3 };
  view.rangeTiles = attackTilesFrom(state, wren, 6, 5);
  view.danger = exposureAt(state, wren, 6, 5);
  view.forecast = forecast(state, ghost, ghor);
  view.forecastPair = [wren, ghor];
  view.log = [
    'Sella rides down Veska for 9.',
    'Ghor smashes Bram for 6. Counter 4.',
    'Odile mends Bram +10.',
    'Wren to act — Volley ready.',
  ];
  view.hint = 'Wren: blue = move · amber ring = bow range 2–3 · red hatch = enemy reach (T)';
  void t;
  return { view, mode: 'move' };
}

// Deployment: chapter one opening, both warbands facing over the ford.
function shotDeploy(seed) {
  const state = newBattle(0, seed);
  state.queue = buildQueue(state);
  state.activeId = state.queue[0];
  const view = baseView(state);
  const active = state.units.find(u => u.id === state.activeId);
  view.selected = active;
  view.inspect = active;
  view.threatTiles = threatOf(state);
  view.threatNow = strikeTilesNow(state, 'enemy');
  view.log = [
    'Raiders hold the far bank.',
    'Red hatch: where they can strike next.',
    'Rout them before dusk.',
  ];
  view.banner = {
    title: state.map.title,
    sub: state.map.intro + '\nFastest units act first — watch the turn order.',
  };
  view.hint = 'Both warbands deployed — red hatch is raider reach, blue will be your move';
  return { view, mode: 'intro' };
}

// Combat: Bram toe-to-toe with Cassian, forecast open, damage numbers flying.
function shotCombat(seed, t) {
  const state = newBattle(2, seed);
  state.round = 6;
  const bram = place(state, 'Bram', 7, 3); setHp(state, 'Bram', 22);
  place(state, 'Sella', 5, 4); setHp(state, 'Sella', 17);
  place(state, 'Wren', 6, 6);
  place(state, 'Ivo', 9, 5); setHp(state, 'Ivo', 14);
  place(state, 'Odile', 8, 6);
  place(state, 'Tomas', 9, 3); setHp(state, 'Tomas', 25);
  const cassian = place(state, 'Cassian', 7, 2); setHp(state, 'Cassian', 31);
  place(state, 'Ser Halden', 5, 2); setHp(state, 'Ser Halden', 26);
  place(state, 'Mother Sable', 9, 2); setHp(state, 'Mother Sable', 12);
  place(state, 'Marn', 7, 5); setHp(state, 'Marn', 20);
  place(state, 'Rook', 11, 3);
  place(state, 'Nyx', 3, 4); setHp(state, 'Nyx', 9);
  place(state, 'Veska', 10, 5); setHp(state, 'Veska', 23);
  bram.guard = 5;
  state.queue = buildQueue(state);
  state.queue = [bram.id, ...state.queue.filter(id => id !== bram.id)];
  state.activeId = bram.id;
  const view = baseView(state);
  view.selected = bram;
  view.inspect = bram;
  view.hover = { x: cassian.x, y: cassian.y };
  view.threatTiles = threatOf(state);
  view.threatNow = strikeTilesNow(state, 'enemy');
  view.rangeTiles = attackTilesFrom(state, bram, bram.x, bram.y);
  view.danger = exposureAt(state, bram, bram.x, bram.y);
  view.forecast = forecast(state, bram, cassian);
  view.forecastPair = [bram, cassian];
  view.floaters = [
    { x: 7, y: 2, text: '-8', color: '#ff7a5c', born: t - 420 },
    { x: 9, y: 5, text: 'CRIT -13', color: '#ffd23c', crit: true, born: t - 650 },
    { x: 8, y: 6, text: '+10', color: '#7fe08f', born: t - 300 },
  ];
  view.log = [
    'Ivo crits Marn for 13!',
    'Cassian hits Bram for 5. Counter 3.',
    'Odile mends Ivo +10.',
    'Bram to act — Shieldwall up.',
  ];
  view.hint = 'Bram: amber ring = strike range · forecast shows the counter before you commit';
  void targetsFrom;
  return { view, mode: 'act' };
}

// Victory: the ford held, grade banner over the quiet field.
function shotVictory(seed) {
  const state = newBattle(0, seed);
  state.round = 7;
  state.winner = 'player';
  place(state, 'Bram', 7, 3); setHp(state, 'Bram', 18);
  place(state, 'Sella', 6, 2); setHp(state, 'Sella', 21);
  place(state, 'Wren', 5, 4);
  place(state, 'Odile', 7, 5);
  place(state, 'Tomas', 8, 3); setHp(state, 'Tomas', 24);
  for (const u of state.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
  state.queue = buildQueue(state);
  state.activeId = state.queue[0];
  state.stats = { dealt: 148, taken: 61, healed: 34 };
  const view = baseView(state);
  view.inspect = state.units.find(u => u.name === 'Bram');
  view.selected = view.inspect;
  const g = chapterGrade(state);
  view.log = [
    'Ghor has fallen.',
    'The ford road is clear.',
    `Chapter won in 7 rounds — grade ${g.grade}.`,
  ];
  view.banner = {
    title: `⚑ Chapter won — Grade ${g.grade}!`,
    sub: `7 rounds (par ${state.map.par}) · all ${g.total} Fordwatch standing\nClick for the next chapter.`,
  };
  view.hint = 'The ford is held — click for Chapter 2 · Pinewood Ambush';
  return { view, mode: 'over' };
}

export function stageShot(name, seed, t) {
  switch (name) {
    case 'deploy': return shotDeploy(seed);
    case 'combat': return shotCombat(seed, t);
    case 'victory': return shotVictory(seed);
    case 'move': default: return shotMove(seed, t);
  }
}
