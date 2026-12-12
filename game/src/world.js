// The living world of Akar Senja: player movement with wall sliding,
// lantern fog memory, keys and root-gates, patrolling wardens, the run
// clock and step counter, and the win. Rendering reads this state; input
// writes intent into it; nothing here touches the canvas.

import { DEPTHS, DEPTH_COUNT, PLAYER, WARDEN, PAR_TIME, PAR_STEPS, TOTAL_GEMS, TEXT } from './config.js';
import { depthSeed } from './random.js';
import { generateValidated, bfsPath, bfsDistances, lineOfSight, cellX, cellY, W_N, W_E, W_S, W_W } from './maze.js';

export const MODE = { TITLE: 'title', PLAY: 'play', PAUSE: 'pause', HELP: 'help', WIN: 'win' };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const center = (i, cols) => ({ x: cellX(cols, i) + 0.5, y: cellY(cols, i) + 0.5 });

export function createWorld(seed = 7) {
  const world = {
    seed,
    mode: MODE.TITLE,
    depthIndex: 0,
    time: 0,            // run clock, seconds (penalties included)
    steps: 0,           // counted steps across the whole run
    gemsTotal: 0,
    depthsCleared: 0,
    message: '',
    messageT: 0,
    shake: 0,
    flareT: 0,
    confetti: [],
    events: [],         // sound/effect events the shell drains each frame
    depth: null,
    player: null,
    wardens: [],
    explored: null,     // Uint8Array per depth: 0 unknown, 1 remembered
    keysHeld: 0,
    keysTaken: new Set(),
    gatesOpen: new Set(),
    gemsTaken: new Set(),
    clickPath: null,    // array of {x,y} waypoints from click-to-move
    pathCells: null,
    moveVec: { x: 0, y: 0 },
    sprint: false,
    stepAcc: 0,
    footT: 0,
    exitHintShown: false,
    winStats: null,
    startDepth(i) { startDepth(world, i); },
    startRun() { startRun(world); },
    update(dt) { update(world, dt); },
    clickMove(px, py) { clickMove(world, px, py); },
    flare() { flare(world); },
    cellOf(x, y) { return Math.floor(y) * world.depth.cols + Math.floor(x); },
    closedGates() {
      const s = new Set();
      for (const g of world.depth.gates) if (!world.gatesOpen.has(g)) s.add(g);
      return s;
    },
  };
  startDepth(world, 0);
  return world;
}

function startDepth(world, i) {
  const spec = DEPTHS[i];
  const depth = generateValidated(spec, depthSeed(world.seed, i));
  world.depthIndex = i;
  world.depth = depth;
  world.explored = new Uint8Array(depth.cols * depth.rows);
  world.keysHeld = 0;
  world.keysTaken = new Set();
  world.gatesOpen = new Set();
  world.gemsTaken = new Set();
  world.clickPath = null;
  world.pathCells = null;
  world.exitHintShown = false;
  const s = center(depth.start, depth.cols);
  world.player = {
    x: s.x, y: s.y, vx: 0, vy: 0, face: 0,
    stamina: PLAYER.staminaMax, invuln: 0, moving: false,
  };
  world.wardens = depth.nests.map((nest, n) => {
    const c = center(nest, depth.cols);
    return {
      x: c.x, y: c.y, home: nest, cell: nest,
      path: null, pathAt: 0, repath: n * 0.13, state: 'patrol',
      target: null, seedOff: n * 1.7,
    };
  });
  markExplored(world);
}

function startRun(world) {
  world.time = 0;
  world.steps = 0;
  world.gemsTotal = 0;
  world.depthsCleared = 0;
  world.stepAcc = 0;
  world.winStats = null;
  world.confetti = [];
  startDepth(world, 0);
  world.mode = MODE.PLAY;
  say(world, TEXT.finalDepth && world.depthIndex === DEPTH_COUNT - 1 ? TEXT.finalDepth : 'Kedalaman 1 — temukan kunci emas, buka gerbang akar!');
}

function say(world, text) {
  world.message = text;
  world.messageT = 3.2;
}

function flare(world) {
  if (world.mode !== MODE.PLAY) return;
  const p = world.player;
  if (p.stamina < PLAYER.flareCost || world.flareT > 0.4) return;
  p.stamina -= PLAYER.flareCost;
  world.flareT = PLAYER.flareTime;
  world.events.push('flare');
  markExplored(world, PLAYER.flareRadius);
}

