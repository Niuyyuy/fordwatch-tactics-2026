// Fordwatch rules: battle state, initiative order, movement, combat maths,
// signature skills and the raider AI. Pure logic — no DOM — so the same code
// drives the browser game and the headless balance checks.
import { CLASSES, COLS, MAPS, ROWS, TERRAIN } from './data.js';
import { makeRng } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
export function spawnUnit(spec) {
  const c = CLASSES[spec.cls];
  return {
    id: nextId++, cls: spec.cls, name: spec.name, side: spec.side,
    x: spec.x, y: spec.y, hp: c.hp, maxHp: c.hp,
    atk: c.atk, def: c.def, spd: c.spd, move: c.move,
    range: c.range.slice(), hit: c.hit, crit: c.crit,
    acted: false, cd: 0, guard: 0, braced: false, slowed: 0, sundered: 0,
    inspired: 0,
    movedTiles: 0, kills: 0, alive: true,
  };
}

export function newBattle(mapIndex, seed) {
  const map = MAPS[mapIndex];
  const units = [...map.player.map(spawnUnit), ...map.enemy.map(spawnUnit)];
  const state = {
    mapIndex, map, units, rng: makeRng(seed), round: 1,
    queue: [], activeId: null, phase: 'intro', log: [],
    winner: null, stats: { dealt: 0, taken: 0, healed: 0 },
  };
  state.queue = buildQueue(state);
  state.activeId = state.queue[0];
  return state;
}

// Initiative: fastest first; ties go to the Fordwatch, then roster order.
// The queue is the visible turn order strip, rebuilt every round.
export function buildQueue(state) {
  return state.units.filter(u => u.alive)
    .sort((a, b) => effSpd(b) - effSpd(a) ||
      (a.side === b.side ? a.id - b.id : a.side === 'player' ? -1 : 1))
    .map(u => u.id);
}
export const effSpd = u => Math.max(1, u.spd - (u.slowed > 0 ? 2 : 0));
export const effDef = u => Math.max(0, u.def + u.guard - (u.sundered > 0 ? 3 : 0));

export const unitAt = (state, x, y) =>
  state.units.find(u => u.alive && u.x === x && u.y === y) || null;
export const terrainAt = (state, x, y) => TERRAIN[state.map.rows[y][x]];
export const activeUnit = state => state.units.find(u => u.id === state.activeId) || null;

