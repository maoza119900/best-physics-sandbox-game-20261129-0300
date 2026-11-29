// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 648 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Verlet gravity, in px/s^2. */
export const GRAVITY = 1500;

/** How many times constraints are relaxed per step. */
export const ITERATIONS = 10;

/** Air drag kept on every particle's velocity each step (1 = none). */
export const DAMPING = 0.999;

/** A part's strain above this breaks its constraint (beams snap, crates hold longer). */
export const BREAK_BEAM = 0.22;
export const BREAK_CRATE = 0.45;

/** The yard's static segments: platforms, the ramp and the crates' perch. */
export const SEGMENTS = [
  // The pit's far platform (bridge target), x 1010..1240 at y 560.
  { x1: 1010, y1: 560, x2: 1240, y2: 560, top: true },
  // The ramp the vehicle launches off, rising to the right.
  { x1: 640, y1: 648, x2: 900, y2: 520, top: true },
  // The perch the three target crates sit on.
  { x1: 150, y1: 300, x2: 330, y2: 300, top: true },
  // Perch posts, so the perch reads as a little stand.
  { x1: 165, y1: 300, x2: 165, y2: 648, top: false },
  { x1: 315, y1: 300, x2: 315, y2: 648, top: false },
];

/** The pit the bridge must cross: open ground between these x values. */
export const PIT = { x1: 880, x2: 1010 };

/** The brass star the player must reach. */
export const STAR = { x: 1120, y: 110, radius: 42 };

/** Where the test ball for "Bridge the Gap" spawns, and the zone it must rest in. */
export const TEST_BALL = { x: 700, y: 460, radius: 16 };
export const FAR_ZONE = { x1: 1030, y1: 500, x2: 1220, y2: 560 };

/** The three target crates on the perch. */
export const TARGET_CRATES = [
  { x: 190, y: 262 },
  { x: 240, y: 262 },
  { x: 290, y: 262 },
];

/** How many player parts the yard allows at once. */
export const PART_BUDGET = 80;

/** Tool ids, in toolbar order. */
export const TOOLS = ['beam', 'plank', 'ball', 'wheel', 'crate', 'rope', 'grab', 'eraser', 'blast', 'wind'];
export const TOOL_LABELS = {
  beam: 'Beam', plank: 'Plank', ball: 'Ball', wheel: 'Wheel', crate: 'Crate',
  rope: 'Rope', grab: 'Grab', eraser: 'Erase', blast: 'Blast', wind: 'Wind',
};
export const TOOL_KEYS = { beam: '1', plank: '2', ball: '3', wheel: '4', crate: '5', rope: '6', grab: '7', eraser: '8', blast: '9', wind: '0' };

export const PALETTE = {
  skyTop: '#2b3a55',
  skyMid: '#7a6a72',
  skyLow: '#d9a05b',
  hills: '#4a4a58',
  mill: '#33333f',
  ground: '#6b4a2f',
  groundTop: '#8a6a45',
  grass: '#7d9b4e',
  pit: '#241a12',
  beam: '#b07a3e',
  beamDark: '#8a5c2a',
  plank: '#c99a55',
  crate: '#a5713a',
  crateDark: '#7d5226',
  rope: '#d8c08a',
  ball: '#e5534b',
  wheel: '#3d3d4a',
  wheelHub: '#c9a227',
  star: '#f2c94c',
  panel: 'rgba(20, 22, 30, 0.82)',
  panelEdge: '#4a5064',
  text: '#f2ede3',
  muted: '#b9b2a4',
  accent: '#f2c94c',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'timberfall-yard.best';
