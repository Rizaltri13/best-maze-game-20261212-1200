// Everything the player sees in Akar Senja: the root labyrinth under
// lantern light, fog that remembers where you have been, the PETA minimap
// filling in as you explore, the big timed-and-counted HUD, and the title,
// help, pause and victory screens. Pure drawing — no state changes here.

import { VIEW, HUD_H, MAP_W, PLAY_W, PLAY_H, COL, TEXT, PLAYER, DEPTH_COUNT, fmtTime } from './config.js';
import { MODE } from './world.js';
import { W_N, W_E, W_S, W_W, cellX, cellY } from './maze.js';

const FONT = 'system-ui, "Segoe UI", Arial, sans-serif';
const hash2 = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

export function layoutFor(world) {
  const { cols, rows } = world.depth;
  const cell = Math.floor(Math.min(PLAY_W / cols, PLAY_H / rows));
  const ox = Math.round((PLAY_W - cols * cell) / 2);
  const oy = Math.round(HUD_H + (PLAY_H - rows * cell) / 2);
  return { cell, ox, oy };
}

export function screenToWorld(world, sx, sy) {
  const { cell, ox, oy } = layoutFor(world);
  return { x: (sx - ox) / cell, y: (sy - oy) / cell };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = COL.hudPanel, stroke = COL.accent) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function render(ctx, world, tNow, opts = {}) {
  const { cell, ox, oy } = layoutFor(world);
  const shakeX = world.shake > 0 ? Math.sin(tNow * 70) * 6 * world.shake : 0;
  const shakeY = world.shake > 0 ? Math.cos(tNow * 63) * 5 * world.shake : 0;

  ctx.fillStyle = COL.bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawMaze(ctx, world, cell, ox, oy, tNow);
  drawPath(ctx, world, cell, ox, oy, tNow);
  drawPickups(ctx, world, cell, ox, oy, tNow);
  drawWardens(ctx, world, cell, ox, oy, tNow);
  drawPlayer(ctx, world, cell, ox, oy, tNow);
  drawConfetti(ctx, world, cell, ox, oy);
  drawFog(ctx, world, cell, ox, oy, tNow);
  drawExitBeacon(ctx, world, cell, ox, oy, tNow);
  drawCompass(ctx, world, cell, ox, oy, tNow);
  ctx.restore();

  drawHud(ctx, world, tNow, opts);
  drawMinimap(ctx, world, tNow);
  drawMessage(ctx, world);

  if (world.mode === MODE.TITLE) drawTitle(ctx, world, tNow);
  else if (world.mode === MODE.PAUSE) drawPause(ctx);
  else if (world.mode === MODE.HELP) drawHelp(ctx);
  else if (world.mode === MODE.WIN) drawWin(ctx, world, tNow);
}

// ---------------------------------------------------------------- maze

