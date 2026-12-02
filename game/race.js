// race.js — the race state machine: menu, countdown, racing, finished.
//
// Owns lap timing, live positions, the countdown lights and the results
// table. The physics and the AI live in car.js / opponents.js; this file
// only decides what phase the race is in and what the HUD should show.

import { makeCar, updateCarProgress, totalProgress } from './car.js';
import { OPPONENTS } from './opponents.js';
import { pointAtDistance, headingAtDistance, sampleIndexAtDistance } from './track.js';

export const TOTAL_LAPS = 3;
export const COUNTDOWN_SECONDS = 3;

export const PHASES = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export function formatLapTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

// Grid a car on the start straight: `slot` 0 is the pole, behind the line.
export function gridPosition(track, slot) {
  const behind = 60 + slot * 70;
  const lateral = slot % 2 === 0 ? -34 : 34;
  const s = track.length - behind;
  const p = pointAtDistance(track, s);
  const h = headingAtDistance(track, s);
  return {
    x: p[0] - Math.sin(h) * lateral,
    y: p[1] + Math.cos(h) * lateral,
    heading: h,
    s,
    sampleIndex: sampleIndexAtDistance(track, s),
  };
}

export function createRace(track) {
  const cars = [];
  const playerGrid = gridPosition(track, 4); // player starts last: fight up
  const player = makeCar({
    name: 'YOU', color: '#ffd23f', accent: '#1c2733', number: 1,
    isPlayer: true, x: playerGrid.x, y: playerGrid.y,
    heading: playerGrid.heading, s: playerGrid.s,
    sampleIndex: playerGrid.sampleIndex,
  });
  cars.push(player);
  OPPONENTS.forEach((def, i) => {
    const g = gridPosition(track, i);
    cars.push(makeCar({
      name: def.name, color: def.color, accent: def.accent, number: def.number,
      x: g.x, y: g.y, heading: g.heading, s: g.s,
      sampleIndex: g.sampleIndex,
    }));
  });
  return {
    track,
    cars,
    player,
    phase: PHASES.MENU,
    time: 0, // race clock, seconds since GO
    countdownLeft: COUNTDOWN_SECONDS,
    countdownShown: COUNTDOWN_SECONDS,
    paused: false,
    raceStartTime: 0,
    // Grid order: the pole car (slot 0) is furthest along the track.
    positions: cars.slice().sort((a, b) => totalProgress(b, track) - totalProgress(a, track)),
    lastLapFlash: 0,
    message: '',
  };
}

export function startCountdown(race) {
  race.phase = PHASES.COUNTDOWN;
  race.countdownLeft = COUNTDOWN_SECONDS;
  race.countdownShown = COUNTDOWN_SECONDS;
  race.time = 0;
  for (const car of race.cars) {
    car.lap = 1;
    car.lapStartTime = 0;
    car.lapTimes = [];
    car.bestLap = null;
    car.finished = false;
    car.finishTime = null;
    car.speed = 0;
    car.passedHalf = false;
  }
}

export function startRace(race) {
  race.phase = PHASES.RACING;
  race.time = 0;
  race.raceStartTime = 0;
  for (const car of race.cars) car.lapStartTime = 0;
}

// Advance the race clock and lap bookkeeping. Called once per frame while
// racing; `onLap` fires with (car, lapNumber) when a car completes a lap.
export function stepRaceClock(race, dt, onLap) {
  if (race.phase !== PHASES.RACING) return;
  race.time += dt;
  for (const car of race.cars) {
    if (car.finished) continue;
    const result = updateCarProgress(car, race.track, race.time);
    if (result === 'lap') {
      if (car.lap > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = race.time;
        if (car.isPlayer) {
          race.phase = PHASES.FINISHED;
          race.message = `Finished ${ordinal(racePosition(race, car))} — ${formatLapTime(race.time)}`;
        }
      } else if (onLap) {
        onLap(car, car.lap);
      }
    }
  }
  // Live positions by total progress; finished cars keep their finish order.
  race.positions = race.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return totalProgress(b, race.track) - totalProgress(a, race.track);
  });
}

export function racePosition(race, car) {
  return race.positions.indexOf(car) + 1;
}

export function currentLapTime(race, car) {
  return race.time - car.lapStartTime;
}

// Results table rows once the race is over (or for the results screenshot):
// position, name, best lap, total / status.
export function resultsRows(race) {
  const rows = race.positions.map((car, i) => {
    const total = car.finished
      ? formatLapTime(car.finishTime)
      : car.isPlayer && race.phase === PHASES.FINISHED
        ? formatLapTime(race.time)
        : `Lap ${car.lap}/${TOTAL_LAPS}`;
    return {
      position: i + 1,
      name: car.name,
      color: car.color,
      bestLap: formatLapTime(car.bestLap),
      total,
      isPlayer: car.isPlayer,
    };
  });
  return rows;
}
