// Fordwatch renderer: the whole 1280x720 stage on one canvas — header,
// initiative strip, the grid with its overlays, unit tokens, the side panel
// (objective, unit card, forecast/danger, roster, log) and a hint/legend bar
// under the board. DOM only carries buttons.
import { CLASSES, COLS, ROWS, SIDE_STYLE, TERRAIN, TILE } from './data.js';
import { activeUnit, chapterGrade, effDef, effSpd, key, objectiveStatus, terrainAt } from './rules.js';

export const STAGE_W = 1280;
export const STAGE_H = 720;
export const BOARD_X = 16;
export const BOARD_Y = 116;
export const PANEL_X = 812;

const INK = '#22303a';
const PAPER = '#f3ead8';

const TERRAIN_FILL = {
  '.': ['#a8c686', '#9dbd7c'], '=': ['#d9c08a', '#cdb279'], 'f': ['#5d8a5a', '#548254'],
  'h': ['#c2b280', '#b5a26e'], '~': ['#5b93b8', '#5288ad'], 'F': ['#b8a88e', '#ab9a7d'],
  'v': ['#cbb083', '#c0a274'], 'r': ['#8fb573', '#84a968'],
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}
export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function drawTerrain(ctx, state, t) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const glyph = state.map.rows[y][x];
    const [a, b] = TERRAIN_FILL[glyph];
    const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
    ctx.fillStyle = (x + y) % 2 ? a : b;
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(34,48,58,0.16)';
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    drawTerrainDetail(ctx, glyph, px, py, x, y, t);
  }
}

function drawTerrainDetail(ctx, glyph, px, py, x, y, t) {
  const cx = px + TILE / 2, cy = py + TILE / 2;
  const seed = (x * 31 + y * 17) % 5;
  if (glyph === 'f') {
    ctx.fillStyle = '#2f5d3a';
    for (const [ox, oy, s] of [[-12, 6, 15], [10, 2, 18], [0, -12, 13]]) {
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - s);
      ctx.lineTo(cx + ox - s * 0.62, cy + oy + s * 0.7);
      ctx.lineTo(cx + ox + s * 0.62, cy + oy + s * 0.7);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(cx - 2, cy + 12, 4, 7);
  } else if (glyph === '~') {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 2; i++) {
      const wy = py + 16 + i * 22 + Math.sin(t / 700 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 5, px + 32, wy);
      ctx.quadraticCurveTo(px + 42, wy + 5, px + 50, wy);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (glyph === 'h') {
    ctx.fillStyle = 'rgba(120,96,52,0.85)';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 42); ctx.lineTo(cx, py + 12); ctx.lineTo(px + 48, py + 42);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#efe3c2';
    ctx.beginPath();
    ctx.moveTo(cx - 7, py + 22); ctx.lineTo(cx, py + 12); ctx.lineTo(cx + 7, py + 22);
    ctx.lineTo(cx + 3, py + 26); ctx.lineTo(cx - 3, py + 26);
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'F') {
    ctx.fillStyle = '#8d7c62';
    ctx.fillRect(px + 10, py + 14, 36, 32);
    ctx.fillStyle = '#77664e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 10, py + 8, 6, 8);
    ctx.fillStyle = '#4c3d2a';
    ctx.fillRect(cx - 5, py + 30, 10, 16);
    ctx.fillStyle = '#b5502e';
    ctx.beginPath();
    ctx.moveTo(cx, py + 2); ctx.lineTo(cx + 13, py + 6); ctx.lineTo(cx, py + 11);
    ctx.closePath(); ctx.fill();
  } else if (glyph === 'v') {
    ctx.fillStyle = '#e6d3a8';
    ctx.fillRect(px + 14, py + 26, 28, 20);
    ctx.fillStyle = '#a15c3b';
    ctx.beginPath();
    ctx.moveTo(px + 10, py + 27); ctx.lineTo(cx, py + 12); ctx.lineTo(px + 46, py + 27);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(cx - 4, py + 34, 8, 12);
  } else if (glyph === 'r') {
    ctx.strokeStyle = '#4e7a3d';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const rx = px + 10 + i * 9 + (seed % 3);
      ctx.beginPath();
      ctx.moveTo(rx, py + 46);
      ctx.quadraticCurveTo(rx + 3, py + 30, rx + (i % 2 ? 6 : -4), py + 16);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  } else if (glyph === '=') {
    ctx.fillStyle = 'rgba(146,116,66,0.5)';
    ctx.fillRect(px + 6, py + 24, 10, 4);
    ctx.fillRect(px + 30, py + 34, 12, 4);
    ctx.fillRect(px + 18, py + 12, 8, 4);
  } else {
    ctx.fillStyle = 'rgba(90,130,70,0.5)';
    ctx.fillRect(px + 10 + seed * 7, py + 40, 3, 7);
    ctx.fillRect(px + 16 + seed * 7, py + 43, 3, 5);
  }
}

