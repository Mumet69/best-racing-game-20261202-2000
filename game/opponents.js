// opponents.js — the AI field: follow the racing line, brake for corners,
// and rubber-band gently so the race stays close for all three laps.

import { pointAtDistance, headingAtDistance, bendAhead } from './track.js';

export const OPPONENTS = [
  { name: 'VEGA', color: '#e33f2f', accent: '#ffd23f', number: 7 },
  { name: 'NOVA', color: '#2f7fe3', accent: '#ffffff', number: 12 },
  { name: 'ORIN', color: '#22b573', accent: '#0d3b2e', number: 23 },
  { name: 'LYRA', color: '#8e44ad', accent: '#ffd23f', number: 44 },
];

// Corner speed from how much the road bends ahead: a hairpin wants ~170,
// a gentle sweeper lets the car keep ~520. Units are world units per second.
export function cornerTargetSpeed(track, s) {
  const bend = Math.abs(bendAhead(track, s, 420));
  const tightness = Math.min(1, bend / 1.15);
  return 640 - tightness * tightness * 430;
}

// One AI step: pick a point up the road, steer toward it, and choose a speed
// that fits the corner ahead. `playerProgress` and `myProgress` drive the
// rubber band: trailing cars get a small boost, leading cars ease off.
export function stepOpponent(ai, track, dt, playerProgress, myProgress) {
  const lookAhead = 130 + Math.abs(ai.speed) * 0.42;
  const target = pointAtDistance(track, ai.s + lookAhead);
  const targetHeading = Math.atan2(target[1] - ai.y, target[0] - ai.x);
  let steerError = targetHeading - ai.heading;
  while (steerError > Math.PI) steerError -= 2 * Math.PI;
  while (steerError < -Math.PI) steerError += 2 * Math.PI;

  // Aim slightly inside the corner: hug the apex when the road bends.
  const bend = bendAhead(track, ai.s, 300);
  const steer = Math.max(-1, Math.min(1, steerError * 2.4 + bend * 0.12));

  let targetSpeed = cornerTargetSpeed(track, ai.s);
  const gap = playerProgress - myProgress; // positive when the AI trails
  if (gap > 250) targetSpeed *= 1.09;
  else if (gap < -250) targetSpeed *= 0.94;
  if (ai.offTrack) targetSpeed *= 0.6;

  const speedError = targetSpeed - ai.speed;
  const throttle = speedError > 0 ? Math.min(1, speedError / 220) : Math.max(-1, speedError / 300);
  return { throttle, steer };
}

export function headingAlongTrack(track, s) {
  return headingAtDistance(track, s);
}
