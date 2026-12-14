// Fordwatch renderer: the whole 1280x800 stage on one canvas — header,
// initiative strip, the grid with its overlays, unit tokens, and the side
// panel (unit card, attack forecast, battle log). DOM only carries buttons.
import { CLASSES, COLS, ROWS, SIDE_STYLE, TERRAIN, TILE } from './data.js';
import { activeUnit, effDef, effSpd, key, terrainAt } from './rules.js';

export const STAGE_W = 1280;
export const STAGE_H = 800;
export const BOARD_X = 16;
export const BOARD_Y = 136;
export const PANEL_X = 872;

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

function drawOverlays(ctx, view, t) {
  const { reach, threatTiles, path, hover, aimTiles, selected } = view;
  if (threatTiles) {
    ctx.fillStyle = 'rgba(214,69,48,0.20)';
    for (const tile of threatTiles) {
      ctx.fillRect(BOARD_X + tile.x * TILE + 2, BOARD_Y + tile.y * TILE + 2, TILE - 4, TILE - 4);
    }
  }
  if (reach) {
    for (const k of reach.costs.keys()) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(53,128,214,0.38)';
      ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(190,225,255,0.8)';
      ctx.strokeRect(BOARD_X + x * TILE + 2.5, BOARD_Y + y * TILE + 2.5, TILE - 5, TILE - 5);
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
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.fillText(unit.name.toUpperCase().slice(0, 9), px, py + 13.5);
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
  ctx.fillRect(0, 0, STAGE_W, 62);
  ctx.fillStyle = '#ffe27a';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('⚑ FORDWATCH', 18, 32);
  ctx.fillStyle = PAPER;
  ctx.font = '16px Georgia, serif';
  ctx.fillText(state.map.title, 248, 24);
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillStyle = '#c9d6dd';
  ctx.fillText('Objective: ' + state.map.objective, 248, 45);
  ctx.textAlign = 'right';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText('Round ' + state.round, STAGE_W - 18, 24);
  const foes = state.units.filter(u => u.alive && u.side === 'enemy').length;
  const mine = state.units.filter(u => u.alive && u.side === 'player').length;
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillStyle = '#c9d6dd';
  ctx.fillText(`Fordwatch ${mine}  ·  Raiders ${foes}`, STAGE_W - 18, 45);
  ctx.textAlign = 'left';
}

// The initiative strip: who acts next, in order, active unit lit.
function drawTurnStrip(ctx, view, t) {
  const { state } = view;
  ctx.fillStyle = '#2c3e4a';
  ctx.fillRect(0, 62, STAGE_W, 62);
  ctx.fillStyle = '#9fb6c2';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('TURN', 18, 84);
  ctx.fillText('ORDER', 18, 100);
  const order = [];
  const seen = new Set();
  for (const id of state.queue) if (!seen.has(id)) { seen.add(id); order.push(id); }
  for (const u of state.units) if (u.alive && !seen.has(u.id)) { seen.add(u.id); order.push(u.id); }
  let x = 78;
  order.forEach((id, i) => {
    const u = state.units.find(v => v.id === id);
    if (!u) return;
    const active = id === state.activeId;
    const w = active ? 118 : 74;
    if (x + w > STAGE_W - 12) return;
    const side = SIDE_STYLE[u.side];
    ctx.fillStyle = active ? '#ffe9a8' : u.acted ? '#3a4c59' : '#46586a';
    rr(ctx, x, 70, w, 46, 8); ctx.fill();
    ctx.strokeStyle = side.main; ctx.lineWidth = active ? 3 : 2;
    rr(ctx, x, 70, w, 46, 8); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = CLASSES[u.cls].hue;
    ctx.beginPath(); ctx.arc(x + 20, 93, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CREST_GLYPH[CLASSES[u.cls].crest], x + 20, 94);
    ctx.textAlign = 'left';
    ctx.fillStyle = active ? INK : '#e8f0f4';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillText(u.name.slice(0, active ? 12 : 7), x + 38, 86);
    ctx.font = '10px Verdana, sans-serif';
    ctx.fillStyle = active ? '#5a4a1f' : '#b9cbd6';
    ctx.fillText(active ? '▶ acting · Spd ' + effSpd(u) : 'Spd ' + effSpd(u), x + 38, 102);
    if (i < order.length - 1) {
      ctx.fillStyle = '#7d97a8';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText('›', x + w + 3, 93);
    }
    x += w + 16;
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

function drawPanel(ctx, view) {
  const { state, inspect, forecast: fc, forecastPair, log } = view;
  const x = PANEL_X, w = STAGE_W - PANEL_X - 16;
  ctx.fillStyle = PAPER;
  rr(ctx, x, BOARD_Y, w, ROWS * TILE, 12); ctx.fill();
  ctx.strokeStyle = '#c9b98f'; ctx.stroke();
  let y = BOARD_Y + 16;
  const unit = inspect || activeUnit(state);
  if (unit) {
    const cls = CLASSES[unit.cls];
    const side = SIDE_STYLE[unit.side];
    ctx.fillStyle = cls.hue;
    ctx.beginPath(); ctx.arc(x + 34, y + 22, 24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = side.main; ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#fff8e8';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CREST_GLYPH[cls.crest], x + 34, y + 24);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(unit.name, x + 70, y + 14);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillStyle = side.dark;
    ctx.fillText(`${cls.label} · ${side.name}`, x + 70, y + 36);
    // hp bar
    const frac = Math.max(0, unit.hp / unit.maxHp);
    ctx.fillStyle = '#ddd0ae'; rr(ctx, x + 18, y + 56, w - 36, 14, 7); ctx.fill();
    ctx.fillStyle = frac > 0.5 ? '#58c472' : frac > 0.25 ? '#e8b13c' : '#d64530';
    if (frac > 0) { rr(ctx, x + 18, y + 56, Math.max(14, (w - 36) * frac), 14, 7); ctx.fill(); }
    ctx.fillStyle = INK;
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, x + w / 2, y + 64);
    ctx.textAlign = 'left';
    y += 86;
    const terr = terrainAt(state, unit.x, unit.y);
    statLine(ctx, x + 18, y, 'ATK', unit.atk); statLine(ctx, x + 140, y, 'DEF', effDef(unit));
    statLine(ctx, x + 262, y, 'SPD', effSpd(unit)); y += 24;
    statLine(ctx, x + 18, y, 'MOVE', unit.move);
    statLine(ctx, x + 140, y, 'RANGE', unit.range[0] === unit.range[1] ? unit.range[0] : unit.range.join('–'));
    statLine(ctx, x + 262, y, 'CRIT', unit.crit + '%'); y += 26;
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
    wrapText(ctx, cls.skill.blurb, x + 18, y + 17, w - 36, 15);
    y += 52;
  }
  if (fc && forecastPair) {
    const [a, d] = forecastPair;
    ctx.fillStyle = '#efe2c4';
    rr(ctx, x + 12, y, w - 24, 108, 10); ctx.fill();
    ctx.strokeStyle = '#c9a84c'; ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`⚔ ${a.name} → ${d.name}`, x + 24, y + 20);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillText(`Damage ${fc.dmg}   Hit ${fc.hit}%   Crit ${fc.crit}%`, x + 24, y + 44);
    if (fc.lethal) {
      ctx.fillStyle = '#b5502e';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText('☠ Lethal blow', x + 24, y + 66);
    } else if (fc.counter) {
      ctx.fillStyle = '#7c3319';
      ctx.fillText(`Counter ${fc.counter.dmg} dmg · ${fc.counter.hit}% hit`, x + 24, y + 66);
    } else {
      ctx.fillStyle = '#4e7a3d';
      ctx.fillText('No counterattack', x + 24, y + 66);
    }
    // hp preview bars
    previewBar(ctx, x + 24, y + 80, w - 48, d, fc.dmg);
    y += 120;
  }
  // log
  ctx.fillStyle = '#7a6a4a';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('BATTLE LOG', x + 18, y + 6);
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = '#4a3f2a';
  const lines = log.slice(-7);
  lines.forEach((line, i) => ctx.fillText(line.slice(0, 46), x + 18, y + 26 + i * 17));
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

function drawBanner(ctx, view) {
  if (!view.banner) return;
  const { title, sub } = view.banner;
  ctx.fillStyle = 'rgba(24,36,44,0.82)';
  const w = 560, x = (BOARD_X + COLS * TILE) / 2 - w / 2 + 8, y = BOARD_Y + 196;
  rr(ctx, x, y, w, 104, 14); ctx.fill();
  ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; rr(ctx, x, y, w, 104, 14); ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, x + w / 2, y + 44);
  ctx.fillStyle = '#e8f0f4';
  ctx.font = '15px Verdana, sans-serif';
  if (sub) wrapTextCentered(ctx, sub, x + w / 2, y + 74, w - 60, 19);
  ctx.textAlign = 'left';
}

function wrapTextCentered(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      ctx.fillText(line.trim(), cx, yy); line = ''; yy += lineH;
    }
    line += word + ' ';
  }
  if (line) ctx.fillText(line.trim(), cx, yy);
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
  if (view.hint) {
    ctx.fillStyle = 'rgba(24,36,44,0.88)';
    const w = ctx.measureText(view.hint).width;
    ctx.font = '13px Verdana, sans-serif';
    const tw = ctx.measureText(view.hint).width + 28;
    rr(ctx, BOARD_X + 8, BOARD_Y + ROWS * TILE - 40, tw, 30, 8); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(view.hint, BOARD_X + 22, BOARD_Y + ROWS * TILE - 24);
    void w;
  }
}

export { key };