// Dijkstra over terrain costs; allies can be passed through, foes block.
export function reachableTiles(state, unit) {
  const best = new Map([[key(unit.x, unit.y), 0]]);
  const from = new Map();
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > best.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = terrainAt(state, nx, ny);
      if (t.blocked) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      if (cost < (best.get(key(nx, ny)) ?? Infinity)) {
        best.set(key(nx, ny), cost);
        from.set(key(nx, ny), key(cur.x, cur.y));
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Standing tiles must be empty (or the unit's own start).
  for (const k of [...best.keys()]) {
    const [x, y] = k.split(',').map(Number);
    const occ = unitAt(state, x, y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return { costs: best, from };
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) { const [px, py] = k.split(',').map(Number); path.unshift({ x: px, y: py }); k = reach.from.get(k); }
  return path;
}

// Tiles a unit could strike from a given square, hill extending max range.
export function attackTilesFrom(state, unit, x, y) {
  const [lo, hi0] = unit.range;
  const hi = hi0 + (terrainAt(state, x, y).rangeUp && hi0 > 1 ? 1 : 0);
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

export function targetsFrom(state, unit, x, y, wantAlly = false) {
  const tiles = new Set(attackTilesFrom(state, unit, x, y).map(t => key(t.x, t.y)));
  return state.units.filter(u => u.alive && u.id !== unit.id &&
    (wantAlly ? u.side === unit.side : u.side !== unit.side) && tiles.has(key(u.x, u.y)));
}

function supportBonus(state, unit) {
  let n = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const u = unitAt(state, unit.x + dx, unit.y + dy);
    if (u && u.side === unit.side) n++;
  }
  return Math.min(2, n);
}

// The forecast panel and the AI share this exact maths, so the preview never lies.
export function forecast(state, attacker, defender, opts = {}) {
  const ground = terrainAt(state, defender.x, defender.y);
  let atk = attacker.atk + supportBonus(state, attacker);
  if (attacker.inspired > 0) atk += 2; // rallying to avenge a fallen ally
  if (opts.charge && attacker.movedTiles >= 4) atk += 4;
  if (attacker.braced && defender.cls === 'rider') atk += 3;
  const dmg = Math.max(1, atk - effDef(defender) - ground.def);
  let crit = attacker.crit;
  const aGround = state.map.rows[attacker.y][attacker.x];
  if (attacker.cls === 'stalker' && (aGround === 'f' || aGround === 'r')) crit += 30;
  const hit = Math.max(35, Math.min(100, attacker.hit - ground.avoid +
    (effSpd(attacker) - effSpd(defender)) * 2 + (attacker.inspired > 0 ? 10 : 0)));
  const canCounter = !opts.noCounter && defender.alive &&
    attackTilesFrom(state, defender, defender.x, defender.y)
      .some(t => t.x === attacker.x && t.y === attacker.y);
  let counter = null;
  if (canCounter) {
    const aTerr = terrainAt(state, attacker.x, attacker.y);
    counter = {
      dmg: Math.max(1, defender.atk + supportBonus(state, defender) - effDef(attacker) - aTerr.def),
      hit: Math.max(35, Math.min(100, defender.hit - aTerr.avoid +
        (effSpd(defender) - effSpd(attacker)) * 2)),
      crit: defender.crit,
    };
  }
  return { dmg, hit, crit, counter, lethal: dmg >= defender.hp };
}

function strike(state, attacker, defender, fc, events, label) {
  const roll = state.rng.int(100);
  if (roll >= fc.hit) {
    events.push({ type: 'miss', unit: defender.id, x: defender.x, y: defender.y, label });
    return 0;
  }
  const crit = state.rng.int(100) < fc.crit;
  const dmg = crit ? Math.round(fc.dmg * 1.6) : fc.dmg;
  defender.hp -= dmg;
  events.push({ type: 'hit', unit: defender.id, x: defender.x, y: defender.y, dmg, crit, label });
  if (attacker.side === 'player') state.stats.dealt += dmg; else state.stats.taken += dmg;
  if (defender.hp <= 0) {
    defender.hp = 0; defender.alive = false; attacker.kills++;
    events.push({ type: 'fall', unit: defender.id, x: defender.x, y: defender.y });
    // Rally: nearby allies of the fallen fight harder for a round or two —
    // finishing a unit inside its friends' reach has a price.
    for (const ally of state.units) {
      if (ally.alive && ally.side === defender.side && ally.id !== defender.id &&
          dist(ally, defender) <= 3 && ally.inspired === 0) {
        ally.inspired = 2;
        events.push({ type: 'rally', unit: ally.id, x: ally.x, y: ally.y, label: 'RALLY +2' });
      }
    }
  }
  return dmg;
}

// Resolve one attack (plus counter). Returns animation events for the view.
export function resolveAttack(state, attacker, defender, opts = {}) {
  const events = [];
  const fc = forecast(state, attacker, defender, opts);
  const braceFirst = defender.braced && fc.counter;
  if (braceFirst) {
    strike(state, defender, attacker, fc.counter, events, 'Brace counter');
    if (attacker.alive) strike(state, attacker, defender, fc, events, opts.label);
  } else {
    strike(state, attacker, defender, fc, events, opts.label);
    if (defender.alive && fc.counter && !opts.noCounter) {
      strike(state, defender, attacker, fc.counter, events, 'Counter');
    }
  }
  checkEnd(state);
  return events;
}

export function healUnit(state, healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (healer.side === 'player') state.stats.healed += healed;
  return [{ type: 'heal', unit: target.id, x: target.x, y: target.y, dmg: healed }];
}

// Signature skills. Returns events, or null when the skill needs a target tile
// the caller must supply (nova centre / mend target handled by caller checks).
export function useSkill(state, unit, targetTile = null) {
  const cls = CLASSES[unit.cls];
  if (unit.cd > 0) return null;
  const events = [];
  unit.cd = cls.skill.cd;
  switch (unit.cls) {
    case 'knight': unit.guard = 5; events.push({ type: 'buff', unit: unit.id, x: unit.x, y: unit.y, label: 'Shieldwall' }); break;
    case 'spear': unit.braced = true; events.push({ type: 'buff', unit: unit.id, x: unit.x, y: unit.y, label: 'Braced' }); break;
    case 'rider': case 'stalker': case 'brute': case 'hexer': case 'boss': {
      // Strike-shaped skills are resolved by the caller picking a target;
      // reaching here means "armed" — handled in the controller.
      unit.cd = 0; return 'armed';
    }
    case 'archer': {
      for (const foe of targetsFrom(state, unit, unit.x, unit.y)) {
        const fc = forecast(state, unit, foe, { noCounter: true });
        strike(state, unit, foe, { ...fc, dmg: Math.max(1, Math.round(fc.dmg * 0.6)) }, events, 'Volley');
      }
      break;
    }
    case 'mage': {
      if (!targetTile) { unit.cd = 0; return 'aim'; }
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const foe = unitAt(state, targetTile.x + dx, targetTile.y + dy);
        if (foe && foe.side !== unit.side) {
          strike(state, unit, foe, { dmg: 9, hit: 90, crit: 0 }, events, 'Ember Nova');
        }
      }
      events.push({ type: 'nova', x: targetTile.x, y: targetTile.y });
      break;
    }
    case 'cleric': {
      if (!targetTile) { unit.cd = 0; return 'aim'; }
      const ally = unitAt(state, targetTile.x, targetTile.y);
      if (ally && ally.side === unit.side) events.push(...healUnit(state, unit, ally, 14));
      break;
    }
  }
  checkEnd(state);
  return events;
}

export function checkEnd(state) {
  if (state.winner) return;
  const players = state.units.some(u => u.alive && u.side === 'player');
  const foes = state.units.some(u => u.alive && u.side === 'enemy');
  const bossDown = state.map.id === 'bannerfall' &&
    !state.units.some(u => u.alive && u.cls === 'boss');
  const fortHeld = state.map.id === 'pinewood' && state.units.some(u =>
    u.alive && u.side === 'player' && state.map.rows[u.y][u.x] === 'F' && state.round >= 2);
  if (!players) state.winner = 'enemy';
  else if (!foes || bossDown || fortHeld) state.winner = 'player';
}

// Advance to the next living unit; a fresh round resets guards and cooldowns.
export function endActivation(state) {
  const cur = activeUnit(state);
  if (cur) { cur.acted = true; }
  state.queue = state.queue.filter(id => {
    const u = state.units.find(x => x.id === id);
    return u && u.alive && !u.acted;
  });
  if (!state.queue.length) {
    state.round++;
    for (const u of state.units) {
      u.acted = false; u.guard = 0; u.braced = false; u.movedTiles = 0;
      if (u.cd > 0) u.cd--;
      if (u.slowed > 0) u.slowed--;
      if (u.sundered > 0) u.sundered--;
      if (u.inspired > 0) u.inspired--;
      const t = terrainAt(state, u.x, u.y);
      if (u.alive && t.heal) u.hp = Math.min(u.maxHp, u.hp + t.heal);
    }
    state.queue = buildQueue(state);
    checkEnd(state);
  }
  state.activeId = state.queue[0] ?? null;
  const next = activeUnit(state);
  if (next) next.movedTiles = 0;
  return next;
}

// --- Threat, exposure, objective, grade ------------------------------------
// Every tile a side could strike next activation: each unit's reachable
// stands, unioned with what it can hit from each stand. This is the red
// overlay — move plus range, not just the ring around where foes stand now.
export function threatTilesFor(state, side) {
  const seen = new Map();
  for (const unit of state.units) {
    if (!unit.alive || unit.side !== side) continue;
    const reach = reachableTiles(state, unit);
    for (const k of reach.costs.keys()) {
      const [sx, sy] = k.split(',').map(Number);
      for (const t of attackTilesFrom(state, unit, sx, sy)) seen.set(key(t.x, t.y), t);
    }
  }
  return [...seen.values()];
}

// Tiles a side can strike without moving at all — the strong tier of the
// threat overlay, inside the lighter move-plus-range wash.
export function strikeTilesNow(state, side) {
  const seen = new Map();
  for (const unit of state.units) {
    if (!unit.alive || unit.side !== side) continue;
    for (const t of attackTilesFrom(state, unit, unit.x, unit.y)) seen.set(key(t.x, t.y), t);
  }
  return [...seen.values()];
}

// What standing on (x, y) would cost `unit`: every foe that can reach a
// striking stand against that tile, with the forecast from its best stand.
// The ghost defender sits on the tile so terrain/support maths stay honest.
export function exposureAt(state, unit, x, y) {
  const ghostDef = { ...unit, x, y };
  const foes = [];
  for (const foe of state.units) {
    if (!foe.alive || foe.side === unit.side) continue;
    const reach = reachableTiles(state, foe);
    let best = null;
    for (const k of reach.costs.keys()) {
      const [sx, sy] = k.split(',').map(Number);
      const canHit = attackTilesFrom(state, foe, sx, sy)
        .some(t => t.x === x && t.y === y);
      if (!canHit) continue;
      const ghostAtk = { ...foe, x: sx, y: sy, movedTiles: reach.costs.get(k) };
      const fc = forecast(state, ghostAtk, ghostDef, { charge: foe.cls === 'rider' });
      const expected = fc.dmg * fc.hit / 100;
      if (!best || expected > best.expected) {
        best = { name: foe.name, dmg: fc.dmg, hit: fc.hit, crit: fc.crit, expected };
      }
    }
    if (best) foes.push(best);
  }
  foes.sort((a, b) => b.expected - a.expected);
  return {
    x, y, foes,
    total: Math.round(foes.reduce((s, f) => s + f.expected, 0)),
    worst: foes.length ? Math.max(...foes.map(f => f.dmg)) : 0,
  };
}

// One-line objective progress for the side panel, per chapter win condition.
export function objectiveStatus(state) {
  const foes = state.units.filter(u => u.side === 'enemy');
  const foesLeft = foes.filter(u => u.alive).length;
  const mine = state.units.filter(u => u.side === 'player');
  const mineLeft = mine.filter(u => u.alive).length;
  if (state.winner === 'player') {
    return { label: 'Objective complete', detail: `Done in ${state.round} rounds · ${mineLeft}/${mine.length} standing`, frac: 1 };
  }
  if (state.map.id === 'pinewood') {
    const onFort = mine.some(u => u.alive && state.map.rows[u.y][u.x] === 'F');
    return {
      label: onFort ? 'Fort held — survive to round end' : 'Take the watch fort (♜)',
      detail: `Raiders left ${foesLeft}/${foes.length} · Fordwatch ${mineLeft}/${mine.length}`,
      frac: (foes.length - foesLeft) / foes.length,
    };
  }
  if (state.map.id === 'bannerfall') {
    const boss = foes.find(u => u.cls === 'boss');
    return {
      label: `Cassian ${boss ? boss.hp + '/' + boss.maxHp + ' HP' : 'fallen'}`,
      detail: `Raiders left ${foesLeft}/${foes.length} · Fordwatch ${mineLeft}/${mine.length}`,
      frac: boss ? 1 - boss.hp / boss.maxHp : 1,
    };
  }
  return {
    label: `Raiders left ${foesLeft} of ${foes.length}`,
    detail: `Fordwatch standing ${mineLeft}/${mine.length} · par ${state.map.par} rounds`,
    frac: (foes.length - foesLeft) / foes.length,
  };
}

// Chapter-clear grade: speed against par, weighted with who is still
// standing and how much health the warband kept.
export function chapterGrade(state) {
  const mine = state.units.filter(u => u.side === 'player');
  const standing = mine.filter(u => u.alive).length;
  const hpFrac = mine.reduce((s, u) => s + Math.max(0, u.hp), 0) /
    mine.reduce((s, u) => s + u.maxHp, 0);
  let score = 100;
  score -= Math.max(0, state.round - state.map.par) * 7;
  score -= (mine.length - standing) * 16;
  score -= Math.round((1 - hpFrac) * 25);
  const grade = score >= 88 ? 'S' : score >= 72 ? 'A' : score >= 52 ? 'B' : 'C';
  return { grade, score: Math.max(0, score), standing, total: mine.length, hpFrac };
}

// --- Raider AI -------------------------------------------------------------
// Score every (stand tile, target) pair by expected damage and safety, then
// take the best. Clerics mend the most wounded ally in reach instead.
export function planAiTurn(state, unit) {
  const reach = reachableTiles(state, unit);
  const stands = [...reach.costs.keys()].map(k => {
    const [x, y] = k.split(',').map(Number); return { x, y };
  });
  if (CLASSES[unit.cls].healer) {
    let best = null;
    for (const s of stands) for (const ally of targetsFrom(state, unit, s.x, s.y, true)) {
      const missing = ally.maxHp - ally.hp;
      if (missing > 4 && (!best || missing > best.missing)) best = { stand: s, target: ally, missing, heal: true };
    }
    if (best) return best;
  }
  let best = null;
  const foes = state.units.filter(u => u.alive && u.side !== unit.side);
  for (const s of stands) {
    const ghost = { ...unit, x: s.x, y: s.y, movedTiles: reach.costs.get(key(s.x, s.y)) };
    for (const foe of targetsFrom(state, ghost, s.x, s.y)) {
      const fc = forecast(state, ghost, foe, { charge: unit.cls === 'rider' });
      let score = fc.dmg * fc.hit / 100 + (fc.lethal ? 14 : 0) + (foe.maxHp - foe.hp) * 0.15;
      if (fc.counter) score -= fc.counter.dmg * fc.counter.hit / 160;
      score += terrainAt(state, s.x, s.y).def * 0.8 + terrainAt(state, s.x, s.y).avoid / 40;
      if (!best || score > best.score) best = { stand: s, target: foe, score };
    }
  }
  if (best) return best;
  // No shot: advance toward the nearest foe, preferring cover.
  let advance = null;
  for (const s of stands) {
    const near = Math.min(...foes.map(f => Math.abs(f.x - s.x) + Math.abs(f.y - s.y)));
    const score = -near * 2 + terrainAt(state, s.x, s.y).avoid / 25;
    if (!advance || score > advance.score) advance = { stand: s, target: null, score };
  }
  return advance;
}
