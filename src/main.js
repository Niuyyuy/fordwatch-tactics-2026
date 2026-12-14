// Fordwatch controller: owns the battle state machine — selection, movement,
// forecasts, skills, animation, raider turns and the three-chapter campaign.
import { CLASSES, MAPS } from './data.js';
import {
  activeUnit, attackTilesFrom, checkEnd, endActivation, forecast, healUnit,
  key, newBattle, pathTo, planAiTurn, reachableTiles, resolveAttack,
  targetsFrom, unitAt, useSkill,
} from './rules.js';
import { drawScene, tileAtPixel, tileCenter, STAGE_H, STAGE_W } from './render.js';
import { ensureAudio, isMuted, sfx, startMusic, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const buttons = {
  skill: document.getElementById('btn-skill'),
  wait: document.getElementById('btn-wait'),
  undo: document.getElementById('btn-undo'),
  primary: document.getElementById('btn-primary'),
  mute: document.getElementById('btn-mute'),
};

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7);

const view = {
  state: null, reach: null, threatTiles: null, path: null, hover: null,
  aimTiles: null, selected: null, inspect: null, forecast: null,
  forecastPair: null, log: [], floaters: [], anims: new Map(),
  banner: null, hint: '',
};
let mode = 'title'; // title | intro | move | act | aim | busy | over
let preMove = null;
let armedSkill = false;
let campaignRounds = 0;
let frozenT = null;

const sleep = ms => new Promise(r => setTimeout(r, ms));
const logLine = s => { view.log.push(s); if (view.log.length > 30) view.log.shift(); };

function startChapter(index) {
  view.state = newBattle(index, seed + index * 101);
  view.log = [];
  view.floaters = [];
  campaignRounds = 0;
  mode = 'intro';
  view.banner = { title: view.state.map.title, sub: view.state.map.intro + '  —  click to begin' };
  view.hint = '';
  refreshButtons();
}

function beginBattle() {
  view.banner = null;
  logLine(view.state.map.objective + '.');
  advanceToNext();
}

function clearOverlays() {
  view.reach = null; view.threatTiles = null; view.path = null;
  view.aimTiles = null; view.forecast = null; view.forecastPair = null;
}

// Hand control to whoever is next in the initiative queue.
async function advanceToNext() {
  clearOverlays();
  armedSkill = false;
  preMove = null;
  if (view.state.winner) return finishBattle();
  const unit = activeUnit(view.state);
  if (!unit) return finishBattle();
  view.selected = unit;
  view.inspect = unit;
  if (unit.side === 'enemy') {
    mode = 'busy';
    view.hint = `${unit.name} (${CLASSES[unit.cls].label}) is moving…`;
    refreshButtons();
    await sleep(420);
    await runAiActivation(unit);
    if (!view.state.winner) {
      endActivation(view.state);
      return advanceToNext();
    }
    return finishBattle();
  }
  mode = 'move';
  view.reach = reachableTiles(view.state, unit);
  view.hint = `${unit.name}: click a blue tile to move — red shows enemy reach`;
  view.threatTiles = enemyThreatTiles();
  sfx.turn();
  refreshButtons();
}

function enemyThreatTiles() {
  const seen = new Map();
  for (const foe of view.state.units) {
    if (!foe.alive || foe.side !== 'enemy') continue;
    for (const t of attackTilesFrom(view.state, foe, foe.x, foe.y)) seen.set(key(t.x, t.y), t);
  }
  return [...seen.values()];
}

async function animateMove(unit, path) {
  if (path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const start = performance.now();
    await new Promise(resolve => {
      const step = now => {
        const f = Math.min(1, (now - start) / 130);
        view.anims.set(unit.id, {
          px: from.px + (to.px - from.px) * f,
          py: from.py + (to.py - from.py) * f - Math.sin(f * Math.PI) * 5,
        });
        if (f < 1) requestAnimationFrame(step); else resolve();
      };
      requestAnimationFrame(step);
    });
  }
  view.anims.delete(unit.id);
  unit.x = path[path.length - 1].x;
  unit.y = path[path.length - 1].y;
  unit.movedTiles = path.length - 1;
}

