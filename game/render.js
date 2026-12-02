// render.js — everything the eye sees: the world, the camera, skid marks,
// dust, speed lines, and the minimap. The HUD text itself is DOM (see
// index.html); this file draws the canvas layer underneath it.

import {
  TRACK_WIDTH, WORLD_WIDTH, WORLD_HEIGHT,
  TERRAIN_PATCHES, SAND_TRAPS, START_POINT,
} from './track.js';
import { drawCar } from './car.js';

export function makeCamera() {
  return { x: 0, y: 0, scale: 1, mode: 'follow' };
}

// Follow the player with a little look-ahead; `overview` frames the whole
// circuit for the cover screenshot.
export function updateCamera(camera, player, viewWidth, viewHeight, overview) {
  if (overview) {
    const scale = Math.min(viewWidth / (WORLD_WIDTH + 80), viewHeight / (WORLD_HEIGHT + 80));
    camera.scale = scale;
    camera.x = WORLD_WIDTH / 2;
    camera.y = WORLD_HEIGHT / 2;
    camera.mode = 'overview';
    return;
  }
  const targetScale = 0.85;
  camera.scale += (targetScale - camera.scale) * 0.08;
  const lookAhead = 90;
  const tx = player.x + Math.cos(player.heading) * lookAhead;
  const ty = player.y + Math.sin(player.heading) * lookAhead;
  camera.x += (tx - camera.x) * 0.12;
  camera.y += (ty - camera.y) * 0.12;
  camera.mode = 'follow';
}

export function applyCameraTransform(ctx, camera, viewWidth, viewHeight) {
  ctx.setTransform(
    camera.scale, 0, 0, camera.scale,
    viewWidth / 2 - camera.x * camera.scale,
    viewHeight / 2 - camera.y * camera.scale,
  );
}

function traceCentreline(ctx, track) {
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function drawWorld(ctx, track, effects, player) {
  // Grass base.
  ctx.fillStyle = '#2e7a3e';
  ctx.fillRect(-400, -400, WORLD_WIDTH + 800, WORLD_HEIGHT + 800);
  // Elevation-coloured runoff patches and sand traps.
  for (const [x, y, rx, ry, shade] of TERRAIN_PATCHES) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const [x, y, rx, ry] of SAND_TRAPS) {
    ctx.fillStyle = '#cbb26a';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160, 130, 70, 0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Track bed: a darker shoulder, then asphalt, then a centre dashed line.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#5d5d5d';
  ctx.lineWidth = TRACK_WIDTH + 22;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  // Kerbs: red/white dashes along both edges.
  drawKerbs(ctx, track);
  // Centre dashes.
  traceCentreline(ctx, track);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  drawStartLine(ctx, track);
  drawSkidMarks(ctx, effects);
  drawParticles(ctx, effects);
}

function drawKerbs(ctx, track) {
  const half = TRACK_WIDTH / 2 + 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < track.count; i++) {
      const p = track.points[i];
      const h = track.headings[i];
      const x = p[0] - Math.sin(h) * half * side;
      const y = p[1] + Math.cos(h) * half * side;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = '#d23b2e';
    ctx.lineWidth = 9;
    ctx.setLineDash([30, 30]);
    ctx.stroke();
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineDashOffset = 30;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
  }
}

// Chequered start/finish line across the track at the start point.
function drawStartLine(ctx, track) {
  const p = START_POINT;
  const h = track.headings[0];
  const half = TRACK_WIDTH / 2;
  const cols = 8;
  const rows = 2;
  const cellW = (half * 2) / cols;
  const cellH = 11;
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(h);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-half + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function drawSkidMarks(ctx, effects) {
  ctx.strokeStyle = 'rgba(15, 15, 15, 0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const mark of effects.skids) {
    ctx.globalAlpha = Math.max(0, mark.life);
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, effects) {
  for (const p of effects.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 0.6);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function makeEffects() {
  return { skids: [], particles: [] };
}

export function addSkidMark(effects, car) {
  const rearX = car.x - Math.cos(car.heading) * 20;
  const rearY = car.y - Math.sin(car.heading) * 20;
  const px = -Math.sin(car.heading);
  const py = Math.cos(car.heading);
  for (const side of [-1, 1]) {
    const x = rearX + px * 9 * side;
    const y = rearY + py * 9 * side;
    effects.skids.push({ x1: x, y1: y, x2: x, y2: y, life: 1 });
    const mark = effects.skids[effects.skids.length - 1];
    mark.x2 = x - Math.cos(car.heading) * car.speed * 0.016;
    mark.y2 = y - Math.sin(car.heading) * car.speed * 0.016;
  }
  if (effects.skids.length > 500) effects.skids.splice(0, effects.skids.length - 500);
}

export function addDustPuff(effects, car) {
  effects.particles.push({
    x: car.x - Math.cos(car.heading) * 18 + (Math.random() - 0.5) * 20,
    y: car.y - Math.sin(car.heading) * 18 + (Math.random() - 0.5) * 20,
    size: 5 + Math.random() * 7,
    life: 1,
    color: '#b8a06a',
  });
  if (effects.particles.length > 240) effects.particles.splice(0, effects.particles.length - 240);
}

export function stepEffects(effects, dt) {
  for (const mark of effects.skids) mark.life -= dt * 0.12;
  effects.skids = effects.skids.filter((m) => m.life > 0);
  for (const p of effects.particles) {
    p.life -= dt * 1.4;
    p.size += dt * 14;
  }
  effects.particles = effects.particles.filter((p) => p.life > 0);
}

// Speed lines at the screen edges when the player is flat out.
export function drawSpeedLines(ctx, player, viewWidth, viewHeight) {
  const speedRatio = Math.min(1, Math.abs(player.speed) / 640);
  if (speedRatio < 0.72) return;
  const alpha = (speedRatio - 0.72) / 0.28;
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * alpha})`;
  ctx.lineWidth = 2;
  const n = 10;
  for (let i = 0; i < n; i++) {
    const edge = i % 4;
    const t = ((i * 97 + performance.now() * 0.05) % 100) / 100;
    let x1;
    let y1;
    let x2;
    let y2;
    if (edge === 0) { x1 = t * viewWidth; y1 = 0; x2 = x1; y2 = 46; }
    else if (edge === 1) { x1 = t * viewWidth; y1 = viewHeight; x2 = x1; y2 = viewHeight - 46; }
    else if (edge === 2) { x1 = 0; y1 = t * viewHeight; x2 = 46; y2 = y1; }
    else { x1 = viewWidth; y1 = t * viewHeight; x2 = viewWidth - 46; y2 = y1; }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCars(ctx, cars) {
  // Back cars first so the leader overlaps where they bunch up.
  const sorted = cars.slice().sort((a, b) => (a.y - b.y));
  for (const car of sorted) drawCar(ctx, car, 1);
}

// Minimap: the whole circuit small, with a dot per car.
export function drawMinimap(canvas, track, cars) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(10, 16, 12, 0.72)';
  ctx.fillRect(0, 0, w, h);
  const scale = Math.min((w - 16) / WORLD_WIDTH, (h - 16) / WORLD_HEIGHT);
  const ox = (w - WORLD_WIDTH * scale) / 2;
  const oy = (h - WORLD_HEIGHT * scale) / 2;
  ctx.beginPath();
  track.points.forEach((p, i) => {
    const x = ox + p[0] * scale;
    const y = oy + p[1] * scale;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.isPlayer ? '#ffd23f' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}
