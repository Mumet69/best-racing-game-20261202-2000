// track.js — the Northlight Circuit: centreline, sampling, off-track tests, drawing.
//
// The track is a closed Catmull-Rom spline through hand-placed control points.
// Everything downstream (physics, AI, laps, minimap) works off the sampled
// centreline: an array of points with a cumulative distance along the loop.

export const TRACK_WIDTH = 124;
export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1700;

// Control points, clockwise from the start/finish straight along the bottom.
// The loop has a long start straight, a tight hairpin at the east end,
// S-curves up the east side, a fast top straight, a left hairpin, and
// S-curves back down the west side. Neighbouring arms stay well apart so
// the road never runs parallel to itself closer than its own width.
const CONTROL_POINTS = [
  [900, 1440], [1500, 1440], [2000, 1430], [2300, 1360],
  [2460, 1200], [2400, 980], [2180, 840], [2030, 680],
  [2210, 500], [1960, 360], [1500, 320], [1000, 330],
  [700, 420], [540, 640], [680, 880], [540, 1100],
  [700, 1300], [760, 1420],
];

const SAMPLES_PER_SEGMENT = 42;

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleCentreline() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      points.push(catmullRomPoint(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  return points;
}

export function buildTrack() {
  const points = sampleCentreline();
  const count = points.length;
  const cumulative = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const a = points[i];
    const b = points[(i + 1) % count];
    cumulative[i + 1] = cumulative[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cumulative[count];
  // Heading (tangent angle) at each sample, smoothed over neighbours.
  const headings = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = points[(i - 2 + count) % count];
    const b = points[(i + 2) % count];
    headings[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
  // Curvature ahead of each sample: the heading change over the next stretch.
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    let d = headings[(i + 14) % count] - headings[i];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curvature[i] = d;
  }
  return { points, count, cumulative, length, headings, curvature };
}

// Distance along the loop for a world position: index of the nearest sample.
export function nearestSampleIndex(track, x, y) {
  let best = 0;
  let bestDist = Infinity;
  const { points, count } = track;
  for (let i = 0; i < count; i++) {
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

// Nearest sample near a previous index (windowed search). A car moves only a
// few samples per frame, so this keeps its progress continuous: the global
// search can jump to a parallel stretch of road where the loop runs close
// to itself (the start/finish merge) and invent a lap.
export function nearestSampleNear(track, x, y, prevIndex, radius = 20) {
  const { points, count } = track;
  let best = prevIndex;
  let bestDist = Infinity;
  for (let k = -radius; k <= radius; k++) {
    const i = (prevIndex + k + count) % count;
    const dx = points[i][0] - x;
    const dy = points[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

// Signed lateral offset from the centreline at a sample: + is left of travel.
export function lateralOffset(track, index, x, y) {
  const p = track.points[index];
  const h = track.headings[index];
  const dx = x - p[0];
  const dy = y - p[1];
  return -Math.sin(h) * dx + Math.cos(h) * dy;
}

export function distanceAlong(track, index) {
  return track.cumulative[index];
}

export function pointAtDistance(track, s) {
  const { length, cumulative, points, count } = track;
  let d = ((s % length) + length) % length;
  let lo = 0;
  let hi = count;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] <= d) lo = mid;
    else hi = mid;
  }
  const i = lo;
  const j = (i + 1) % count;
  const seg = cumulative[i + 1] - cumulative[i] || 1;
  const t = (d - cumulative[i]) / seg;
  return [
    points[i][0] + (points[j][0] - points[i][0]) * t,
    points[i][1] + (points[j][1] - points[i][1]) * t,
  ];
}

export function headingAtDistance(track, s) {
  const { length, cumulative, headings, count } = track;
  let d = ((s % length) + length) % length;
  let lo = 0;
  let hi = count;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] <= d) lo = mid;
    else hi = mid;
  }
  return headings[lo];
}

// How much the road bends over the stretch ahead of distance s (radians).
export function bendAhead(track, s, lookAhead) {
  const idx = sampleIndexAtDistance(track, s);
  const steps = Math.max(1, Math.round(lookAhead / 40));
  const i2 = (idx + steps) % track.count;
  let d = track.headings[i2] - track.headings[idx];
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function sampleIndexAtDistance(track, s) {
  const { length, cumulative, count } = track;
  let d = ((s % length) + length) % length;
  let lo = 0;
  let hi = count;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] <= d) lo = mid;
    else hi = mid;
  }
  return lo;
}

// Start line position: the first control point sits on the long straight.
export const START_POINT = CONTROL_POINTS[0];
export const START_HEADING = 0; // east, along the bottom straight

// Fixed scenic patches (elevation-coloured runoff): [x, y, rx, ry, shade].
// Drawn as soft grass tints so the infield reads as varied terrain.
export const TERRAIN_PATCHES = [
  [1300, 850, 420, 300, 'rgba(46, 110, 58, 0.55)'],
  [1300, 850, 260, 180, 'rgba(38, 96, 50, 0.55)'],
  [2050, 1150, 180, 130, 'rgba(120, 104, 52, 0.45)'],
  [900, 700, 200, 140, 'rgba(52, 118, 62, 0.5)'],
  [1500, 1250, 300, 120, 'rgba(44, 104, 56, 0.5)'],
  [600, 1150, 130, 110, 'rgba(120, 104, 52, 0.4)'],
  [2250, 650, 130, 110, 'rgba(52, 118, 62, 0.5)'],
];

// Sand traps outside the two hairpins.
export const SAND_TRAPS = [
  [2520, 1100, 90, 70],
  [470, 640, 90, 70],
  [2130, 620, 80, 60],
];