// Overlay language, kept consistent everywhere (see legend bar):
//   blue fill + border + centre dot  = tiles the active unit can move to
//   pale red wash                    = enemy threat (move + range)
//   red hatch                        = enemy can strike there without moving
//   amber diamond ring               = active unit's strike range
// A blue tile with a red corner triangle is reachable but exposed.
function drawOverlays(ctx, view, t) {
  const { reach, threatTiles, threatNow, path, hover, aimTiles, selected, rangeTiles } = view;
  const threatSet = new Set();
  if (threatTiles && view.showThreat !== false) {
    for (const tile of threatTiles) {
      threatSet.add(key(tile.x, tile.y));
      const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
      ctx.fillStyle = 'rgba(214,69,48,0.15)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
    }
    if (threatNow) {
      ctx.strokeStyle = 'rgba(190,40,25,0.65)';
      ctx.lineWidth = 2;
      for (const tile of threatNow) {
        const px = BOARD_X + tile.x * TILE, py = BOARD_Y + tile.y * TILE;
        ctx.fillStyle = 'rgba(214,69,48,0.18)';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.beginPath();
        ctx.moveTo(px + 5, py + TILE - 5); ctx.lineTo(px + TILE - 5, py + 5);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
    }
  }
  if (reach) {
    for (const k of reach.costs.keys()) {
      const [x, y] = k.split(',').map(Number);
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      ctx.fillStyle = 'rgba(38,110,230,0.52)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#bfe0ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      ctx.lineWidth = 1;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.2, 0, Math.PI * 2); ctx.fill();
      if (threatSet.has(k)) {
        ctx.fillStyle = '#d64530';
        ctx.beginPath();
        ctx.moveTo(px + TILE - 3, py + 3); ctx.lineTo(px + TILE - 15, py + 3);
        ctx.lineTo(px + TILE - 3, py + 15); ctx.closePath(); ctx.fill();
      }
    }
  }
  if (rangeTiles) {
    for (const tile of rangeTiles) {
      const c = tileCenter(tile.x, tile.y);
      ctx.strokeStyle = 'rgba(255,176,32,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(c.px, c.py - 15); ctx.lineTo(c.px + 15, c.py);
      ctx.lineTo(c.px, c.py + 15); ctx.lineTo(c.px - 15, c.py);
      ctx.closePath(); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.fillStyle = 'rgba(255,176,32,0.9)';
      ctx.beginPath(); ctx.arc(c.px, c.py, 2.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (aimTiles) {
    ctx.fillStyle = 'rgba(255,170,40,0.45)';
    for (const tile of aimTiles) {
      ctx.fillRect(BOARD_X + tile.x * TILE + 3, BOARD_Y + tile.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (path && path.length > 1) {
    ctx.strokeStyle = '#fff6d8';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    path.forEach((p, i) => {
      const c = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
  }
  if (selected) {
    const c = tileCenter(selected.x, selected.y);
    const pulse = 3 + Math.sin(t / 220) * 2;
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 3;
    ctx.strokeRect(c.px - TILE / 2 + pulse, c.py - TILE / 2 + pulse, TILE - pulse * 2, TILE - pulse * 2);
    ctx.lineWidth = 1;
  }
  if (hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X + hover.x * TILE + 1, BOARD_Y + hover.y * TILE + 1, TILE - 2, TILE - 2);
    ctx.lineWidth = 1;
  }
}

const CREST_GLYPH = {
  shield: '⛨', lance: '♞', bow: '➶', orb: '✦', sun: '☀',
  spear: '♟', axe: '⚒', dagger: '†', moon: '☾', crown: '♛',
};

function drawUnit(ctx, unit, view, t) {
  const c = tileCenter(unit.x, unit.y);
  const anim = view.anims?.get(unit.id);
  let px = c.px, py = c.py;
  if (anim) { px = anim.px; py = anim.py; }
  const side = SIDE_STYLE[unit.side];
  const cls = CLASSES[unit.cls];
  const isActive = view.state.activeId === unit.id;
  const bob = isActive && !anim ? Math.sin(t / 300) * 2 : 0;
  py += bob;
  // shadow + token
  ctx.fillStyle = 'rgba(20,30,20,0.35)';
  ctx.beginPath(); ctx.ellipse(px, py + 20, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createRadialGradient(px - 6, py - 8, 4, px, py, 24);
  grad.addColorStop(0, cls.hue);
  grad.addColorStop(1, side.dark);
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px, py, 21, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = isActive ? 3.5 : 2;
  ctx.strokeStyle = isActive ? '#ffe27a' : side.soft;
  ctx.stroke();
  ctx.lineWidth = 1;
  // crest glyph
  ctx.fillStyle = '#fff8e8';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(CREST_GLYPH[cls.crest] || '●', px, py - 3);
  // side banner notch
  ctx.fillStyle = side.main;
  ctx.beginPath();
  ctx.moveTo(px - 21, py + 8); ctx.lineTo(px + 21, py + 8); ctx.lineTo(px + 14, py + 19); ctx.lineTo(px - 14, py + 19);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  // Name plate: abbreviate two-word names, then shrink to fit the banner.
  let plate = unit.name.toUpperCase();
  if (plate.length > 9) {
    const words = plate.split(' ');
    plate = words[0] + ' ' + words[1][0] + '.';
  }
  let plateSize = 9;
  ctx.font = `bold ${plateSize}px Verdana, sans-serif`;
  while (ctx.measureText(plate).width > 36 && plateSize > 6.5) {
    plateSize -= 0.5;
    ctx.font = `bold ${plateSize}px Verdana, sans-serif`;
  }
  ctx.fillText(plate, px, py + 13.5);
  // hp bar
  const w = 40, frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(20,26,30,0.75)';
  ctx.fillRect(px - w / 2, py - 30, w, 6);
  ctx.fillStyle = frac > 0.5 ? '#58c472' : frac > 0.25 ? '#e8b13c' : '#d64530';
  ctx.fillRect(px - w / 2 + 1, py - 29, (w - 2) * frac, 4);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.fillText(String(unit.hp), px + w / 2 + 8, py - 26);
  if (unit.acted && unit.side === 'player') {
    ctx.fillStyle = 'rgba(30,40,48,0.45)';
    ctx.beginPath(); ctx.arc(px, py, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfe3ea';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('✓', px + 15, py + 16);
  }
  if (unit.cd === 0 && unit.alive) {
    ctx.fillStyle = '#ffe27a';
    ctx.beginPath(); ctx.arc(px + 17, py - 17, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6d1f'; ctx.stroke();
  }
}

function drawHeader(ctx, view) {
  const { state } = view;
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, STAGE_W, 54);
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 25px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('⚑ FORDWATCH', 18, 28);
  ctx.fillStyle = PAPER;
  ctx.font = '16px Georgia, serif';
  ctx.fillText(state.map.title, 242, 19);
  ctx.font = '12.5px Verdana, sans-serif';
  ctx.fillStyle = '#c9d6dd';
  ctx.fillText('Objective: ' + state.map.objective, 242, 39);
  ctx.textAlign = 'right';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('Round ' + state.round, STAGE_W - 18, 19);
  const foes = state.units.filter(u => u.alive && u.side === 'enemy').length;
  const mine = state.units.filter(u => u.alive && u.side === 'player').length;
  ctx.font = '12.5px Verdana, sans-serif';
  ctx.fillStyle = '#c9d6dd';
  ctx.fillText(`Fordwatch ${mine}  ·  Raiders ${foes}`, STAGE_W - 18, 39);
  ctx.textAlign = 'left';
}

// Fit a name into `maxW`: shrink the font first, then abbreviate a
// two-word name to "Mother S." rather than slicing mid-word.
function fitName(ctx, name, maxW, baseSize = 11) {
  let size = baseSize;
  ctx.font = `bold ${size}px Verdana, sans-serif`;
  while (ctx.measureText(name).width > maxW && size > 8) {
    size -= 0.5;
    ctx.font = `bold ${size}px Verdana, sans-serif`;
  }
  if (ctx.measureText(name).width <= maxW) return name;
  const words = name.split(' ');
  if (words.length > 1) {
    const short = words[0] + ' ' + words[1][0] + '.';
    size = baseSize;
    ctx.font = `bold ${size}px Verdana, sans-serif`;
    while (ctx.measureText(short).width > maxW && size > 8) {
      size -= 0.5;
      ctx.font = `bold ${size}px Verdana, sans-serif`;
    }
    return short;
  }
  return name;
}

// The initiative strip: who acts next, in order, active unit lit. Chip
// widths are computed from the roster size so even a 13-unit chapter fits
// the full strip with every name legible.
function drawTurnStrip(ctx, view, t) {
  const { state } = view;
  ctx.fillStyle = '#2c3e4a';
  ctx.fillRect(0, 54, STAGE_W, 56);
  ctx.fillStyle = '#9fb6c2';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURN', 18, 74);
  ctx.fillText('ORDER', 18, 90);
  const order = [];
  const seen = new Set();
  for (const id of state.queue) if (!seen.has(id)) { seen.add(id); order.push(id); }
  for (const u of state.units) if (u.alive && !seen.has(u.id)) { seen.add(u.id); order.push(u.id); }
  const gap = 8;
  const activeW = 126;
  const avail = STAGE_W - 78 - 12;
  const otherW = order.length > 1
    ? Math.max(62, Math.min(96, (avail - activeW - gap * (order.length - 1)) / (order.length - 1)))
    : activeW;
  let x = 78;
  order.forEach((id, i) => {
    const u = state.units.find(v => v.id === id);
    if (!u) return;
    const active = id === state.activeId;
    const w = active ? activeW : otherW;
    if (x + w > STAGE_W - 8) return;
    const side = SIDE_STYLE[u.side];
    ctx.fillStyle = active ? '#ffe9a8' : u.acted ? '#3a4c59' : '#46586a';
    rr(ctx, x, 61, w, 42, 8); ctx.fill();
    ctx.strokeStyle = side.main; ctx.lineWidth = active ? 3 : 2;
    rr(ctx, x, 61, w, 42, 8); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = CLASSES[u.cls].hue;
    ctx.beginPath(); ctx.arc(x + 17, 82, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CREST_GLYPH[CLASSES[u.cls].crest], x + 17, 83);
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? INK : '#e8f0f4';
    const shown = fitName(ctx, u.name, w - 36);
    ctx.fillText(shown, x + 33, 75);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = active ? '#5a4a1f' : '#b9cbd6';
    ctx.fillText(active ? '▶ acting · Spd ' + effSpd(u) : 'Spd ' + effSpd(u), x + 33, 91);
    if (i < order.length - 1) {
      ctx.fillStyle = '#7d97a8';
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.fillText('›', x + w + 1, 82);
    }
    x += w + gap;
  });
}

function statLine(ctx, x, y, label, value) {
  ctx.fillStyle = '#7a6a4a';
  ctx.font = '11px Verdana, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = INK;
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(String(value), x + 62, y);
}

// Objective tracker pinned to the top of the panel in every state, so the
// win condition and how close it is are never off-screen.
function drawObjective(ctx, view, x, y, w) {
  const obj = objectiveStatus(view.state);
  ctx.fillStyle = '#31424e';
  rr(ctx, x + 12, y, w - 24, 54, 10); ctx.fill();
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('⚑ OBJECTIVE', x + 24, y + 16);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13.5px Verdana, sans-serif';
  ctx.fillText(obj.label, x + 128, y + 16);
  ctx.fillStyle = '#c9d6dd';
  ctx.font = '11.5px Verdana, sans-serif';
  ctx.fillText(obj.detail, x + 24, y + 34);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, x + 24, y + 42, w - 48, 6, 3); ctx.fill();
  if (obj.frac > 0) {
    ctx.fillStyle = '#58c472';
    rr(ctx, x + 24, y + 42, Math.max(8, (w - 48) * Math.min(1, obj.frac)), 6, 3); ctx.fill();
  }
  return y + 60;
}

// Both rosters as mini HP lists — who is standing, who is hurt, at a glance.
function drawRoster(ctx, view, x, y, w) {
  const colW = (w - 36) / 2;
  for (const [i, side] of ['player', 'enemy'].entries()) {
    const cx = x + 18 + i * (colW + 18);
    const style = SIDE_STYLE[side];
    ctx.fillStyle = style.dark;
    ctx.font = 'bold 11px Verdana, sans-serif';
    const roster = view.state.units.filter(u => u.side === side);
    ctx.fillText(`${style.name.toUpperCase()} ${roster.filter(u => u.alive).length}/${roster.length}`, cx, y);
    roster.forEach((u, j) => {
      const ry = y + 15 + j * 14;
      ctx.fillStyle = u.alive ? INK : '#b0a284';
      ctx.font = '11px Verdana, sans-serif';
      const shown = fitName(ctx, u.name, 92, 11);
      ctx.fillText(u.alive ? shown : shown + ' ✝', cx, ry);
      const bw = colW - 104;
      ctx.fillStyle = '#ddd0ae';
      rr(ctx, cx + 98, ry - 4, bw, 7, 3); ctx.fill();
      if (u.alive && u.hp > 0) {
        const frac = u.hp / u.maxHp;
        ctx.fillStyle = frac > 0.5 ? '#58c472' : frac > 0.25 ? '#e8b13c' : '#d64530';
        rr(ctx, cx + 98, ry - 4, Math.max(6, bw * frac), 7, 3); ctx.fill();
      }
    });
  }
  const rows = Math.max(
    view.state.units.filter(u => u.side === 'player').length,
    view.state.units.filter(u => u.side === 'enemy').length);
  return y + 15 + rows * 14 + 2;
}

function drawPanel(ctx, view) {
  const { state, inspect, forecast: fc, forecastPair, log } = view;
  const x = PANEL_X, w = STAGE_W - PANEL_X - 16;
  const panelBottom = BOARD_Y + ROWS * TILE;
  ctx.fillStyle = PAPER;
  rr(ctx, x, BOARD_Y, w, ROWS * TILE, 12); ctx.fill();
  ctx.strokeStyle = '#c9b98f'; ctx.stroke();
  let y = drawObjective(ctx, view, x, BOARD_Y + 10, w) + 6;
  const unit = inspect || activeUnit(state);
  if (unit) {
    const cls = CLASSES[unit.cls];
    const side = SIDE_STYLE[unit.side];
    ctx.fillStyle = cls.hue;
    ctx.beginPath(); ctx.arc(x + 32, y + 19, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = side.main; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CREST_GLYPH[cls.crest], x + 32, y + 21);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(unit.name, x + 62, y + 12);
    ctx.font = '12.5px Verdana, sans-serif';
    ctx.fillStyle = side.dark;
    ctx.fillText(`${cls.label} · ${side.name}` +
      (state.activeId === unit.id ? ' · acting now' : ''), x + 62, y + 31);
    // hp bar
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = '#ddd0ae'; rr(ctx, x + 18, y + 46, w - 36, 13, 6); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#58c472' : frac > 0.25 ? '#e8b13c' : '#d64530';
    if (frac > 0) { rr(ctx, x + 18, y + 46, Math.max(13, (w - 36) * frac), 13, 6); ctx.fill(); }
    ctx.fillStyle = INK;
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, x + w / 2, y + 53);
    ctx.textAlign = 'left';
    y += 74;
    const terr = terrainAt(state, unit.x, unit.y);
    statLine(ctx, x + 18, y, 'ATK', unit.atk + (unit.inspired > 0 ? '+2' : ''));
    statLine(ctx, x + 162, y, 'DEF', effDef(unit));
    statLine(ctx, x + 306, y, 'SPD', effSpd(unit)); y += 22;
    statLine(ctx, x + 18, y, 'MOVE', unit.move);
    statLine(ctx, x + 162, y, 'RANGE', unit.range[0] === unit.range[1] ? unit.range[0] : unit.range.join('–'));
    statLine(ctx, x + 306, y, 'CRIT', unit.crit + '%'); y += 24;
    ctx.fillStyle = '#5d4f33';
    ctx.font = '12px Verdana, sans-serif';
    ctx.fillText(`Ground: ${terr.name}` +
      (terr.def ? `  (+${terr.def} Def` : '') + (terr.avoid ? `${terr.def ? ', ' : '  (+'}${terr.avoid} avoid` : '') +
      (terr.def || terr.avoid ? ')' : '') + (terr.heal ? `  · heals ${terr.heal}/round` : ''), x + 18, y);
    y += 22;
    ctx.fillStyle = unit.cd === 0 ? '#8a6d1f' : '#9a8a68';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText(`✦ ${cls.skill.name}` + (unit.cd > 0 ? `  (ready in ${unit.cd})` : '  — ready'), x + 18, y);
    ctx.fillStyle = '#5d4f33';
    ctx.font = '11.5px Verdana, sans-serif';
    wrapText(ctx, cls.skill.blurb, x + 18, y + 16, w - 36, 14);
    y += 34;
    // Status chips: rally, guard, brace and the raiders' debuffs.
    const chips = [];
    if (unit.inspired > 0) chips.push(['⚑ Rallied +2 Atk', '#8a6d1f']);
    if (unit.guard > 0) chips.push([`⛨ Guard +${unit.guard} Def`, '#2e7f86']);
    if (unit.braced) chips.push(['♟ Braced', '#4a7fb5']);
    if (unit.slowed > 0) chips.push(['☾ Slowed −2 Spd', '#6e3b5e']);
    if (unit.sundered > 0) chips.push(['⚒ Sundered −3 Def', '#b5502e']);
    if (unit.acted) chips.push(['✓ Acted', '#7a6a4a']);
    let chipX = x + 18;
    ctx.font = 'bold 10.5px Verdana, sans-serif';
    for (const [label, color] of chips) {
      const cw = ctx.measureText(label).width + 16;
      if (chipX + cw > x + w - 12) break;
      ctx.fillStyle = color;
      rr(ctx, chipX, y, cw, 18, 9); ctx.fill();
      ctx.fillStyle = '#fff8e8';
      ctx.fillText(label, chipX + 8, y + 10);
      chipX += cw + 6;
    }
    y += chips.length ? 26 : 8;
  }
  // Middle box, always occupied: attack forecast when aiming, otherwise the
  // danger forecast for the hovered tile, or the chapter grade at the end.
  const boxH = fc && view.danger ? 102 : 84;
  if (fc && forecastPair) {
    const [a, d] = forecastPair;
    ctx.fillStyle = '#efe2c4';
    rr(ctx, x + 12, y, w - 24, boxH, 10); ctx.fill();
    ctx.strokeStyle = '#c9a84c'; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`⚔ ${a.name} → ${d.name}`, x + 24, y + 18);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillText(`Damage ${fc.dmg}   Hit ${fc.hit}%   Crit ${fc.crit}%`, x + 24, y + 39);
    if (fc.lethal) {
      ctx.fillStyle = '#b5502e';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText('☠ Lethal blow — but the fallen rally their friends', x + 24, y + 59);
    } else if (fc.counter) {
      ctx.fillStyle = '#7c3319';
      ctx.fillText(`Counter ${fc.counter.dmg} dmg · ${fc.counter.hit}% hit`, x + 24, y + 59);
    } else {
      ctx.fillStyle = '#4e7a3d';
      ctx.fillText('No counterattack', x + 24, y + 59);
    }
    if (view.danger) {
      const dg = view.danger;
      ctx.fillStyle = dg.foes.length ? '#b5502e' : '#4e7a3d';
      ctx.font = 'bold 12px Verdana, sans-serif';
      ctx.fillText(dg.foes.length
        ? `⚠ Exposed to ${dg.foes.length} foe${dg.foes.length > 1 ? 's' : ''} — ≈${dg.total} dmg if all focus this tile`
        : '✓ That stand is safe from every raider', x + 24, y + 76);
      previewBar(ctx, x + 24, y + 86, w - 48, d, fc.dmg);
    } else {
      previewBar(ctx, x + 24, y + 70, w - 48, d, fc.dmg);
    }
    y += boxH + 8;
  } else if (state.winner) {
    const g = chapterGrade(state);
    ctx.fillStyle = '#31424e';
    rr(ctx, x + 12, y, w - 24, boxH, 10); ctx.fill();
    ctx.fillStyle = '#ffe27a';
    ctx.font = 'bold 30px Georgia, serif';
    ctx.fillText(state.winner === 'player' ? `Grade ${g.grade}` : 'Defeat', x + 24, y + 34);
    ctx.fillStyle = '#e8f0f4';
    ctx.font = '12.5px Verdana, sans-serif';
    ctx.fillText(`${state.round} rounds (par ${state.map.par}) · ${g.standing}/${g.total} standing · ` +
      `${Math.round(g.hpFrac * 100)}% health kept`, x + 24, y + 58);
    ctx.fillText(`Damage dealt ${state.stats.dealt} · taken ${state.stats.taken} · healed ${state.stats.healed}`,
      x + 24, y + 70);
    y += boxH + 8;
  } else if (view.danger) {
    const dg = view.danger;
    ctx.fillStyle = dg.foes.length ? '#f6e3d8' : '#e4eed8';
    rr(ctx, x + 12, y, w - 24, boxH, 10); ctx.fill();
    ctx.strokeStyle = dg.foes.length ? '#c97a5c' : '#8aa86a'; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 13.5px Georgia, serif';
    ctx.fillText(dg.foes.length
      ? `⚠ Danger on that tile — exposed to ${dg.foes.length} foe${dg.foes.length > 1 ? 's' : ''}`
      : '✓ That tile is safe — no foe can reach it', x + 24, y + 19);
    ctx.font = '12.5px Verdana, sans-serif';
    if (dg.foes.length) {
      ctx.fillStyle = '#7c3319';
      ctx.fillText(`≈${dg.total} damage if they all focus here (worst hit ${dg.worst})`, x + 24, y + 40);
      ctx.fillStyle = '#5d4f33';
      ctx.fillText(dg.foes.slice(0, 3)
        .map(f => `${f.name} ${f.dmg} @ ${f.hit}%`).join('  ·  '), x + 24, y + 59);
      ctx.fillText('Pale red = move + range · hatch = strike now. T toggles.', x + 24, y + 74);
    } else {
      ctx.fillStyle = '#4e7a3d';
      ctx.fillText('Outside every raider\'s move + range.', x + 24, y + 40);
      ctx.fillStyle = '#5d4f33';
      ctx.fillText('Blue = your move · amber ring = your strike range.', x + 24, y + 59);
      ctx.fillText('Hover any blue tile to price its danger.', x + 24, y + 74);
    }
    y += boxH + 8;
  } else {
    // Terrain legend fills the box before a move is being priced.
    ctx.fillStyle = '#efe2c4';
    rr(ctx, x + 12, y, w - 24, boxH, 10); ctx.fill();
    ctx.strokeStyle = '#c9b98f'; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 13.5px Georgia, serif';
    ctx.fillText('Ground to fight over', x + 24, y + 19);
    ctx.font = '12px Verdana, sans-serif';
    ctx.fillStyle = '#5d4f33';
    const legend = [
      '♣ Pinewood / ≋ reeds: +avoid, slow to cross',
      '▲ High bank: +1 bow range, +1 Def',
      '♜ Fort / ⌂ village: cover and healing',
      '≈ River blocks · blue move · red threat (T)',
    ];
    legend.forEach((line, i) => ctx.fillText(line, x + 24, y + 37 + i * 13));
    y += boxH + 8;
  }
  y = drawRoster(ctx, view, x, y + 4, w);
  // Log fills whatever remains; line count adapts so it never overflows.
  ctx.fillStyle = '#7a6a4a';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('BATTLE LOG', x + 18, y + 8);
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = '#4a3f2a';
  const maxLines = Math.max(1, Math.floor((panelBottom - 10 - (y + 24)) / 16));
  log.slice(-maxLines).forEach((line, i) =>
    ctx.fillText(line.slice(0, 54), x + 18, y + 26 + i * 16));
}

function previewBar(ctx, x, y, w, unit, dmg) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  const after = Math.max(0, (unit.hp - dmg) / unit.maxHp);
  ctx.fillStyle = '#ddd0ae'; rr(ctx, x, y, w, 10, 5); ctx.fill();
  ctx.fillStyle = '#d64530';
  if (frac > 0) { rr(ctx, x, y, Math.max(10, w * frac), 10, 5); ctx.fill(); }
  ctx.fillStyle = '#58c472';
  if (after > 0) { rr(ctx, x, y, Math.max(10, w * after), 10, 5); ctx.fill(); }
}

export function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line, x, yy); line = ''; yy += lineH;
    }
    line += word + ' ';
  }
  if (line) ctx.fillText(line.trim(), x, yy);
  return yy;
}

function drawFloaters(ctx, view, t) {
  for (const f of view.floaters) {
    const age = (t - f.born) / 1100;
    if (age > 1) continue;
    const c = tileCenter(f.x, f.y);
    ctx.globalAlpha = 1 - age * age;
    ctx.font = `bold ${f.crit ? 26 : 20}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(20,26,30,0.8)';
    ctx.lineWidth = 3;
    const yy = c.py - 34 - age * 34;
    ctx.strokeText(f.text, c.px, yy);
    ctx.fillText(f.text, c.px, yy);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = 'left';
}

// Chapter banner as a ribbon across the board's middle rows — the ground
// between the two warbands at deployment, so it announces the chapter
// without hiding any unit in either force.
function drawBanner(ctx, view) {
  if (!view.banner) return;
  const { title, sub } = view.banner;
  const w = 660;
  const x = BOARD_X + (COLS * TILE - w) / 2;
  const lines = sub ? balancedLines(ctx, sub, w - 56) : [];
  const h = lines.length > 1 ? 92 : 76;
  const y = BOARD_Y + 6 * TILE + TILE / 2 - h / 2;
  ctx.fillStyle = 'rgba(24,36,44,0.88)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 14); ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 29px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, x + w / 2, y + 30);
  ctx.fillStyle = '#e8f0f4';
  ctx.font = '13.5px Verdana, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 55 + i * 18));
  ctx.textAlign = 'left';
}

// Split text into at most two lines of near-equal width, so a banner never
// ends on a single orphaned word. Explicit \n in the text wins.
function balancedLines(ctx, text, maxW) {
  ctx.font = '13.5px Verdana, sans-serif';
  if (text.includes('\n')) return text.split('\n').slice(0, 2);
  if (ctx.measureText(text).width <= maxW) return [text];
  const words = text.split(' ');
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const wa = ctx.measureText(a).width, wb = ctx.measureText(b).width;
    if (wa > maxW || wb > maxW) continue;
    const score = Math.abs(wa - wb);
    if (!best || score < best.score) best = { score, lines: [a, b] };
  }
  return best ? best.lines : [text];
}

export function drawScene(ctx, view, t) {
  ctx.fillStyle = '#1d2b33';
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  drawHeader(ctx, view);
  drawTurnStrip(ctx, view, t);
  // board frame
  ctx.fillStyle = '#31424e';
  rr(ctx, BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12, 10); ctx.fill();
  drawTerrain(ctx, view.state, t);
  drawOverlays(ctx, view, t);
  const units = view.state.units.filter(u => u.alive)
    .sort((a, b) => a.y - b.y);
  for (const u of units) drawUnit(ctx, u, view, t);
  drawFloaters(ctx, view, t);
  drawPanel(ctx, view);
  drawBanner(ctx, view);
  drawBottomBar(ctx, view);
}

// Hint on the left, overlay legend on the right — in the strip under the
// board, so it never covers a unit on the bottom row.
function drawBottomBar(ctx, view) {
  const y = BOARD_Y + ROWS * TILE + 6; // 694, stage is 720 tall
  const hint = view.hint || 'Q skill · Space wait · Esc undo · T threat · M sound';
  ctx.font = '13px Verdana, sans-serif';
  const tw = Math.min(ctx.measureText(hint).width + 28, 700);
  ctx.fillStyle = 'rgba(24,36,44,0.92)';
  rr(ctx, BOARD_X, y, tw, 22, 8); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.textBaseline = 'middle';
  ctx.fillText(hint, BOARD_X + 14, y + 12);
  // Legend chips, right-aligned.
  const chips = [
    ['rgba(38,110,230,0.9)', 'Move'],
    ['rgba(214,69,48,0.9)', view.showThreat === false ? 'Threat off (T)' : 'Threat (T)'],
    ['rgba(255,176,32,0.95)', 'Range'],
  ];
  ctx.font = 'bold 11.5px Verdana, sans-serif';
  let cx = STAGE_W - 16;
  for (const [color, label] of chips.reverse()) {
    const cw = ctx.measureText(label).width + 34;
    cx -= cw;
    ctx.fillStyle = 'rgba(24,36,44,0.92)';
    rr(ctx, cx, y, cw, 22, 8); ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, cx + 8, y + 5, 12, 12, 3); ctx.fill();
    ctx.fillStyle = '#e8f0f4';
    ctx.fillText(label, cx + 25, y + 12);
    cx -= 8;
  }
}

export { key };