function clickMove(world, px, py) {
  if (world.mode !== MODE.PLAY) return;
  const { cols, rows } = world.depth;
  const tx = clamp(Math.floor(px), 0, cols - 1);
  const ty = clamp(Math.floor(py), 0, rows - 1);
  const target = ty * cols + tx;
  const from = world.cellOf(world.player.x, world.player.y);
  const closed = world.closedGates();
  let path = bfsPath(world.depth, from, target, closed);
  if (!path && closed.has(target)) {
    // Clicking a locked gate means "take me to it": path to the nearest
    // reachable neighbour cell instead of giving up.
    const neighbours = [
      [tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1],
    ].filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < cols && ny < rows);
    for (const [nx, ny] of neighbours) {
      const alt = bfsPath(world.depth, from, ny * cols + nx, closed);
      if (alt && (!path || alt.length < path.length)) path = alt;
    }
  }
  if (!path || path.length < 2) {
    world.clickPath = null;
    world.pathCells = null;
    return;
  }
  world.pathCells = path;
  world.clickPath = path.slice(1).map((c) => center(c, cols));
  world.events.push('path');
}

// Circle-vs-walls movement: try x, then y, each axis clamped by the walls
// of the cell the circle is entering. Gives smooth sliding along corridors.
function moveCircle(world, body, radius, dt) {
  const { cols, rows, walls } = world.depth;
  const gates = world.closedGates();
  const solid = (cx, cy) => {
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) return true;
    return gates.has(cy * cols + cx);
  };
  const tryAxis = (axis) => {
    if (axis === 'x') body.x += body.vx * dt; else body.y += body.vy * dt;
    const cx = Math.floor(body.x), cy = Math.floor(body.y);
    const cell = cy * cols + cx;
    const w = walls[cell];
    // Gate cells are solid blocks.
    if (gates.has(cell)) {
      if (axis === 'x') { body.x = body.vx > 0 ? cx - radius - 0.001 : cx + 1 + radius + 0.001; body.vx = 0; }
      else { body.y = body.vy > 0 ? cy - radius - 0.001 : cy + 1 + radius + 0.001; body.vy = 0; }
      return;
    }
    const lx = body.x - cx, ly = body.y - cy;
    if (axis === 'x') {
      if ((w & W_W) && lx < radius) { body.x = cx + radius; body.vx = Math.max(0, body.vx); }
      if ((w & W_E) && lx > 1 - radius) { body.x = cx + 1 - radius; body.vx = Math.min(0, body.vx); }
      if (solid(cx - 1, cy) && lx < radius && !(w & W_W)) { body.x = cx + radius; body.vx = Math.max(0, body.vx); }
      if (solid(cx + 1, cy) && lx > 1 - radius && !(w & W_E)) { body.x = cx + 1 - radius; body.vx = Math.min(0, body.vx); }
    } else {
      if ((w & W_N) && ly < radius) { body.y = cy + radius; body.vy = Math.max(0, body.vy); }
      if ((w & W_S) && ly > 1 - radius) { body.y = cy + 1 - radius; body.vy = Math.min(0, body.vy); }
      if (solid(cx, cy - 1) && ly < radius && !(w & W_N)) { body.y = cy + radius; body.vy = Math.max(0, body.vy); }
      if (solid(cx, cy + 1) && ly > 1 - radius && !(w & W_S)) { body.y = cy + 1 - radius; body.vy = Math.min(0, body.vy); }
    }
    body.x = clamp(body.x, radius, cols - radius);
    body.y = clamp(body.y, radius, rows - radius);
  };
  tryAxis('x');
  tryAxis('y');
}

function markExplored(world, radius = PLAYER.lantern) {
  const { cols, rows } = world.depth;
  const p = world.player;
  const r = Math.ceil(radius);
  const pcx = Math.floor(p.x), pcy = Math.floor(p.y);
  for (let y = Math.max(0, pcy - r); y <= Math.min(rows - 1, pcy + r); y++) {
    for (let x = Math.max(0, pcx - r); x <= Math.min(cols - 1, pcx + r); x++) {
      const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
      if (d <= radius + 0.4) world.explored[y * cols + x] = 1;
    }
  }
}

