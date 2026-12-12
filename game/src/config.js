// Akar Senja — Labirin Peta Kabut: every tuning number and colour in one place,
// so the other modules read like a story instead of a spreadsheet.

export const VIEW = { w: 1280, h: 720 };
export const HUD_H = 92;                 // top band: big timer, steps, keys
export const MAP_W = 252;                // right column: the PETA minimap panel
export const PLAY_W = VIEW.w - MAP_W;    // the maze gets the rest of the width
export const PLAY_H = VIEW.h - HUD_H;

// Five depths of root labyrinth. Each is wider, has one more gate to unlock,
// more wardens on patrol, and a par time the star rating is measured against.
export const DEPTHS = [
  { cols: 15, rows: 11, keys: 1, gems: 4, wardens: 1, loops: 3,  parTime: 70,  parSteps: 320 },
  { cols: 19, rows: 13, keys: 1, gems: 5, wardens: 2, loops: 5,  parTime: 95,  parSteps: 430 },
  { cols: 23, rows: 15, keys: 2, gems: 6, wardens: 3, loops: 7,  parTime: 125, parSteps: 560 },
  { cols: 27, rows: 17, keys: 2, gems: 7, wardens: 4, loops: 9,  parTime: 155, parSteps: 700 },
  { cols: 31, rows: 19, keys: 2, gems: 8, wardens: 5, loops: 11, parTime: 190, parSteps: 860 },
];
export const DEPTH_COUNT = DEPTHS.length;
export const PAR_TIME = DEPTHS.reduce((s, d) => s + d.parTime, 0);
export const PAR_STEPS = DEPTHS.reduce((s, d) => s + d.parSteps, 0);
export const TOTAL_GEMS = DEPTHS.reduce((s, d) => s + d.gems, 0);

export const PLAYER = {
  radius: 0.30,          // in cell units
  accel: 26,             // cells per second squared
  friction: 9,           // exponential damping per second
  walkSpeed: 3.4,        // cells per second
  sprintSpeed: 5.6,
  staminaMax: 100,
  sprintDrain: 26,       // per second while sprinting
  staminaRegen: 17,      // per second while not sprinting
  flareCost: 35,         // stamina for one lantern flare
  flareTime: 1.6,        // seconds of wide light
  lantern: 3.4,          // light radius in cells
  flareRadius: 6.4,
  memory: 0.45,          // fog alpha over explored-but-dark cells (lower = brighter memory)
  invulnTime: 1.6,       // seconds of safety after a warden touch
  stepLen: 0.42,         // cells of travel per counted step
};

export const WARDEN = {
  radius: 0.32,
  patrolSpeed: 1.35,
  chaseSpeed: 2.9,
  sight: 4.6,            // cells of line-of-sight that trigger a chase
  touchPenalty: 10,      // seconds added to the clock on touch
  knockback: 6.5,        // impulse in cells per second
  repathEvery: 0.45,     // seconds between chase re-paths
};

export const COL = {
  bg: '#07141c',
  floorA: '#12303a',
  floorB: '#0f2933',
  floorEdge: 'rgba(120,200,180,0.10)',
  wall: '#0a222c',
  wallTop: '#1c4a55',
  wallFace: '#123843',
  wallRoot: '#2b5f63',
  wallGlow: 'rgba(90,200,180,0.35)',
  fog: 'rgba(4,12,18,0.94)',
  fogMemory: 'rgba(4,12,18,0.62)',
  lantern: 'rgba(255,196,92,0.20)',
  player: '#ffd98a',
  playerCloak: '#e0643c',
  key: '#ffd24d',
  gate: '#8a5a33',
  gateBar: '#c98d4b',
  gem: '#7fe7d2',
  gemCore: '#eafffb',
  warden: '#ff7a5c',
  wardenEye: '#ffe9a8',
  exit: '#ff9d4d',
  exitCore: '#fff3c4',
  beacon: 'rgba(255,157,77,0.30)',
  hud: '#eaf6f2',
  hudDim: '#9fc4bd',
  hudPanel: 'rgba(6,22,30,0.92)',
  accent: '#ffb347',
  good: '#7fe7a8',
  danger: '#ff8a6b',
  pathDot: 'rgba(255,217,138,0.85)',
  textDark: '#10202a',
};

export const TEXT = {
  title: 'AKAR SENJA',
  subtitle: 'Labirin Peta Kabut',
  start: 'TEKAN ENTER UNTUK MULAI',
  clickStart: 'atau klik di mana saja',
  time: 'WAKTU',
  steps: 'LANGKAH',
  depth: 'KEDALAMAN',
  keys: 'KUNCI',
  gems: 'PERMATA',
  stamina: 'TENAGA',
  map: 'PETA',
  mapHint: 'peta terisi saat kau menjelajah',
  paused: 'JEDA',
  pausedHint: 'P untuk lanjut · R untuk ulang',
  help: 'BANTUAN',
  winTitle: 'GERBANG SENJA TERBUKA!',
  winSub: 'Kau menembus lima kedalaman akar dan pulang membawa peta penuh.',
  again: 'TEKAN ENTER UNTUK MAIN LAGI',
  needKey: 'Gerbang akar terkunci — cari kunci emas!',
  gateOpen: 'Gerbang akar terbuka!',
  keyGot: 'Kunci emas didapat!',
  gemGot: 'Permata rawa +1',
  touched: 'Penjaga menyentuhmu! +10 detik',
  exitNear: 'Gerbang keluar dekat — ikuti cahayanya!',
  depthDone: 'Kedalaman selesai! Turun lebih dalam…',
  finalDepth: 'Kedalaman terakhir — gerbang senja menanti!',
};

export const fmtTime = (t) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  const ss = s.toFixed(1).padStart(4, '0');
  return `${m}:${ss}`;
};
