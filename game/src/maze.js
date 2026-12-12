// Maze generation and route-finding for Akar Senja.
//
// A depth is carved with a recursive backtracker over a cell grid, then a
// handful of walls are braided open so the player has real route choices
// instead of one forced corridor. The exit sits at the far end of the
// longest route from the start; keys are placed in dead ends reachable
// without passing a gate; each gate stands on the solution path beyond its
// key. Everything is validated with breadth-first search before the depth
// is handed to the world: start -> key -> gate -> exit must all connect.

import { makeRng } from './random.js';

// Wall bits per cell.
export const W_N = 1, W_E = 2, W_S = 4, W_W = 8;
const DIRS = [
  { dx: 0, dy: -1, bit: W_N, opp: W_S },
  { dx: 1, dy: 0, bit: W_E, opp: W_W },
  { dx: 0, dy: 1, bit: W_S, opp: W_N },
  { dx: -1, dy: 0, bit: W_W, opp: W_E },
];

const idx = (cols, x, y) => y * cols + x;
export const cellX = (cols, i) => i % cols;
export const cellY = (cols, i) => Math.floor(i / cols);

// Breadth-first distances over open passages. `blocked` is an optional Set of
// cell indexes treated as impassable (closed gates). Returns an Int32Array
// with -1 for unreachable cells.
export function bfsDistances(maze, from, blocked = null) {
  const { cols, rows, walls } = maze;
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cellX(cols, cur), cy = cellY(cols, cur);
    for (const d of DIRS) {
      if (walls[cur] & d.bit) continue;
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (dist[ni] !== -1) continue;
      if (blocked && blocked.has(ni)) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

// The shortest cell path from `from` to `to`, or null when there is none.
export function bfsPath(maze, from, to, blocked = null) {
  if (from === to) return [from];
  const { cols, rows, walls } = maze;
  const prev = new Int32Array(cols * rows).fill(-2);
  const queue = [from];
  prev[from] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    if (cur === to) break;
    const cx = cellX(cols, cur), cy = cellY(cols, cur);
    for (const d of DIRS) {
      if (walls[cur] & d.bit) continue;
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (prev[ni] !== -2) continue;
      if (blocked && blocked.has(ni)) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (prev[to] === -2) return null;
  const path = [];
  for (let cur = to; cur !== -1; cur = prev[cur]) path.push(cur);
  return path.reverse();
}

// Is there a clear straight line between two cells (for warden sight)?
export function lineOfSight(maze, ax, ay, bx, by) {
  const { cols, walls } = maze;
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4;
  if (steps === 0) return true;
  let px = ax, py = ay;
  for (let i = 1; i <= steps; i++) {
    const x = ax + ((bx - ax) * i) / steps;
    const y = ay + ((by - ay) * i) / steps;
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx === px && cy === py) continue;
    // Crossing into a new cell: the shared wall must be open.
    const from = idx(cols, px, py);
    if (cx === px + 1 && (walls[from] & W_E)) return false;
    if (cx === px - 1 && (walls[from] & W_W)) return false;
    if (cy === py + 1 && (walls[from] & W_S)) return false;
    if (cy === py - 1 && (walls[from] & W_N)) return false;
    if (cx !== px && cy !== py) return false; // diagonal corner cut
    px = cx; py = cy;
  }
  return true;
}

function carve(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(W_N | W_E | W_S | W_W);
  const seen = new Uint8Array(cols * rows);
  const stack = [0];
  seen[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const cx = cellX(cols, cur), cy = cellY(cols, cur);
    const options = DIRS.filter((d) => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[idx(cols, nx, ny)];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const d = options[rng.int(options.length)];
    const ni = idx(cols, cx + d.dx, cy + d.dy);
    walls[cur] &= ~d.bit;
    walls[ni] &= ~d.opp;
    seen[ni] = 1;
    stack.push(ni);
  }
  return walls;
}

// Open a few extra walls so the labyrinth braids: loops mean a wrong turn
// can be recovered and a warden can be dodged, at the cost of certainty.
function braid(cols, rows, walls, rng, count) {
  let opened = 0;
  for (let tries = 0; tries < count * 12 && opened < count; tries++) {
    const x = rng.int(cols), y = rng.int(rows);
    const d = DIRS[rng.int(4)];
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    const a = idx(cols, x, y), b = idx(cols, nx, ny);
    if (!(walls[a] & d.bit)) continue;
    walls[a] &= ~d.bit;
    walls[b] &= ~d.opp;
    opened++;
  }
}

function degree(walls, i) {
  const w = walls[i];
  return 4 - (((w & 1) ? 1 : 0) + ((w & 2) ? 1 : 0) + ((w & 4) ? 1 : 0) + ((w & 8) ? 1 : 0));
}

// Build one depth: maze, start, exit, keys, gates, gems, warden nests.
// Returns null when a candidate layout fails validation (caller retries).
export function generateDepth(spec, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = spec;
  const walls = carve(cols, rows, rng);
  braid(cols, rows, walls, rng, spec.loops);
  const maze = { cols, rows, walls };

  const start = 0;
  const distStart = bfsDistances(maze, start);
  // Exit: the farthest reachable cell from the start (ties broken by rng).
  let exit = start, best = -1;
  for (let i = 0; i < cols * rows; i++) {
    if (distStart[i] > best || (distStart[i] === best && rng.next() < 0.4)) {
      best = distStart[i]; exit = i;
    }
  }
  const solution = bfsPath(maze, start, exit);
  if (!solution || solution.length < 10) return null;
  const onSolution = new Set(solution);

  // Gates stand on the solution path, spaced out, never next to start/exit.
  const gateCells = [];
  const usable = solution.slice(3, solution.length - 2);
  for (let g = 0; g < spec.keys; g++) {
    const at = Math.floor(((g + 1) * usable.length) / (spec.keys + 1));
    const cell = usable[Math.min(at, usable.length - 1)];
    if (!gateCells.includes(cell)) gateCells.push(cell);
  }
  if (gateCells.length !== spec.keys) return null;
  const gateSet = new Set(gateCells);

  // Each key hides in a dead end reachable from the start WITHOUT crossing
  // its gate (earlier gates may be open by then, so key k only has to be
  // reachable with gates k..end closed). Prefer dead ends far from start.
  const keys = [];
  const deadEnds = [];
  for (let i = 0; i < cols * rows; i++) {
    if (i !== start && i !== exit && degree(walls, i) === 1) deadEnds.push(i);
  }
  const sortedDead = deadEnds.sort((a, b) => distStart[b] - distStart[a]);
  for (let k = 0; k < spec.keys; k++) {
    const closed = new Set(gateCells.slice(k));
    const reach = bfsDistances(maze, start, closed);
    const spot = sortedDead.find(
      (c) => reach[c] >= 4 && !keys.includes(c) && !gateSet.has(c) && c !== exit,
    );
    if (spot === undefined) return null;
    keys.push(spot);
  }

  // Gems reward the dead ends the keys did not use, then any far cell.
  const gems = [];
  const gemPool = rng.shuffle(sortedDead.filter((c) => !keys.includes(c)));
  for (const c of gemPool) {
    if (gems.length >= spec.gems) break;
    gems.push(c);
  }
  if (gems.length < spec.gems) {
    const far = [];
    for (let i = 0; i < cols * rows; i++) {
      if (distStart[i] >= 6 && i !== exit && !keys.includes(i) && !gateSet.has(i)) far.push(i);
    }
    for (const c of rng.shuffle(far)) {
      if (gems.length >= spec.gems) break;
      if (!gems.includes(c)) gems.push(c);
    }
  }

  // Warden nests: cells at a healthy distance from the start, spread apart,
  // some on the solution path so the route itself is guarded.
  const nests = [];
  const nestPool = rng.shuffle(
    [...Array(cols * rows).keys()].filter(
      (i) => distStart[i] >= Math.floor(best * 0.35) && i !== exit && !gateSet.has(i) && !keys.includes(i),
    ),
  );
  for (const c of nestPool) {
    if (nests.length >= spec.wardens) break;
    const cx = cellX(cols, c), cy = cellY(cols, c);
    const apart = nests.every((n) => Math.abs(cellX(cols, n) - cx) + Math.abs(cellY(cols, n) - cy) >= 5);
    if (apart) nests.push(c);
  }
  while (nests.length < spec.wardens && nestPool.length > 0) {
    const c = nestPool.pop();
    if (!nests.includes(c)) nests.push(c);
  }

  const depth = {
    cols, rows, walls, start, exit, solution,
    keys, gates: gateCells, gems, nests,
    solutionLen: solution.length,
  };
  return validateDepth(depth) ? depth : null;
}

// The solvability contract, checked with BFS in gate order: key 1 reachable
// with all gates shut, key 2 reachable once gate 1 is open, and so on, and
// the exit reachable once every gate is open. Also: with all gates shut the
// exit must NOT be reachable, or the keys would be decoration.
export function validateDepth(depth) {
  const maze = depth;
  const gates = depth.gates;
  for (let k = 0; k < depth.keys.length; k++) {
    const closed = new Set(gates.slice(k));
    const reach = bfsDistances(maze, depth.start, closed);
    if (reach[depth.keys[k]] < 0) return false;
  }
  const open = bfsDistances(maze, depth.start, null);
  if (open[depth.exit] < 0) return false;
  if (gates.length > 0) {
    const shut = bfsDistances(maze, depth.start, new Set(gates));
    if (shut[depth.exit] >= 0) return false;
  }
  return true;
}

// Generate with retries: a layout that fails validation is discarded and
// the next seed in the stream is tried. Deterministic for a given seed.
export function generateValidated(spec, seed) {
  for (let attempt = 0; attempt < 64; attempt++) {
    const depth = generateDepth(spec, (seed + attempt * 0x9e3779b1) >>> 0);
    if (depth) return depth;
  }
  throw new Error('maze generation failed');
}