function update(world, dt) {
  if (world.messageT > 0) world.messageT -= dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 2.2);
  updateConfetti(world, dt);
  if (world.mode !== MODE.PLAY) return;

  world.time += dt;
  const p = world.player;
  if (p.invuln > 0) p.invuln -= dt;
  if (world.flareT > 0) world.flareT -= dt;

  // --- intent: keyboard vector wins; click path steers when idle.
  let ix = world.moveVec.x, iy = world.moveVec.y;
  const keyboardActive = ix !== 0 || iy !== 0;
  if (keyboardActive) {
    world.clickPath = null;
    world.pathCells = null;
  } else if (world.clickPath && world.clickPath.length > 0) {
    const wp = world.clickPath[0];
    const dx = wp.x - p.x, dy = wp.y - p.y;
    if (Math.hypot(dx, dy) < 0.16) {
      world.clickPath.shift();
      if (world.clickPath.length === 0) world.pathCells = null;
    } else {
      const m = Math.hypot(dx, dy);
      ix = dx / m; iy = dy / m;
    }
  }

  const wantSprint = world.sprint && (ix !== 0 || iy !== 0) && p.stamina > 1;
  const speedCap = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (wantSprint) p.stamina = Math.max(0, p.stamina - PLAYER.sprintDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);

  const mag = Math.hypot(ix, iy);
  if (mag > 0) {
    const nx = ix / mag, ny = iy / mag;
    p.vx += nx * PLAYER.accel * dt;
    p.vy += ny * PLAYER.accel * dt;
    p.face = Math.atan2(ny, nx);
  }
  const damp = Math.exp(-PLAYER.friction * dt);
  p.vx *= damp; p.vy *= damp;
  const spd = Math.hypot(p.vx, p.vy);
  if (spd > speedCap) { p.vx = (p.vx / spd) * speedCap; p.vy = (p.vy / spd) * speedCap; }
  p.moving = spd > 0.35;

  const beforeX = p.x, beforeY = p.y;
  moveCircle(world, p, PLAYER.radius, dt);
  const travelled = Math.hypot(p.x - beforeX, p.y - beforeY);
  world.stepAcc += travelled;
  while (world.stepAcc >= PLAYER.stepLen) {
    world.stepAcc -= PLAYER.stepLen;
    world.steps += 1;
  }
  if (p.moving) {
    world.footT -= dt * (spd / PLAYER.walkSpeed);
    if (world.footT <= 0) { world.footT = 0.34; world.events.push('step'); }
  }

  markExplored(world, world.flareT > 0 ? PLAYER.flareRadius : PLAYER.lantern);
  pickups(world);
  updateWardens(world, dt);
  checkExit(world);
}

function pickups(world) {
  const p = world.player;
  const cell = world.cellOf(p.x, p.y);
  const { depth } = world;
  for (const keyCell of depth.keys) {
    if (!world.keysTaken.has(keyCell) && cell === keyCell) {
      world.keysTaken.add(keyCell);
      world.keysHeld += 1;
      world.events.push('key');
      say(world, TEXT.keyGot);
    }
  }
  for (const gemCell of depth.gems) {
    if (!world.gemsTaken.has(gemCell) && cell === gemCell) {
      world.gemsTaken.add(gemCell);
      world.gemsTotal += 1;
      world.events.push('gem');
      say(world, TEXT.gemGot);
    }
  }
  // Standing next to a closed gate with a key in hand opens it.
  for (const gate of depth.gates) {
    if (world.gatesOpen.has(gate)) continue;
    const gx = cellX(depth.cols, gate), gy = cellY(depth.cols, gate);
    const near = Math.abs(Math.floor(p.x) - gx) + Math.abs(Math.floor(p.y) - gy) <= 1;
    if (!near) continue;
    if (world.keysHeld > 0) {
      world.keysHeld -= 1;
      world.gatesOpen.add(gate);
      world.events.push('gate');
      say(world, TEXT.gateOpen);
      if (world.clickPath) { world.clickPath = null; world.pathCells = null; }
    } else if (world.messageT <= 0) {
      say(world, TEXT.needKey);
      world.events.push('locked');
    }
  }
}

