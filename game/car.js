// car.js — arcade car physics and the top-down car drawing.
//
// One model serves the player and the AI: a point with a heading and a speed,
// steering that bites less as speed rises, a drift state when the rear steps
// out, and a heavy penalty for leaving the asphalt.

import { TRACK_WIDTH, nearestSampleNear, lateralOffset } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

export const TOP_SPEED = 640; // world units per second
export const KMH_PER_UNIT = 0.52; // display scale: top speed reads ~333 km/h

export function makeCar(opts) {
  return {
    name: opts.name,
    color: opts.color,
    accent: opts.accent,
    number: opts.number,
    isPlayer: !!opts.isPlayer,
    x: opts.x,
    y: opts.y,
    heading: opts.heading,
    speed: 0,
    // Race progress: distance along the centreline this lap, and lap number.
    // sampleIndex is the centreline sample the car is tracking, so progress
    // advances continuously instead of jumping to a parallel stretch.
    s: opts.s || 0,
    sampleIndex: opts.sampleIndex ?? 0,
    lap: 1,
    passedHalf: false,
    finished: false,
    finishTime: null,
    lapTimes: [],
    lapStartTime: 0,
    bestLap: null,
    offTrack: false,
    drifting: false,
    steerVisual: 0,
    // AI only
    aiTargetSpeed: 0,
    aiSteer: 0,
  };
}

export function speedKmh(car) {
  return Math.round(Math.abs(car.speed) * KMH_PER_UNIT);
}

// One physics step. `drive` is { throttle: -1..1, steer: -1..1 }.
// Returns an event bag the race loop uses for skid marks, dust and sound.
export function stepCarPhysics(car, drive, dt, track) {
  const events = { skid: false, dust: false };
  const idx = nearestSampleNear(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = idx;
  const lat = lateralOffset(track, idx, car.x, car.y);
  const onTrack = Math.abs(lat) < TRACK_WIDTH / 2 + 6;
  car.offTrack = !onTrack;

  const speedAbs = Math.abs(car.speed);
  const grip = onTrack ? 1 : 0.55;
  const topSpeed = onTrack ? TOP_SPEED : TOP_SPEED * 0.5;

  // Longitudinal: throttle accelerates, brake/reverse, drag always pulls back.
  if (drive.throttle > 0) {
    car.speed += 560 * drive.throttle * dt * (car.speed < 0 ? 1.6 : 1);
  } else if (drive.throttle < 0) {
    if (car.speed > 12) car.speed += 980 * drive.throttle * dt;
    else car.speed += 300 * drive.throttle * dt;
  }
  const drag = 0.28 + 0.0011 * speedAbs;
  car.speed -= car.speed * drag * dt;
  if (car.speed > topSpeed) car.speed = topSpeed;
  if (car.speed < -150) car.speed = -150;
  if (!onTrack && car.speed > TOP_SPEED * 0.5) {
    car.speed -= (car.speed - TOP_SPEED * 0.5) * 2.2 * dt;
  }

  // Steering: full lock at low speed, much less at full speed.
  const steerAuthority = 2.9 / (1 + speedAbs / 260);
  const steer = drive.steer * steerAuthority * grip;
  const driftThreshold = 0.62;
  const hardSteer = Math.abs(drive.steer) > driftThreshold && speedAbs > 300;
  car.drifting = hardSteer && onTrack;
  if (car.drifting) {
    // The rear steps out: extra yaw, extra drag, skid marks behind.
    car.heading += steer * dt * 1.35;
    car.speed -= car.speed * 0.55 * dt;
    events.skid = true;
  } else {
    car.heading += steer * dt * (car.speed >= 0 ? 1 : -1);
  }
  car.steerVisual += (drive.steer - car.steerVisual) * Math.min(1, dt * 10);

  const forward = car.drifting ? 0.94 : 1;
  const vx = Math.cos(car.heading) * car.speed * forward;
  const vy = Math.sin(car.heading) * car.speed * forward;
  // Drift slides the car sideways a touch.
  const slide = car.drifting ? car.speed * 0.22 * Math.sign(drive.steer || 1) : 0;
  car.x += (vx - Math.sin(car.heading) * slide) * dt;
  car.y += (vy + Math.cos(car.heading) * slide) * dt;

  if (!onTrack && speedAbs > 60) events.dust = true;
  return events;
}

// Advance a car's lap/progress bookkeeping from its world position.
// `now` is race time in seconds. Returns 'lap' when a lap completes.
// The halfway flag is set only on a forward crossing of the midpoint: cars
// start just behind the line (s near the loop's end), so a plain "s is past
// halfway" test would arm the flag at the green light and count the start
// straight as a lap.
export function updateCarProgress(car, track, now) {
  const idx = nearestSampleNear(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = idx;
  const s = track.cumulative[idx];
  const prevS = car.s;
  car.s = s;
  // Crossed the start line forward (wrapped from near the end to the start).
  if (prevS > track.length * 0.85 && s < track.length * 0.15 && car.passedHalf) {
    car.lap += 1;
    car.passedHalf = false;
    const lapTime = now - car.lapStartTime;
    car.lapTimes.push(lapTime);
    if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStartTime = now;
    return 'lap';
  }
  if (prevS < track.length * 0.5 && s >= track.length * 0.5) car.passedHalf = true;
  return null;
}

export function totalProgress(car, track) {
  return (car.lap - 1) * track.length + car.s;
}

// Draw one car, top-down, pointing along its heading. Distinct silhouettes
// come from body colour, accent stripe and roof number.
export function drawCar(ctx, car, scale) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  roundRect(ctx, -L / 2 + 3, -W / 2 + 4, L, W, 7);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -L / 2, -W / 2, L, W, 7);
  ctx.fill();
  // Nose wedge.
  ctx.fillStyle = car.accent;
  ctx.beginPath();
  ctx.moveTo(L / 2, -W / 2 + 3);
  ctx.lineTo(L / 2 + 6, 0);
  ctx.lineTo(L / 2, W / 2 - 3);
  ctx.closePath();
  ctx.fill();
  // Cockpit + roof.
  ctx.fillStyle = 'rgba(12, 18, 28, 0.92)';
  roundRect(ctx, -6, -W / 2 + 5, 16, W - 10, 4);
  ctx.fill();
  // Rear spoiler.
  ctx.fillStyle = car.accent;
  ctx.fillRect(-L / 2 - 2, -W / 2 - 1, 5, W + 2);
  // Centre stripe.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(-L / 2 + 8, -2, L - 18, 4);
  // Roof number.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(11 * scale)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), 2, 0);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
