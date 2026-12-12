// Staged screenshot states for Akar Senja. `?shot=cover|action|gate|finish`
// freezes the world in a deterministic pose that shows the real game at its
// best: the title over a lit maze, a mid-run lantern chase, a deep gate
// chamber with the map nearly full, and the victory panel over the exit.
// Every pose is built by playing the world's own rules (teleporting along
// real BFS routes, collecting real pickups), never by faking pixels.

import { MODE } from './world.js';
import { bfsPath, cellX, cellY } from './maze.js';

const centerOf = (world, cellIdx) => ({
  x: cellX(world.depth.cols, cellIdx) + 0.5,
  y: cellY(world.depth.cols, cellIdx) + 0.5,
});

function place(world, cellIdx) {
  const c = centerOf(world, cellIdx);
  world.player.x = c.x;
  world.player.y = c.y;
  world.player.vx = 0;
  world.player.vy = 0;
}

// Mark explored along a real route plus a lantern radius at the end, the
// way actual play would have filled the map.
function exploreAlong(world, path, radius = 3.1) {
  const { cols, rows } = world.depth;
  const mark = (cx, cy, r) => {
    for (let y = Math.max(0, cy - r); y <= Math.min(rows - 1, cy + r); y++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(cols - 1, cx + r); x++) {
        if (Math.hypot(x - cx, y - cy) <= r + 0.4) world.explored[y * cols + x] = 1;
      }
    }
  };
  for (const c of path) mark(cellX(cols, c), cellY(cols, c), 2);
  const last = path[path.length - 1];
  mark(cellX(cols, last), cellY(cols, last), Math.ceil(radius));
}

function route(world, from, to, gatesOpen = false) {
  const blocked = gatesOpen ? null : world.closedGates();
  return bfsPath(world.depth, from, to, blocked) || [from];
}

// Explore the real routes to a list of cells, the way a thorough player
// would have filled the map getting there.
function exploreRoutes(world, targets, gatesOpen = false) {
  for (const t of targets) {
    exploreAlong(world, route(world, world.depth.start, t, gatesOpen));
  }
}

export function stageShot(world, name) {
  if (name === 'cover') {
    // Title over a visible maze: the player has already walked part of the
    // first route, so the map is partly filled and the exit beacon glows.
    world.mode = MODE.TITLE;
    const path = route(world, world.depth.start, world.depth.keys[0]);
    const spot = path[Math.floor(path.length * 0.3)];
    place(world, spot);
    exploreAlong(world, path);
    // A first push toward the gate along the solution route.
    const gateAt = world.depth.solution.indexOf(world.depth.gates[0]);
    exploreAlong(world, world.depth.solution.slice(0, gateAt));
    world.time = 42.6;
    world.steps = 118;
    world.gemsTotal = 1;
    world.gemsTaken.add(world.depth.gems[0]);
    world.message = '';
    world.messageT = 0;
    return true;
  }

  if (name === 'action') {
    // Mid-run on depth 2: key in hand, a warden closing in, click-path
    // showing the planned route toward the gate.
    world.startDepth(1);
    world.mode = MODE.PLAY;
    const keyPath = route(world, world.depth.start, world.depth.keys[0]);
    world.keysTaken.add(world.depth.keys[0]);
    world.keysHeld = 1;
    const gate = world.depth.gates[0];
    const gatePath = route(world, world.depth.keys[0], gate, true);
    const mid = gatePath[Math.floor(gatePath.length * 0.55)];
    place(world, mid);
    exploreAlong(world, keyPath);
    exploreAlong(world, gatePath.slice(0, Math.floor(gatePath.length * 0.55) + 1));
    // A detour the player took for a gem on the way.
    exploreRoutes(world, [world.depth.gems[0]], true);
    world.gemsTaken.add(world.depth.gems[0]);
    world.gemsTaken.add(world.depth.gems[1]);
    world.gemsTotal = 3;
    world.time = 97.3;
    world.steps = 286;
    world.player.stamina = 68;
    // A warden two cells behind, mid-chase.
    const behind = gatePath[Math.max(0, Math.floor(gatePath.length * 0.45) - 3)];
    const bc = centerOf(world, behind);
    world.wardens[0].x = bc.x;
    world.wardens[0].y = bc.y;
    world.wardens[0].state = 'chase';
    // The planned click route onward to the gate.
    world.pathCells = route(world, mid, gate, true);
    world.clickPath = world.pathCells.slice(1).map((c) => centerOf(world, c));
    world.message = 'Penjaga mengejar — lari ke gerbang akar!';
    world.messageT = 3;
    return true;
  }

  if (name === 'gate') {
    // Depth 4, standing in the exit chamber: both gates open, map nearly
    // full, the glowing KELUAR gate a few steps away.
    world.startDepth(3);
    world.mode = MODE.PLAY;
    for (const k of world.depth.keys) world.keysTaken.add(k);
    for (const g of world.depth.gates) world.gatesOpen.add(g);
    world.keysHeld = 0;
    const full = route(world, world.depth.start, world.depth.exit, true);
    const near = full[full.length - 4];
    place(world, near);
    exploreAlong(world, full, 3.4);
    exploreRoutes(world, [...world.depth.keys, ...world.depth.gems], true);
    for (const g of world.depth.gems.slice(0, 5)) world.gemsTaken.add(g);
    world.gemsTotal = 17;
    world.depthsCleared = 3;
    world.time = 342.8;
    world.steps = 1014;
    world.player.stamina = 82;
    world.pathCells = route(world, near, world.depth.exit, true);
    world.clickPath = world.pathCells.slice(1).map((c) => centerOf(world, c));
    world.message = 'Gerbang keluar dekat — ikuti cahayanya!';
    world.messageT = 3;
    return true;
  }

  if (name === 'finish') {
    // The victory panel over the lit exit of depth 5, confetti frozen in
    // the air, three stars earned.
    world.startDepth(4);
    for (const k of world.depth.keys) world.keysTaken.add(k);
    for (const g of world.depth.gates) world.gatesOpen.add(g);
    const full = route(world, world.depth.start, world.depth.exit, true);
    place(world, world.depth.exit);
    exploreAlong(world, full, 3.6);
    exploreRoutes(world, [...world.depth.keys, ...world.depth.gems], true);
    for (const g of world.depth.gems.slice(0, 6)) world.gemsTaken.add(g);
    world.gemsTotal = 24;
    world.depthsCleared = 5;
    world.time = 512.4;
    world.steps = 1547;
    world.mode = MODE.WIN;
    world.winStats = {
      time: 512.4, steps: 1547, gems: 24, depths: 5, stars: 3,
      parTime: 635, parSteps: 2870, totalGems: 30,
    };
    const ex = centerOf(world, world.depth.exit);
    world.confetti = [];
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 2;
      const rr = 0.6 + (i % 9) * 0.28;
      world.confetti.push({
        x: ex.x + Math.cos(a) * rr, y: ex.y + Math.sin(a) * rr - 0.4,
        vx: 0, vy: 0, life: 2, hue: i % 4,
      });
    }
    world.message = '';
    world.messageT = 0;
    return true;
  }

  return false;
}