function drawMaze(ctx, world, cell, ox, oy, tNow) {
  const { cols, rows, walls } = world.depth;
  // Floor: wet mangrove stone, two tones with root speckles.
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const px = ox + x * cell, py = oy + y * cell;
      ctx.fillStyle = (x + y) % 2 === 0 ? COL.floorA : COL.floorB;
      ctx.fillRect(px, py, cell, cell);
      const h = hash2(x, y, world.depthIndex + 3);
      if (h < 0.22) {
        ctx.fillStyle = 'rgba(160,230,210,0.07)';
        ctx.beginPath();
        ctx.ellipse(px + cell * (0.3 + h), py + cell * 0.62, cell * 0.2, cell * 0.1, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (h > 0.78) {
        ctx.fillStyle = 'rgba(20,60,50,0.35)';
        ctx.beginPath();
        ctx.arc(px + cell * 0.72, py + cell * 0.3, cell * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.strokeStyle = COL.floorEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(ox, oy, cols * cell, rows * cell);

  drawExit(ctx, world, cell, ox, oy, tNow);

  // Walls: thick root segments with a lit top edge so corridors read at once.
  const t = Math.max(5, cell * 0.36);
  const seg = (x1, y1, x2, y2, seed) => {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = t + 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1 + 2, y1 + 3); ctx.lineTo(x2 + 2, y2 + 3); ctx.stroke();
    ctx.strokeStyle = COL.wallFace;
    ctx.lineWidth = t;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = COL.wallTop;
    ctx.lineWidth = Math.max(2, t * 0.38);
    ctx.beginPath(); ctx.moveTo(x1, y1 - t * 0.22); ctx.lineTo(x2, y2 - t * 0.22); ctx.stroke();
    // Root knots along the segment.
    const n = 2;
    for (let i = 0; i < n; i++) {
      const f = 0.25 + 0.5 * hash2(seed, i, 9);
      const kx = x1 + (x2 - x1) * f, ky = y1 + (y2 - y1) * f;
      ctx.fillStyle = COL.wallRoot;
      ctx.beginPath();
      ctx.arc(kx, ky, Math.max(2, t * 0.16), 0, Math.PI * 2);
      ctx.fill();
    }
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const w = walls[y * cols + x];
      const px = ox + x * cell, py = oy + y * cell;
      if (w & W_N) seg(px, py, px + cell, py, x * 31 + y * 7);
      if (w & W_W) seg(px, py, px, py + cell, x * 17 + y * 41);
      if (x === cols - 1 && (w & W_E)) seg(px + cell, py, px + cell, py + cell, 900 + y);
      if (y === rows - 1 && (w & W_S)) seg(px, py + cell, px + cell, py + cell, 950 + x);
    }
  }
  // Gate cells: barred root gates (open ones leave only the posts).
  for (const gate of world.depth.gates) {
    drawGate(ctx, world, gate, cell, ox, oy);
  }
}

function drawGate(ctx, world, gate, cell, ox, oy) {
  const gx = cellX(world.depth.cols, gate), gy = cellY(world.depth.cols, gate);
  const px = ox + gx * cell, py = oy + gy * cell;
  const open = world.gatesOpen.has(gate);
  ctx.fillStyle = COL.gate;
  ctx.fillRect(px + 2, py + 2, cell * 0.14, cell - 4);
  ctx.fillRect(px + cell - 2 - cell * 0.14, py + 2, cell * 0.14, cell - 4);
  if (open) return;
  ctx.fillStyle = 'rgba(40,24,10,0.55)';
  ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
  ctx.fillStyle = COL.gateBar;
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(px + cell * (0.24 + i * 0.17), py + 3, cell * 0.09, cell - 6);
  }
  ctx.fillStyle = COL.gate;
  ctx.fillRect(px + 3, py + cell * 0.42, cell - 6, cell * 0.16);
  // Lock medallion.
  const cx = px + cell / 2, cy = py + cell / 2;
  ctx.fillStyle = COL.key;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a5210';
  ctx.beginPath(); ctx.arc(cx, cy - cell * 0.03, cell * 0.06, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - cell * 0.03, cy, cell * 0.06, cell * 0.09);
}

function drawExit(ctx, world, cell, ox, oy, tNow) {
  const { cols } = world.depth;
  const ex = cellX(cols, world.depth.exit), ey = cellY(cols, world.depth.exit);
  const cx = ox + (ex + 0.5) * cell, cy = oy + (ey + 0.5) * cell;
  const pulse = 0.75 + 0.25 * Math.sin(tNow * 2.6);
  // Beacon: a pillar of dusk light so the way out is never in doubt.
  const grad = ctx.createLinearGradient(cx, cy - cell * 3.4, cx, cy + cell * 0.6);
  grad.addColorStop(0, 'rgba(255,157,77,0)');
  grad.addColorStop(1, `rgba(255,157,77,${0.34 * pulse})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.34, cy + cell * 0.5);
  ctx.lineTo(cx - cell * 0.09, cy - cell * 3.4);
  ctx.lineTo(cx + cell * 0.09, cy - cell * 3.4);
  ctx.lineTo(cx + cell * 0.34, cy + cell * 0.5);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.5 * pulse);
  glow.addColorStop(0, 'rgba(255,220,150,0.55)');
  glow.addColorStop(1, 'rgba(255,157,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 1.5 * pulse, 0, Math.PI * 2); ctx.fill();
  // The gate arch itself.
  ctx.strokeStyle = COL.exit;
  ctx.lineWidth = Math.max(3, cell * 0.12);
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.32, cell * 0.34, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = COL.exitCore;
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.05, cell * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COL.exit;
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.42);
  ctx.lineTo(cx + cell * 0.13, cy - cell * 0.16);
  ctx.lineTo(cx - cell * 0.13, cy - cell * 0.16);
  ctx.closePath();
  ctx.fill();
  if (cell >= 26) text(ctx, 'KELUAR', cx, Math.min(cy + cell * 0.52, VIEW.h - 12), Math.max(10, cell * 0.26), COL.exitCore, 'center');
}

// ---------------------------------------------------------------- actors

function drawPath(ctx, world, cell, ox, oy, tNow) {
  if (!world.pathCells || world.pathCells.length < 2) return;
  ctx.fillStyle = COL.pathDot;
  for (let i = 1; i < world.pathCells.length; i++) {
    const c = world.pathCells[i];
    const cx = ox + (cellX(world.depth.cols, c) + 0.5) * cell;
    const cy = oy + (cellY(world.depth.cols, c) + 0.5) * cell;
    const r = Math.max(2, cell * 0.09) * (1 + 0.2 * Math.sin(tNow * 6 - i * 0.6));
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  }
  const last = world.pathCells[world.pathCells.length - 1];
  const tx = ox + (cellX(world.depth.cols, last) + 0.5) * cell;
  const ty = oy + (cellY(world.depth.cols, last) + 0.5) * cell;
  ctx.strokeStyle = COL.accent;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(tx, ty, cell * 0.3, 0, Math.PI * 2); ctx.stroke();
}

function drawKeyIcon(ctx, cx, cy, s, color = COL.key) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.beginPath(); ctx.arc(cx - s * 0.22, cy, s * 0.26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + s * 0.42, cy);
  ctx.moveTo(cx + s * 0.3, cy);
  ctx.lineTo(cx + s * 0.3, cy + s * 0.2);
  ctx.moveTo(cx + s * 0.44, cy);
  ctx.lineTo(cx + s * 0.44, cy + s * 0.24);
  ctx.stroke();
}

function drawPickups(ctx, world, cell, ox, oy, tNow) {
  const { cols } = world.depth;
  for (const k of world.depth.keys) {
    if (world.keysTaken.has(k)) continue;
    const cx = ox + (cellX(cols, k) + 0.5) * cell;
    const cy = oy + (cellY(cols, k) + 0.5) * cell + Math.sin(tNow * 3 + k) * cell * 0.05;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.55);
    glow.addColorStop(0, 'rgba(255,210,77,0.4)');
    glow.addColorStop(1, 'rgba(255,210,77,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.55, 0, Math.PI * 2); ctx.fill();
    drawKeyIcon(ctx, cx, cy, cell * 0.72);
  }
  for (const g of world.depth.gems) {
    if (world.gemsTaken.has(g)) continue;
    const cx = ox + (cellX(cols, g) + 0.5) * cell;
    const cy = oy + (cellY(cols, g) + 0.5) * cell + Math.sin(tNow * 2.4 + g * 1.3) * cell * 0.04;
    const s = cell * 0.2;
    ctx.fillStyle = COL.gem;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.7, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s * 0.7, cy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = COL.gemCore;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.45); ctx.lineTo(cx + s * 0.3, cy); ctx.lineTo(cx, cy + s * 0.45); ctx.lineTo(cx - s * 0.3, cy);
    ctx.closePath(); ctx.fill();
    if (Math.sin(tNow * 4 + g) > 0.7) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.8, cy); ctx.lineTo(cx + s * 0.8, cy);
      ctx.moveTo(cx, cy - s * 0.8); ctx.lineTo(cx, cy + s * 0.8);
      ctx.stroke();
    }
  }
}

function drawWardens(ctx, world, cell, ox, oy, tNow) {
  const p = world.player;
  for (const w of world.wardens) {
    const cx = ox + w.x * cell, cy = oy + w.y * cell;
    const r = cell * 0.34;
    const chase = w.state === 'chase';
    // Shadow + thorn body.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.7, r * 0.9, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = chase ? '#5a2c20' : '#274b3a';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + tNow * 0.4;
      const rr = r * (i % 2 === 0 ? 1.25 : 0.82);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = chase ? '#7a3a26' : '#35684f';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.fill();
    // Eyes track the player.
    const look = Math.atan2(p.y - w.y, p.x - w.x);
    const ex = Math.cos(look) * r * 0.16, ey = Math.sin(look) * r * 0.16;
    ctx.fillStyle = COL.wardenEye;
    ctx.beginPath(); ctx.arc(cx - r * 0.26 + ex, cy - r * 0.08 + ey, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.26 + ex, cy - r * 0.08 + ey, r * 0.14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20140c';
    ctx.beginPath(); ctx.arc(cx - r * 0.26 + ex * 1.7, cy - r * 0.08 + ey * 1.7, r * 0.06, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.26 + ex * 1.7, cy - r * 0.08 + ey * 1.7, r * 0.06, 0, Math.PI * 2); ctx.fill();
    if (chase) {
      ctx.strokeStyle = COL.warden;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.45 + Math.sin(tNow * 8) * 2, 0, Math.PI * 2); ctx.stroke();
      text(ctx, '!', cx, cy - r * 1.9, Math.max(14, cell * 0.5), COL.warden, 'center');
    }
  }
}

function drawPlayer(ctx, world, cell, ox, oy, tNow) {
  const p = world.player;
  const cx = ox + p.x * cell, cy = oy + p.y * cell;
  const r = cell * PLAYER.radius;
  const blink = p.invuln > 0 && Math.sin(tNow * 24) > 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = COL.playerCloak;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b84a2c';
  ctx.beginPath(); ctx.arc(cx, cy + r * 0.18, r * 0.8, 0, Math.PI * 2); ctx.fill();
  // Hood + face toward movement.
  const fx = Math.cos(p.face), fy = Math.sin(p.face);
  ctx.fillStyle = '#f2c98a';
  ctx.beginPath(); ctx.arc(cx + fx * r * 0.28, cy + fy * r * 0.28, r * 0.42, 0, Math.PI * 2); ctx.fill();
  // Lantern in the leading hand.
  const lx = cx + fx * r * 1.15, ly = cy + fy * r * 1.15;
  ctx.fillStyle = '#5a3c14';
  ctx.fillRect(lx - r * 0.22, ly - r * 0.3, r * 0.44, r * 0.6);
  ctx.fillStyle = COL.player;
  ctx.fillRect(lx - r * 0.14, ly - r * 0.18, r * 0.28, r * 0.36);
  ctx.restore();
}

function drawConfetti(ctx, world, cell, ox, oy) {
  const colors = ['#ffb347', '#7fe7d2', '#ff7a5c', '#ffd24d'];
  for (const c of world.confetti) {
    ctx.globalAlpha = Math.min(1, c.life);
    ctx.fillStyle = colors[c.hue];
    ctx.beginPath();
    ctx.arc(ox + c.x * cell, oy + c.y * cell, Math.max(2, cell * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Fog: darkness by distance from the lantern; explored ground stays as a
// dim memory so the route home is readable, unexplored stays night.
function drawFog(ctx, world, cell, ox, oy, tNow) {
  const { cols, rows } = world.depth;
  const p = world.player;
  const lantern = world.flareT > 0 ? PLAYER.flareRadius : PLAYER.lantern;
  const titleMode = world.mode === MODE.TITLE;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
      let alpha;
      if (titleMode) alpha = 0.13;
      else if (d <= lantern * 0.55) alpha = 0;
      else if (d <= lantern) alpha = ((d - lantern * 0.55) / (lantern * 0.45)) * 0.5;
      else alpha = world.explored[y * cols + x] ? PLAYER.memory : 0.9;
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `rgba(4,12,18,${alpha.toFixed(3)})`;
      ctx.fillRect(ox + x * cell - 0.5, oy + y * cell - 0.5, cell + 1, cell + 1);
    }
  }
  // Warm lantern glow on top of the fog edge.
  const px = ox + p.x * cell, py = oy + p.y * cell;
  const flicker = 1 + 0.05 * Math.sin(tNow * 11) + 0.03 * Math.sin(tNow * 23);
  const glow = ctx.createRadialGradient(px, py, cell * 0.2, px, py, cell * lantern * flicker);
  glow.addColorStop(0, 'rgba(255,200,100,0.20)');
  glow.addColorStop(0.6, 'rgba(255,180,80,0.08)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, cell * lantern * flicker, 0, Math.PI * 2); ctx.fill();
  if (world.flareT > 0) {
    ctx.strokeStyle = 'rgba(255,220,150,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, cell * PLAYER.flareRadius * (1 - world.flareT / PLAYER.flareTime * 0.25), 0, Math.PI * 2);
    ctx.stroke();
  }
}

// The exit's dusk-light beacon pierces the fog: even from across the
// labyrinth you can see where the way out glows, though the corridors
// between stay hidden until you walk them.
function drawExitBeacon(ctx, world, cell, ox, oy, tNow) {
  const { cols } = world.depth;
  const ex = cellX(cols, world.depth.exit), ey = cellY(cols, world.depth.exit);
  const cx = ox + (ex + 0.5) * cell, cy = oy + (ey + 0.5) * cell;
  const pulse = 0.75 + 0.25 * Math.sin(tNow * 2.6);
  const grad = ctx.createLinearGradient(cx, cy - cell * 3.2, cx, cy + cell * 0.5);
  grad.addColorStop(0, 'rgba(255,157,77,0)');
  grad.addColorStop(1, `rgba(255,157,77,${0.3 * pulse})`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.3, cy + cell * 0.5);
  ctx.lineTo(cx - cell * 0.08, cy - cell * 3.2);
  ctx.lineTo(cx + cell * 0.08, cy - cell * 3.2);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.5);
  ctx.closePath();
  ctx.fill();
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.15 * pulse);
  glow.addColorStop(0, 'rgba(255,224,160,0.5)');
  glow.addColorStop(1, 'rgba(255,157,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 1.15 * pulse, 0, Math.PI * 2); ctx.fill();
  if (cell >= 26) text(ctx, 'KELUAR', cx, Math.min(cy + cell * 0.52, VIEW.h - 12), Math.max(10, cell * 0.26), COL.exitCore, 'center');
}

// Once a key is in hand (or every gate is open) a compass arrow around the
// player points at the exit: the way out is always marked.
function drawCompass(ctx, world, cell, ox, oy, tNow) {
  if (world.mode !== MODE.PLAY) return;
  const allOpen = world.gatesOpen.size === world.depth.gates.length;
  if (!allOpen && world.keysHeld === 0) return;
  const p = world.player;
  const ex = cellX(world.depth.cols, world.depth.exit) + 0.5;
  const ey = cellY(world.depth.cols, world.depth.exit) + 0.5;
  const a = Math.atan2(ey - p.y, ex - p.x);
  const cx = ox + p.x * cell, cy = oy + p.y * cell;
  const rr = cell * 0.85;
  const ax = cx + Math.cos(a) * rr, ay = cy + Math.sin(a) * rr;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(a);
  ctx.fillStyle = COL.exit;
  ctx.beginPath();
  ctx.moveTo(cell * 0.22, 0);
  ctx.lineTo(-cell * 0.14, -cell * 0.13);
  ctx.lineTo(-cell * 0.14, cell * 0.13);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- HUD + map

function hudBlock(ctx, x, label, value, color = COL.hud) {
  text(ctx, label, x, 24, 14, COL.hudDim, 'left', 700);
  text(ctx, value, x, 62, 40, color, 'left', 800);
}

function drawHud(ctx, world, tNow, opts) {
  ctx.fillStyle = COL.hudPanel;
  ctx.fillRect(0, 0, VIEW.w, HUD_H);
  ctx.fillStyle = COL.accent;
  ctx.fillRect(0, HUD_H - 2, VIEW.w, 2);

  hudBlock(ctx, 18, TEXT.time, fmtTime(world.time));
  hudBlock(ctx, 196, TEXT.steps, String(world.steps));
  hudBlock(ctx, 330, TEXT.depth, `${world.depthIndex + 1}/${DEPTH_COUNT}`);
  // Keys: held icons + how many gates remain.
  text(ctx, TEXT.keys, 470, 24, 14, COL.hudDim, 'left', 700);
  const totalKeys = world.depth.keys.length;
  for (let i = 0; i < totalKeys; i++) {
    const got = i < world.keysTaken.size;
    drawKeyIcon(ctx, 492 + i * 40, 62, 30, got ? COL.key : 'rgba(159,196,189,0.35)');
  }
  text(ctx, `×${world.keysHeld}`, 492 + totalKeys * 40 + 6, 62, 30, COL.key, 'left', 800);
  // Gems.
  text(ctx, TEXT.gems, 660, 24, 14, COL.hudDim, 'left', 700);
  ctx.fillStyle = COL.gem;
  ctx.beginPath();
  ctx.moveTo(672, 48); ctx.lineTo(684, 62); ctx.lineTo(672, 76); ctx.lineTo(660, 62);
  ctx.closePath(); ctx.fill();
  text(ctx, `${world.gemsTotal}`, 694, 62, 40, COL.hud, 'left', 800);
  // Stamina.
  text(ctx, TEXT.stamina, 790, 24, 14, COL.hudDim, 'left', 700);
  const bw = 190;
  roundRect(ctx, 790, 48, bw, 18, 9);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  const frac = world.player.stamina / PLAYER.staminaMax;
  roundRect(ctx, 790, 48, bw * frac, 18, 9);
  ctx.fillStyle = frac > 0.3 ? COL.good : COL.danger;
  ctx.fill();
  text(ctx, 'Shift lari · Spasi suar', 790, 80, 12, COL.hudDim, 'left', 600);
  // Title + mute state over the map column.
  text(ctx, TEXT.title, VIEW.w - 16, 30, 24, COL.accent, 'right', 800);
  text(ctx, opts.muted ? 'SUARA MATI (M)' : 'H bantuan · P jeda · R ulang', VIEW.w - 16, 60, 13, COL.hudDim, 'right', 600);
}

function objectiveOf(world) {
  if (world.mode === MODE.WIN) return 'Selesai — peta penuh!';
  const gatesLeft = world.depth.gates.length - world.gatesOpen.size;
  if (gatesLeft === 0) return 'Capai gerbang KELUAR!';
  if (world.keysHeld > 0) return 'Buka gerbang akar!';
  return 'Cari kunci emas!';
}

// Draw text shrunk just enough to fit a maximum width.
function fitText(ctx, str, x, y, size, maxW, color, align = 'center', weight = 700) {
  let s = size;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (ctx.measureText(str).width > maxW && s > 9) {
    s -= 0.5;
    ctx.font = `${weight} ${s}px ${FONT}`;
  }
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawMinimap(ctx, world, tNow) {
  const px = PLAY_W + 8, py = HUD_H + 8;
  const pw = MAP_W - 16, ph = VIEW.h - HUD_H - 16;
  panel(ctx, px, py, pw, ph);
  text(ctx, TEXT.map, px + pw / 2, py + 26, 26, COL.accent, 'center', 800);

  const { cols, rows, walls } = world.depth;
  const mapTop = py + 48;
  const mapH = ph - 190;
  const mc = Math.min((pw - 20) / cols, mapH / rows);
  const mx = px + (pw - cols * mc) / 2;
  const my = mapTop + (mapH - rows * mc) / 2;
  ctx.fillStyle = '#051018';
  ctx.fillRect(mx - 4, my - 4, cols * mc + 8, rows * mc + 8);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (!world.explored[i]) continue;
      ctx.fillStyle = '#2e7d86';
      ctx.fillRect(mx + x * mc, my + y * mc, mc, mc);
    }
  }
  // Walls of explored cells, drawn dark so corridors read.
  ctx.strokeStyle = '#0a222c';
  ctx.lineWidth = Math.max(1.4, mc * 0.22);
  ctx.beginPath();
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (!world.explored[i]) continue;
      const w = walls[i];
      const cx = mx + x * mc, cy = my + y * mc;
      if (w & W_N) { ctx.moveTo(cx, cy); ctx.lineTo(cx + mc, cy); }
      if (w & W_W) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + mc); }
      if (x === cols - 1 && (w & W_E)) { ctx.moveTo(cx + mc, cy); ctx.lineTo(cx + mc, cy + mc); }
      if (y === rows - 1 && (w & W_S)) { ctx.moveTo(cx, cy + mc); ctx.lineTo(cx + mc, cy + mc); }
    }
  }
  ctx.stroke();

  const dot = (cellIdx, color, r, ring = false) => {
    const cx = mx + (cellX(cols, cellIdx) + 0.5) * mc;
    const cy = my + (cellY(cols, cellIdx) + 0.5) * mc;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    if (ring) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  };
  for (const g of world.depth.gates) {
    if (!world.explored[g]) continue;
    const cx = mx + cellX(cols, g) * mc, cy = my + cellY(cols, g) * mc;
    ctx.fillStyle = world.gatesOpen.has(g) ? COL.good : COL.gateBar;
    ctx.fillRect(cx + mc * 0.2, cy + mc * 0.2, mc * 0.6, mc * 0.6);
  }
  for (const k of world.depth.keys) {
    if (world.explored[k] && !world.keysTaken.has(k)) dot(k, COL.key, Math.max(3, mc * 0.34), true);
  }
  for (const g of world.depth.gems) {
    if (world.explored[g] && !world.gemsTaken.has(g)) dot(g, COL.gem, Math.max(2, mc * 0.2));
  }
  if (world.explored[world.depth.exit]) {
    const ex = mx + (cellX(cols, world.depth.exit) + 0.5) * mc;
    const ey = my + (cellY(cols, world.depth.exit) + 0.5) * mc;
    ctx.fillStyle = COL.exit;
    ctx.beginPath();
    ctx.moveTo(ex, ey - mc * 0.55); ctx.lineTo(ex + mc * 0.42, ey); ctx.lineTo(ex, ey + mc * 0.55); ctx.lineTo(ex - mc * 0.42, ey);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = COL.exitCore;
    ctx.beginPath(); ctx.arc(ex, ey, Math.max(2, mc * 0.16), 0, Math.PI * 2); ctx.fill();
  }
  // Player dot with a soft pulse ring.
  const p = world.player;
  const pcx = mx + p.x * mc, pcy = my + p.y * mc;
  ctx.strokeStyle = 'rgba(255,217,138,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(pcx, pcy, Math.max(5, mc * 0.5) + Math.sin(tNow * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = COL.player;
  ctx.beginPath(); ctx.arc(pcx, pcy, Math.max(3.4, mc * 0.3), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a5210';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  let exploredCount = 0;
  for (let i = 0; i < world.explored.length; i++) exploredCount += world.explored[i];
  const pct = Math.round((exploredCount / world.explored.length) * 100);
  const ly = py + ph - 118;
  text(ctx, `Terjelajah ${pct}%`, px + pw / 2, ly, 20, COL.hud, 'center', 800);
  text(ctx, '● kamu   ◆ keluar   ● kunci', px + pw / 2, ly + 28, 13, COL.hudDim, 'center', 600);
  text(ctx, TEXT.mapHint, px + pw / 2, ly + 50, 12, COL.hudDim, 'center', 600);
  // Objective box.
  roundRect(ctx, px + 10, py + ph - 56, pw - 20, 44, 10);
  ctx.fillStyle = 'rgba(255,179,71,0.14)';
  ctx.fill();
  ctx.strokeStyle = COL.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'TUJUAN', px + pw / 2, py + ph - 44, 12, COL.accent, 'center', 800);
  fitText(ctx, objectiveOf(world), px + pw / 2, py + ph - 26, 15, pw - 30, COL.hud, 'center', 700);

  // Depth progress + a controls reminder fill the panel under the map.
  const progY = my + rows * mc + 30;
  text(ctx, `KEDALAMAN ${world.depthIndex + 1} DARI ${DEPTH_COUNT}`, px + pw / 2, progY, 13, COL.hudDim, 'center', 700);
  for (let i = 0; i < DEPTH_COUNT; i++) {
    const cx = px + pw / 2 + (i - (DEPTH_COUNT - 1) / 2) * 30;
    ctx.beginPath();
    ctx.arc(cx, progY + 24, 8, 0, Math.PI * 2);
    if (i < world.depthsCleared) { ctx.fillStyle = COL.good; ctx.fill(); }
    else if (i === world.depthIndex) { ctx.fillStyle = COL.accent; ctx.fill(); }
    else { ctx.strokeStyle = COL.hudDim; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  text(ctx, 'WASD gerak · Klik jalan', px + pw / 2, progY + 52, 12.5, COL.hudDim, 'center', 600);
  text(ctx, 'Shift lari · Spasi suar lentera', px + pw / 2, progY + 72, 12.5, COL.hudDim, 'center', 600);
}

function drawMessage(ctx, world) {
  if (world.messageT <= 0 || !world.message) return;
  const alpha = Math.min(1, world.messageT / 0.6);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 21px ${FONT}`;
  const w = ctx.measureText(world.message).width + 44;
  const x = (PLAY_W - w) / 2, y = HUD_H + 12;
  panel(ctx, x, y, w, 42, 'rgba(6,22,30,0.88)');
  text(ctx, world.message, PLAY_W / 2, y + 21, 21, COL.hud, 'center', 700);
  ctx.restore();
}

// ---------------------------------------------------------------- screens

function dimPlay(ctx, alpha = 0.45) {
  ctx.fillStyle = `rgba(3,10,16,${alpha})`;
  ctx.fillRect(0, HUD_H, PLAY_W, PLAY_H);
}

function drawTitle(ctx, world, tNow) {
  dimPlay(ctx, 0.16);
  // The panel sits left of centre so the maze, its exit beacon and the
  // player's lantern stay visible around it.
  const w = 596, h = 442;
  const x = (PLAY_W - w) / 2 - 118, y = HUD_H + (PLAY_H - h) / 2 - 20;
  const cx = x + w / 2;
  panel(ctx, x, y, w, h, 'rgba(5,20,28,0.93)');
  text(ctx, TEXT.title, cx, y + 54, 58, COL.accent, 'center', 900);
  text(ctx, TEXT.subtitle, cx, y + 98, 25, COL.hud, 'center', 700);
  text(ctx, 'Bawa lentera menembus lima kedalaman akar bakau senja.', cx, y + 132, 16, COL.hudDim, 'center', 600);
  text(ctx, 'Petakan kabutnya, rebut kunci emas, buka gerbang akar,', cx, y + 155, 16, COL.hudDim, 'center', 600);
  text(ctx, 'dan hindari penjaga — sentuhannya menambah 10 detik!', cx, y + 178, 16, COL.hudDim, 'center', 600);

  const rows = [
    ['WASD / Panah', 'bergerak'],
    ['Klik', 'jalan ke titik (jalur ditandai)'],
    ['Shift', 'lari (tenaga terkuras)'],
    ['Spasi', 'suar lentera — cahaya melebar'],
    ['P / H / R / M', 'jeda · bantuan · ulang · suara'],
  ];
  let ry = y + 216;
  for (const [k, v] of rows) {
    text(ctx, k, x + 142, ry, 16, COL.key, 'right', 800);
    text(ctx, v, x + 158, ry, 16, COL.hud, 'left', 600);
    ry += 27;
  }
  const pulse = 0.65 + 0.35 * Math.sin(tNow * 3.2);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, TEXT.start, cx, y + h - 54, 25, COL.good, 'center', 900);
  ctx.restore();
  text(ctx, TEXT.clickStart, cx, y + h - 26, 14, COL.hudDim, 'center', 600);
}

function drawPause(ctx) {
  dimPlay(ctx, 0.55);
  text(ctx, TEXT.paused, PLAY_W / 2, VIEW.h / 2 - 16, 64, COL.accent, 'center', 900);
  text(ctx, TEXT.pausedHint, PLAY_W / 2, VIEW.h / 2 + 30, 20, COL.hud, 'center', 700);
}

function drawHelp(ctx) {
  dimPlay(ctx, 0.55);
  const w = 640, h = 430;
  const x = (PLAY_W - w) / 2, y = HUD_H + (PLAY_H - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(5,20,28,0.96)');
  text(ctx, TEXT.help, PLAY_W / 2, y + 40, 34, COL.accent, 'center', 900);
  const lines = [
    'Tujuan: capai gerbang KELUAR di tiap kedalaman.',
    'Kunci emas tersembunyi di jalan buntu — ambil, lalu',
    'dekati gerbang akar untuk membukanya.',
    '',
    'WASD/Panah bergerak · Klik untuk jalan otomatis',
    'Shift berlari · Spasi suar lentera (melebarkan cahaya)',
    'P jeda · R ulang · M suara · H tutup bantuan',
    '',
    'Penjaga akar mengejar bila melihatmu; sentuhannya',
    '+10 detik dan mendorongmu. Permata di jalan buntu',
    'menaikkan bintang akhir. Waktu & langkahmu dihitung!',
  ];
  let ly = y + 86;
  for (const line of lines) {
    if (line) text(ctx, line, PLAY_W / 2, ly, 17, COL.hud, 'center', 600);
    ly += 27;
  }
  text(ctx, 'TEKAN H ATAU ENTER UNTUK KEMBALI', PLAY_W / 2, y + h - 30, 16, COL.good, 'center', 800);
}

function drawStar(ctx, cx, cy, r, filled) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = COL.key;
    ctx.fill();
    ctx.strokeStyle = '#a8741a';
  } else {
    ctx.fillStyle = 'rgba(159,196,189,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(159,196,189,0.5)';
  }
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawWin(ctx, world, tNow) {
  dimPlay(ctx, 0.42);
  const s = world.winStats;
  const w = 640, h = 440;
  const x = (PLAY_W - w) / 2, y = HUD_H + (PLAY_H - h) / 2;
  panel(ctx, x, y, w, h, 'rgba(5,20,28,0.95)');
  text(ctx, TEXT.winTitle, PLAY_W / 2, y + 48, 34, COL.accent, 'center', 900);
  text(ctx, TEXT.winSub, PLAY_W / 2, y + 82, 15, COL.hudDim, 'center', 600);
  for (let i = 0; i < 3; i++) {
    drawStar(ctx, PLAY_W / 2 + (i - 1) * 92, y + 140, 38, i < s.stars);
  }
  const stats = [
    [TEXT.time, fmtTime(s.time), `par ${fmtTime(s.parTime)}`],
    [TEXT.steps, String(s.steps), `par ${s.parSteps}`],
    [TEXT.gems, `${s.gems}/${s.totalGems}`, s.gems >= s.totalGems * 0.7 ? 'panen raya!' : 'masih ada di jalan buntu'],
    [TEXT.depth, `${s.depths}/${DEPTH_COUNT}`, 'semua tembus'],
  ];
  let sy = y + 208;
  for (const [label, value, note] of stats) {
    text(ctx, label, x + 90, sy, 18, COL.hudDim, 'left', 700);
    text(ctx, value, x + 300, sy, 30, COL.hud, 'left', 800);
    text(ctx, note, x + 430, sy, 15, COL.hudDim, 'left', 600);
    sy += 44;
  }
  const pulse = 0.65 + 0.35 * Math.sin(tNow * 3.2);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, TEXT.again, PLAY_W / 2, y + h - 34, 22, COL.good, 'center', 900);
  ctx.restore();
}