function showEvents(events) {
  for (const e of events) {
    if (e.type === 'hit') {
      view.floaters.push({ x: e.x, y: e.y, text: (e.crit ? 'CRIT ' : '') + '-' + e.dmg,
        color: e.crit ? '#ffd23c' : '#ff7a5c', crit: e.crit, born: performance.now() });
      if (e.crit) sfx.crit(); else sfx.hit();
    } else if (e.type === 'miss') {
      view.floaters.push({ x: e.x, y: e.y, text: 'MISS', color: '#dfe9ee', born: performance.now() });
      sfx.miss();
    } else if (e.type === 'heal') {
      view.floaters.push({ x: e.x, y: e.y, text: '+' + e.dmg, color: '#7fe08f', born: performance.now() });
      sfx.heal();
    } else if (e.type === 'buff') {
      view.floaters.push({ x: e.x, y: e.y, text: e.label, color: '#ffe27a', born: performance.now() });
      sfx.buff();
    } else if (e.type === 'fall') {
      const u = view.state.units.find(v => v.id === e.unit);
      view.floaters.push({ x: e.x, y: e.y, text: 'FALLEN', color: '#ffb3a0', born: performance.now() });
      logLine(`${u.name} has fallen.`);
      sfx.fall();
    } else if (e.type === 'nova') {
      view.floaters.push({ x: e.x, y: e.y, text: '✦ NOVA', color: '#ffb03c', crit: true, born: performance.now() });
      sfx.crit();
    }
  }
}