function updateWardens(world, dt) {
  const p = world.player;
  const { depth } = world;
  const playerCell = world.cellOf(p.x, p.y);
  for (const w of world.wardens) {
    w.cell = world.cellOf(w.x, w.y);
    const distP = Math.hypot(p.x - w.x, p.y - w.y);
    const sees = distP <= WARDEN.sight && lineOfSight(depth, Math.floor(w.x), Math.floor(w.y), Math.floor(p.x), Math.floor(p.y));
    if (sees && w.state !== 'chase') { w.state = 'chase'; world.events.push('warn'); }
    if (!sees && w.state === 'chase' && distP > WARDEN.sight + 1.6) w.state = 'patrol';

    w.repath -= dt;
    if (w.state === 'chase' && w.repath <= 0) {
      w.repath = WARDEN.repathEvery;
      w.path = bfsPath(depth, w.cell, playerCell, world.closedGates());
      w.pathAt = 1;
    }
    if (w.state === 'patrol' && (!w.path || w.pathAt >= w.path.length)) {
      // Wander to a random reachable cell within a few steps of home.
      const dist = bfsDistances(depth, w.home, world.closedGates());
      const pool = [];
      for (let i = 0; i < dist.length; i++) if (dist[i] >= 2 && dist[i] <= 7) pool.push(i);
      if (pool.length > 0) {
        const target = pool[Math.floor(Math.abs(Math.sin(world.time * 0.7 + w.seedOff)) * pool.length) % pool.length];
        w.path = bfsPath(depth, w.cell, target, world.closedGates());
        w.pathAt = 1;
      }
    }

    let tx = null, ty = null, speed = WARDEN.patrolSpeed;
    if (w.state === 'chase' && distP < 1.15 && sees) {
      tx = p.x; ty = p.y; speed = WARDEN.chaseSpeed;
    } else if (w.path && w.pathAt < w.path.length) {
      const c = center(w.path[w.pathAt], depth.cols);
      tx = c.x; ty = c.y;
      speed = w.state === 'chase' ? WARDEN.chaseSpeed : WARDEN.patrolSpeed;
      if (Math.hypot(tx - w.x, ty - w.y) < 0.18) w.pathAt += 1;
    }
    if (tx !== null) {
      const dx = tx - w.x, dy = ty - w.y;
      const m = Math.hypot(dx, dy) || 1;
      w.vx = (dx / m) * speed;
      w.vy = (dy / m) * speed;
      moveCircle(world, w, WARDEN.radius, dt);
    }

    // Touch: the wrong turn costs ten seconds and a shove.
    if (p.invuln <= 0 && Math.hypot(p.x - w.x, p.y - w.y) < PLAYER.radius + WARDEN.radius + 0.08) {
      world.time += WARDEN.touchPenalty;
      p.invuln = PLAYER.invulnTime;
      let dx = p.x - w.x, dy = p.y - w.y;
      let m = Math.hypot(dx, dy);
      if (m < 0.01) { // dead-on overlap: shove the player back the way they came
        dx = -Math.cos(p.face); dy = -Math.sin(p.face); m = 1;
      }
      p.vx = (dx / m) * WARDEN.knockback;
      p.vy = (dy / m) * WARDEN.knockback;
      world.shake = 1;
      world.clickPath = null;
      world.pathCells = null;
      world.events.push('touch');
      say(world, TEXT.touched);
    }
  }
}

function checkExit(world) {
  const p = world.player;
  const cell = world.cellOf(p.x, p.y);
  const { depth } = world;
  const dist = Math.hypot(p.x - (cellX(depth.cols, depth.exit) + 0.5), p.y - (cellY(depth.cols, depth.exit) + 0.5));
  if (dist < 3.2 && !world.exitHintShown && world.gatesOpen.size === depth.gates.length) {
    world.exitHintShown = true;
    say(world, TEXT.exitNear);
  }
  if (cell !== depth.exit) return;
  world.depthsCleared += 1;
  world.events.push('depthclear');
  if (world.depthIndex >= DEPTH_COUNT - 1) {
    finishRun(world);
  } else {
    startDepth(world, world.depthIndex + 1);
    say(world, world.depthIndex === DEPTH_COUNT - 1 ? TEXT.finalDepth : TEXT.depthDone);
  }
}

function finishRun(world) {
  world.mode = MODE.WIN;
  const timeRatio = world.time / PAR_TIME;
  const stepRatio = world.steps / PAR_STEPS;
  const gemRatio = world.gemsTotal / TOTAL_GEMS;
  let score = 0;
  score += timeRatio <= 1 ? 1 : timeRatio <= 1.35 ? 0.5 : 0;
  score += stepRatio <= 1 ? 1 : stepRatio <= 1.3 ? 0.5 : 0;
  score += gemRatio >= 0.7 ? 1 : gemRatio >= 0.4 ? 0.5 : 0;
  const stars = score >= 2.5 ? 3 : score >= 1.5 ? 2 : 1;
  world.winStats = {
    time: world.time, steps: world.steps, gems: world.gemsTotal,
    depths: world.depthsCleared, stars,
    parTime: PAR_TIME, parSteps: PAR_STEPS, totalGems: TOTAL_GEMS,
  };
  world.events.push('win');
  // Light burst over the exit gate.
  const ex = cellX(world.depth.cols, world.depth.exit) + 0.5;
  const ey = cellY(world.depth.cols, world.depth.exit) + 0.5;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + (i % 7) * 0.13;
    const sp = 1.2 + (i % 9) * 0.35;
    world.confetti.push({
      x: ex, y: ey, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.4,
      life: 1.6 + (i % 5) * 0.3, hue: i % 4,
    });
  }
}

function updateConfetti(world, dt) {
  for (const c of world.confetti) {
    c.life -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 2.6 * dt;
    c.vx *= Math.exp(-0.7 * dt);
  }
  world.confetti = world.confetti.filter((c) => c.life > 0);
}
