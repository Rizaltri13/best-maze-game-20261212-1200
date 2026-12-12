// Boot and game loop for Akar Senja: builds the world, wires input and
// sound, advances fixed steps, and draws. Also exposes a small debug
// handle (window.__akar) the local play-tests drive, and honours the
// ?shot= staging used for screenshots.

import { VIEW } from './config.js';
import { createWorld, MODE } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { render, screenToWorld } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) >>> 0;
const shot = params.get('shot');

const world = createWorld(seed);
const audio = createAudio();
let frozen = false;
let frozenT = 12.5;

if (shot && stageShot(world, shot)) {
  frozen = true;
}

const input = createInput(canvas, {
  onAction(action) {
    audio.unlock();
    if (action === 'start') {
      if (world.mode === MODE.TITLE || world.mode === MODE.WIN) {
        world.startRun();
        audio.play('start');
      } else if (world.mode === MODE.HELP) {
        world.mode = MODE.PLAY;
      } else if (world.mode === MODE.PAUSE) {
        world.mode = MODE.PLAY;
      }
    } else if (action === 'flare') {
      world.flare();
    } else if (action === 'pause') {
      if (world.mode === MODE.PLAY) { world.mode = MODE.PAUSE; audio.play('pause'); }
      else if (world.mode === MODE.PAUSE) world.mode = MODE.PLAY;
    } else if (action === 'help') {
      if (world.mode === MODE.PLAY || world.mode === MODE.PAUSE) world.mode = MODE.HELP;
      else if (world.mode === MODE.HELP) world.mode = MODE.PLAY;
    } else if (action === 'restart') {
      if (world.mode !== MODE.TITLE) {
        world.startRun();
        audio.play('start');
      }
    } else if (action === 'mute') {
      audio.toggleMute();
    }
  },
  onClick(sx, sy) {
    audio.unlock();
    if (world.mode === MODE.TITLE || world.mode === MODE.WIN) {
      world.startRun();
      audio.play('start');
      return;
    }
    if (world.mode !== MODE.PLAY) return;
    const w = screenToWorld(world, sx, sy);
    world.clickMove(w.x, w.y);
  },
});

const STEP = 1 / 120;
let acc = 0;
let last = performance.now();
let tNow = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  tNow += dt;

  if (!frozen) {
    world.moveVec.x = input.moveVec.x;
    world.moveVec.y = input.moveVec.y;
    world.sprint = input.sprint;
    acc += dt;
    while (acc >= STEP) {
      world.update(STEP);
      acc -= STEP;
    }
    for (const ev of world.events) audio.play(ev);
    world.events.length = 0;
    if (world.mode === MODE.PLAY) audio.ambient(dt);
  }

  render(ctx, world, frozen ? frozenT : tNow, { muted: audio.muted });
}

requestAnimationFrame(frame);

// Test/debug handle: the headless play-test reads state and drives the
// same public actions a player has. Harmless in normal play.
window.__akar = {
  world,
  audio,
  get mode() { return world.mode; },
  get time() { return world.time; },
  get steps() { return world.steps; },
  get player() { return { x: world.player.x, y: world.player.y }; },
  get depth() { return world.depthIndex; },
  get keysHeld() { return world.keysHeld; },
  get gatesOpen() { return world.gatesOpen.size; },
  get gems() { return world.gemsTotal; },
  get stamina() { return world.player.stamina; },
  get flareT() { return world.flareT; },
  get explored() {
    let n = 0;
    for (const v of world.explored) n += v;
    return n / world.explored.length;
  },
  start() { world.startRun(); },
  setMove(x, y) { world.moveVec.x = x; world.moveVec.y = y; },
  setSprint(v) { world.sprint = !!v; },
  flare() { world.flare(); },
  clickCell(cx, cy) { world.clickMove(cx + 0.5, cy + 0.5); },
  teleport(cx, cy) {
    world.player.x = cx + 0.5;
    world.player.y = cy + 0.5;
    world.player.vx = 0;
    world.player.vy = 0;
  },
  keyCell() {
    const c = world.depth.keys.find((k) => !world.keysTaken.has(k));
    return c === undefined ? null : { x: c % world.depth.cols, y: Math.floor(c / world.depth.cols) };
  },
  gateCell() {
    const c = world.depth.gates.find((g) => !world.gatesOpen.has(g));
    return c === undefined ? null : { x: c % world.depth.cols, y: Math.floor(c / world.depth.cols) };
  },
  exitCell() {
    return { x: world.depth.exit % world.depth.cols, y: Math.floor(world.depth.exit / world.depth.cols) };
  },
  wardenCell() {
    const w = world.wardens[0];
    return w ? { x: w.x, y: w.y, state: w.state } : null;
  },
  step(dt) { world.update(dt); },
  unfreeze() { frozen = false; },
};