async function lunge(unit, target) {
  const home = tileCenter(unit.x, unit.y);
  const toward = tileCenter(target.x, target.y);
  const dx = (toward.px - home.px) * 0.28, dy = (toward.py - home.py) * 0.28;
  sfx.swing();
  const start = performance.now();
  await new Promise(resolve => {
    const step = now => {
      const f = Math.min(1, (now - start) / 240);
      const k = Math.sin(f * Math.PI);
      view.anims.set(unit.id, { px: home.px + dx * k, py: home.py + dy * k });
      if (f < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
  view.anims.delete(unit.id);
}

async function strikeAndShow(attacker, defender, opts = {}) {
  await lunge(attacker, defender);
  const events = resolveAttack(view.state, attacker, defender, opts);
  showEvents(events);
  const hit = events.find(e => e.type === 'hit' && e.unit === defender.id);
  logLine(hit
    ? `${attacker.name} hits ${defender.name} for ${hit.dmg}${hit.crit ? ' (crit!)' : ''}.`
    : `${attacker.name} misses ${defender.name}.`);
  await sleep(560);
}

async function runAiActivation(unit) {
  const plan = planAiTurn(view.state, unit);
  if (!plan) return;
  const reach = reachableTiles(view.state, unit);
  const path = pathTo(reach, plan.stand.x, plan.stand.y);
  await animateMove(unit, path);
  view.inspect = unit;
  if (view.state.winner) return;
  if (plan.heal && plan.target?.alive) {
    showEvents(healUnit(view.state, unit, plan.target, 10));
    logLine(`${unit.name} mends ${plan.target.name}.`);
    await sleep(500);
    return;
  }
  const target = plan.target;
  if (target && target.alive) {
    // Signature skills the raiders actually use.
    if (unit.cls === 'boss' && unit.cd === 0) {
      const adjacent = targetsFrom(view.state, unit, unit.x, unit.y)
        .filter(f => Math.abs(f.x - unit.x) + Math.abs(f.y - unit.y) === 1);
      if (adjacent.length >= 2) {
        unit.cd = CLASSES.boss.skill.cd;
        logLine('Cassian unleashes Bannerfall!');
        for (const foe of adjacent) {
          await lunge(unit, foe);
          showEvents(resolveAttack(view.state, unit, foe, { noCounter: true, label: 'Bannerfall' }));
        }
        await sleep(500);
        return;
      }
    }
    await strikeAndShow(unit, target, { charge: unit.cls === 'rider' });
    if (unit.cls === 'brute' && target.alive) target.sundered = 2;
    if (unit.cls === 'hexer' && target.alive) target.slowed = 2;
  } else {
    logLine(`${unit.name} advances.`);
    await sleep(240);
  }
}

function finishBattle() {
  mode = 'over';
  clearOverlays();
  view.hint = '';
  campaignRounds += view.state.round;
  const won = view.state.winner === 'player';
  const last = view.state.mapIndex >= MAPS.length - 1;
  if (won && last) {
    const grade = campaignRounds <= 16 ? 'S — Banner of the Ford' : campaignRounds <= 22 ? 'A' : campaignRounds <= 30 ? 'B' : 'C';
    view.banner = { title: '🏆 The ford is held!', sub: `Campaign won in ${campaignRounds} rounds · Grade ${grade} · Damage dealt ${view.state.stats.dealt}, healed ${view.state.stats.healed}. Click to play again.` };
    sfx.victory();
  } else if (won) {
    view.banner = { title: '⚑ Chapter won!', sub: `${view.state.map.objective} — done in ${view.state.round} rounds. Click for the next chapter.` };
    sfx.victory();
  } else {
    view.banner = { title: 'The banner falls…', sub: 'Your warband is broken. Click to retry the chapter.' };
    sfx.defeat();
  }
  refreshButtons();
}

async function playerMoveTo(tile) {
  const unit = activeUnit(view.state);
  const reach = view.reach;
  if (!reach || !reach.costs.has(key(tile.x, tile.y))) return;
  preMove = { x: unit.x, y: unit.y };
  mode = 'busy';
  clearOverlays();
  const path = pathTo(reach, tile.x, tile.y);
  await animateMove(unit, path);
  checkEnd(view.state);
  if (view.state.winner) return finishBattle();
  mode = 'act';
  view.selected = unit;
  view.inspect = unit;
  const foes = targetsFrom(view.state, unit, unit.x, unit.y);
  view.threatTiles = attackTilesFrom(view.state, unit, unit.x, unit.y);
  const hurtAlly = CLASSES[unit.cls].healer &&
    targetsFrom(view.state, unit, unit.x, unit.y, true).some(a => a.hp < a.maxHp);
  view.hint = foes.length
    ? `${unit.name}: click a foe in range to strike, or Wait`
    : hurtAlly
      ? `${unit.name}: click a wounded ally to mend, or Wait`
      : `${unit.name}: no foe in range — Skill or Wait`;
  refreshButtons();
}

async function playerStrike(foe) {
  const unit = activeUnit(view.state);
  mode = 'busy';
  clearOverlays();
  const opts = { charge: armedSkill && unit.cls === 'rider' };
  if (armedSkill && unit.cls === 'stalker') opts.label = 'Ambush';
  await strikeAndShow(unit, foe, opts);
  if (armedSkill) unit.cd = CLASSES[unit.cls].skill.cd;
  armedSkill = false;
  endActivation(view.state);
  advanceToNext();
}

async function playerHeal(ally) {
  const unit = activeUnit(view.state);
  mode = 'busy';
  clearOverlays();
  showEvents(healUnit(view.state, unit, ally, 10));
  logLine(`${unit.name} mends ${ally.name}.`);
  await sleep(520);
  endActivation(view.state);
  advanceToNext();
}

async function playerSkill() {
  const unit = activeUnit(view.state);
  if (!unit || unit.cd > 0 || mode === 'busy') return;
  ensureAudio();
  if (mode === 'move') {
    // Skills that need no move first: guard/brace/volley can fire from here.
    if (!['knight', 'spear', 'archer'].includes(unit.cls)) {
      view.hint = `${CLASSES[unit.cls].skill.name}: move first, then use it`;
      return;
    }
    preMove = { x: unit.x, y: unit.y };
    mode = 'act';
    clearOverlays();
    view.threatTiles = attackTilesFrom(view.state, unit, unit.x, unit.y);
  }
  const result = useSkill(view.state, unit);
  if (result === 'armed') {
    armedSkill = true;
    view.hint = `${CLASSES[unit.cls].skill.name} armed — click a foe to strike`;
    sfx.buff();
    refreshButtons();
    return;
  }
  if (result === 'aim') {
    mode = 'aim';
    view.aimTiles = attackTilesFrom(view.state, unit, unit.x, unit.y);
    view.hint = unit.cls === 'mage'
      ? 'Ember Nova: click the centre tile of the blast'
      : 'Bright Mend: click an ally in range';
    refreshButtons();
    return;
  }
  if (Array.isArray(result)) {
    mode = 'busy';
    clearOverlays();
    showEvents(result);
    logLine(`${unit.name} uses ${CLASSES[unit.cls].skill.name}.`);
    await sleep(620);
    endActivation(view.state);
    advanceToNext();
  }
}

async function aimAt(tile) {
  const unit = activeUnit(view.state);
  const inAim = view.aimTiles?.some(t => t.x === tile.x && t.y === tile.y);
  if (!inAim) return;
  const result = useSkill(view.state, unit, tile);
  if (!Array.isArray(result)) return;
  mode = 'busy';
  clearOverlays();
  showEvents(result);
  logLine(`${unit.name} uses ${CLASSES[unit.cls].skill.name}.`);
  await sleep(640);
  endActivation(view.state);
  advanceToNext();
}

function refreshButtons() {
  const unit = view.state ? activeUnit(view.state) : null;
  const mine = unit && unit.side === 'player';
  buttons.skill.disabled = !(mine && (mode === 'move' || mode === 'act') && unit.cd === 0);
  buttons.skill.textContent = unit && mine
    ? `✦ ${CLASSES[unit.cls].skill.name}${unit.cd > 0 ? ` (${unit.cd})` : ''}` : '✦ Skill';
  buttons.wait.disabled = !(mine && (mode === 'move' || mode === 'act'));
  buttons.undo.disabled = !(mine && mode === 'act' && preMove);
  buttons.primary.textContent = mode === 'title' ? '▶ Begin the campaign'
    : mode === 'over' ? (view.state.winner === 'player' && view.state.mapIndex < MAPS.length - 1 ? '▶ Next chapter' : '↻ Play again')
    : '⚑ Fordwatch';
  buttons.primary.disabled = !(mode === 'title' || mode === 'over');
}

function onPrimary() {
  ensureAudio(); startMusic();
  if (mode === 'title') startChapter(0);
  else if (mode === 'over') {
    if (view.state.winner === 'player' && view.state.mapIndex < MAPS.length - 1) {
      startChapter(view.state.mapIndex + 1);
    } else startChapter(view.state.winner === 'player' ? 0 : view.state.mapIndex);
  }
}

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    px: (evt.clientX - rect.left) * STAGE_W / rect.width,
    py: (evt.clientY - rect.top) * STAGE_H / rect.height,
  };
}

canvas.addEventListener('pointermove', evt => {
  const { px, py } = canvasPos(evt);
  const tile = tileAtPixel(px, py);
  view.hover = tile;
  view.path = null;
  if (mode === 'move' && tile && view.reach?.costs.has(key(tile.x, tile.y))) {
    view.path = pathTo(view.reach, tile.x, tile.y);
  }
  if (tile) {
    const u = unitAt(view.state, tile.x, tile.y);
    if (u) view.inspect = u;
    const unit = activeUnit(view.state);
    if ((mode === 'act' || mode === 'move') && unit?.side === 'player' && u && u.side === 'enemy' &&
        targetsFrom(view.state, unit, unit.x, unit.y).includes(u)) {
      view.forecast = forecast(view.state, unit, u, { charge: armedSkill && unit.cls === 'rider' });
      view.forecastPair = [unit, u];
    } else if (mode !== 'aim') {
      view.forecast = null; view.forecastPair = null;
    }
  }
});

canvas.addEventListener('pointerdown', async evt => {
  ensureAudio(); startMusic();
  const { px, py } = canvasPos(evt);
  const tile = tileAtPixel(px, py);
  if (mode === 'title') return onPrimary();
  if (mode === 'intro') return beginBattle();
  if (mode === 'over') return onPrimary();
  if (!tile || mode === 'busy') return;
  const unit = activeUnit(view.state);
  if (!unit || unit.side !== 'player') return;
  const clicked = unitAt(view.state, tile.x, tile.y);
  if (mode === 'aim') return aimAt(tile);
  if (mode === 'move') {
    if (clicked && clicked.side === 'enemy' &&
        targetsFrom(view.state, unit, unit.x, unit.y).includes(clicked)) {
      preMove = { x: unit.x, y: unit.y };
      mode = 'act';
      return playerStrike(clicked);
    }
    if (clicked && clicked.side === 'player' && CLASSES[unit.cls].healer && clicked.id !== unit.id &&
        targetsFrom(view.state, unit, unit.x, unit.y, true).includes(clicked)) {
      return playerHeal(clicked);
    }
    return playerMoveTo(tile);
  }
  if (mode === 'act') {
    if (clicked && clicked.side === 'enemy' &&
        targetsFrom(view.state, unit, unit.x, unit.y).includes(clicked)) {
      return playerStrike(clicked);
    }
    if (clicked && clicked.side === 'player' && CLASSES[unit.cls].healer && clicked.id !== unit.id &&
        targetsFrom(view.state, unit, unit.x, unit.y, true).includes(clicked)) {
      return playerHeal(clicked);
    }
  }
});

document.addEventListener('keydown', evt => {
  ensureAudio();
  const k = evt.key.toLowerCase();
  if (k === 'm') { buttons.mute.textContent = toggleMute() ? '🔇' : '🔊'; return; }
  if (mode === 'title' || mode === 'intro' || mode === 'over') {
    if (k === 'enter' || k === ' ') { evt.preventDefault(); mode === 'intro' ? beginBattle() : onPrimary(); }
    return;
  }
  const unit = activeUnit(view.state);
  if (!unit || unit.side !== 'player' || mode === 'busy') return;
  const cursor = view.hover || { x: unit.x, y: unit.y };
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    evt.preventDefault();
    const [dx, dy] = moves[k];
    view.hover = { x: Math.max(0, Math.min(14, cursor.x + dx)), y: Math.max(0, Math.min(10, cursor.y + dy)) };
    canvas.dispatchEvent(new PointerEvent('pointermove', {
      clientX: canvas.getBoundingClientRect().left + (16 + view.hover.x * 56 + 28) * canvas.getBoundingClientRect().width / STAGE_W,
      clientY: canvas.getBoundingClientRect().top + (136 + view.hover.y * 56 + 28) * canvas.getBoundingClientRect().height / STAGE_H,
    }));
  } else if (k === 'enter' && view.hover) {
    const tile = view.hover;
    const clicked = unitAt(view.state, tile.x, tile.y);
    if (mode === 'aim') aimAt(tile);
    else if (mode === 'move') playerMoveTo(tile);
    else if (mode === 'act' && clicked?.side === 'enemy') playerStrike(clicked);
  } else if (k === ' ') {
    evt.preventDefault();
    if (mode === 'move' || mode === 'act') { endActivation(view.state); advanceToNext(); }
  } else if (k === 'q') playerSkill();
  else if (k === 'escape' && mode === 'act' && preMove) undoMove();
});

function undoMove() {
  const unit = activeUnit(view.state);
  unit.x = preMove.x; unit.y = preMove.y; unit.movedTiles = 0;
  armedSkill = false;
  mode = 'move';
  clearOverlays();
  view.reach = reachableTiles(view.state, unit);
  view.threatTiles = enemyThreatTiles();
  view.hint = `${unit.name}: click a blue tile to move`;
  refreshButtons();
}

buttons.skill.addEventListener('click', playerSkill);
buttons.wait.addEventListener('click', () => {
  if (mode === 'move' || mode === 'act') { sfx.select(); endActivation(view.state); advanceToNext(); }
});
buttons.undo.addEventListener('click', undoMove);
buttons.primary.addEventListener('click', onPrimary);
buttons.mute.addEventListener('click', () => {
  ensureAudio();
  buttons.mute.textContent = toggleMute() ? '🔇' : '🔊';
});

function fitStage() {
  const scale = Math.min(innerWidth / STAGE_W, innerHeight / STAGE_H);
  canvas.style.width = STAGE_W * scale + 'px';
  canvas.style.height = STAGE_H * scale + 'px';
}
addEventListener('resize', fitStage);
fitStage();

if (shotName) {
  frozenT = 100000;
  const staged = stageShot(shotName, seed, frozenT);
  Object.assign(view, staged.view);
  mode = staged.mode;
  refreshButtons();
} else {
  view.state = newBattle(0, seed);
  mode = 'title';
  view.banner = {
    title: '⚑ FORDWATCH',
    sub: 'A turn-based tactics campaign in three chapters. Every unit acts in initiative order — out-position the raiders, use the ground, and hold the ford. Click to begin.',
  };
  view.log = ['Grid · initiative order · forecasts · terrain.'];
  refreshButtons();
}

function frame(t) {
  drawScene(ctx, view, frozenT ?? t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
