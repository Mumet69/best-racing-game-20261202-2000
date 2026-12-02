// main.js — Aurora Grand Prix bootstrap: the game loop, the HUD, the menu
// and pause wiring, and the deterministic screenshot states (?shot=cover,
// ?shot=action, ?shot=countdown, ?shot=results) the maker uses for shots.
//
// Default load (no query) is the normal playable game: menu, click START,
// countdown lights, three laps, results.

import { buildTrack } from './track.js';
import { stepCarPhysics, speedKmh, totalProgress } from './car.js';
import { stepOpponent } from './opponents.js';
import {
  createRace, startCountdown, startRace, stepRaceClock,
  racePosition, currentLapTime, formatLapTime, ordinal,
  resultsRows, TOTAL_LAPS, COUNTDOWN_SECONDS, PHASES,
} from './race.js';
import {
  makeCamera, updateCamera, applyCameraTransform, drawWorld,
  drawCars, drawMinimap, drawSpeedLines, makeEffects,
  addSkidMark, addDustPuff, stepEffects,
} from './render.js';
import { makeAudio, startAudio, updateAudio, stopAudio } from './audio.js';
import { makeInput, attachInput, driveFromInput } from './input.js';
import { pointAtDistance, headingAtDistance, sampleIndexAtDistance } from './track.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const minimapCanvas = document.getElementById('minimap');

const track = buildTrack();
const race = createRace(track);
const camera = makeCamera();
const effects = makeEffects();
const audio = makeAudio();
const input = makeInput();

const el = (id) => document.getElementById(id);
const hud = el('hud');
const menuOverlay = el('menu-overlay');
const pauseOverlay = el('pause-overlay');
const resultsOverlay = el('results-overlay');
const countdownEl = el('countdown-lights');
const lapFlashEl = el('lap-flash');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
let overviewCamera = false;
let frozen = false;

function showOverlay(which) {
  menuOverlay.classList.toggle('hidden', which !== 'menu');
  pauseOverlay.classList.toggle('hidden', which !== 'pause');
  resultsOverlay.classList.toggle('hidden', which !== 'results');
  hud.classList.toggle('hidden', which === 'menu');
}

function placeCarOnTrack(car, s, lateral, speed) {
  const p = pointAtDistance(track, s);
  const h = headingAtDistance(track, s);
  car.x = p[0] - Math.sin(h) * lateral;
  car.y = p[1] + Math.cos(h) * lateral;
  car.heading = h;
  car.s = ((s % track.length) + track.length) % track.length;
  car.sampleIndex = sampleIndexAtDistance(track, car.s);
  car.speed = speed;
}

// Deterministic staged states for the maker's screenshots. Nothing here
// runs in the normal game; each state is frozen so a shot is reproducible.
function applyShotMode(mode) {
  const L = track.length;
  const player = race.player;
  if (mode === 'cover') {
    // Mid-race, lap 2, whole circuit in frame, field spread around it.
    race.phase = PHASES.RACING;
    race.time = 103.500;
    player.lap = 2;
    player.lapStartTime = 55.269;
    player.lapTimes = [55.269];
    player.bestLap = 54.102;
    player.passedHalf = false;
    placeCarOnTrack(player, L * 0.35, 0, 600);
    placeCarOnTrack(race.cars[1], L * 0.35 + 420, -30, 590);
    placeCarOnTrack(race.cars[2], L * 0.35 + 160, 28, 595);
    placeCarOnTrack(race.cars[3], L * 0.35 - 260, -25, 585);
    placeCarOnTrack(race.cars[4], L * 0.35 - 560, 30, 580);
    for (const car of race.cars) car.lap = 2;
    race.positions = race.cars.slice().sort((a, b) => totalProgress(b, track) - totalProgress(a, track));
    overviewCamera = true;
    frozen = true;
    showOverlay(null);
  } else if (mode === 'action') {
    // Close chase view, lap 2, rivals right beside the player.
    race.phase = PHASES.RACING;
    race.time = 128.400;
    player.lap = 2;
    player.lapStartTime = 72.100;
    player.lapTimes = [56.300];
    player.bestLap = 54.102;
    placeCarOnTrack(player, L * 0.55, 10, 550);
    placeCarOnTrack(race.cars[1], L * 0.55 + 70, -38, 545);
    placeCarOnTrack(race.cars[2], L * 0.55 - 90, 36, 555);
    placeCarOnTrack(race.cars[3], L * 0.55 + 300, 0, 540);
    placeCarOnTrack(race.cars[4], L * 0.55 - 320, -20, 535);
    for (const car of race.cars) car.lap = 2;
    race.positions = race.cars.slice().sort((a, b) => totalProgress(b, track) - totalProgress(a, track));
    frozen = true;
    showOverlay(null);
  } else if (mode === 'countdown') {
    race.phase = PHASES.COUNTDOWN;
    race.countdownLeft = 1.0;
    race.countdownShown = 1.0;
    countdownEl.classList.remove('hidden');
    frozen = true;
    showOverlay(null);
  } else if (mode === 'results') {
    race.phase = PHASES.FINISHED;
    race.time = 167.312;
    player.lap = 3;
    player.finished = true;
    player.finishTime = 167.312;
    player.lapTimes = [55.269, 54.102, 57.941];
    player.bestLap = 54.102;
    player.lapStartTime = 109.371; // so the HUD shows the last lap, 0:57.941
    const ai = race.cars.slice(1);
    ai[0].finished = true; ai[0].finishTime = 169.402; ai[0].bestLap = 55.410; ai[0].lap = 3;
    ai[1].finished = true; ai[1].finishTime = 171.208; ai[1].bestLap = 55.980; ai[1].lap = 3;
    ai[2].finished = false; ai[2].bestLap = 56.340; ai[2].lap = 3;
    ai[3].finished = false; ai[3].bestLap = 57.020; ai[3].lap = 3;
    race.positions = race.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return totalProgress(b, track) - totalProgress(a, track);
    });
    placeCarOnTrack(player, L * 0.02, 0, 0);
    placeCarOnTrack(ai[0], L * 0.02 - 120, -30, 0);
    placeCarOnTrack(ai[1], L * 0.02 - 260, 30, 0);
    placeCarOnTrack(ai[2], L * 0.02 - 420, -25, 0);
    placeCarOnTrack(ai[3], L * 0.02 - 600, 25, 0);
    showResults();
    frozen = true;
  }
}

function showResults() {
  el('results-headline').textContent =
    `You finished ${ordinal(racePosition(race, race.player))} — ${formatLapTime(race.time)}`;
  const body = el('results-body');
  body.innerHTML = '';
  for (const row of resultsRows(race)) {
    const tr = document.createElement('tr');
    if (row.isPlayer) tr.className = 'me';
    tr.innerHTML =
      `<td>${ordinal(row.position)}</td>` +
      `<td><span style="color:${row.color}">&#9679;</span> ${row.name}</td>` +
      `<td>${row.bestLap}</td><td>${row.total}</td>`;
    body.appendChild(tr);
  }
  showOverlay('results');
}

function updateHud() {
  const player = race.player;
  el('hud-lap').textContent = `${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`;
  el('hud-pos').textContent = ordinal(racePosition(race, player));
  el('hud-speed-value').textContent = String(speedKmh(player));
  el('hud-laptime').textContent = race.phase === PHASES.RACING
    ? formatLapTime(currentLapTime(race, player))
    : race.phase === PHASES.FINISHED && player.lapTimes.length
      ? formatLapTime(player.lapTimes[player.lapTimes.length - 1])
      : '0:00.000';
  el('hud-best').textContent = formatLapTime(player.bestLap);
  // Position tower.
  const tower = el('hud-tower');
  tower.innerHTML = race.positions.map((car, i) =>
    `<div class="tower-row${car.isPlayer ? ' me' : ''}">` +
    `<span class="tower-pos">P${i + 1}</span><span>${car.name}</span></div>`).join('');
  // Countdown lights: one more red each second, all green at GO.
  if (race.phase === PHASES.COUNTDOWN) {
    countdownEl.classList.remove('hidden');
    const elapsed = COUNTDOWN_SECONDS - race.countdownLeft;
    const lit = Math.min(3, Math.floor(elapsed) + 1);
    [...countdownEl.children].forEach((light, i) => {
      light.classList.toggle('on', i < lit);
      light.classList.remove('go');
    });
  } else if (race.phase === PHASES.RACING && race.time < 0.9) {
    countdownEl.classList.remove('hidden');
    [...countdownEl.children].forEach((light) => {
      light.classList.add('go');
      light.classList.remove('on');
    });
  } else {
    countdownEl.classList.add('hidden');
  }
  // Lap flash.
  if (race.lastLapFlash > 0) {
    lapFlashEl.textContent = `LAP ${Math.min(player.lap, TOTAL_LAPS)}`;
    lapFlashEl.classList.remove('hidden');
  } else {
    lapFlashEl.classList.add('hidden');
  }
  drawMinimap(minimapCanvas, track, race.cars);
}

function togglePause() {
  if (race.phase !== PHASES.RACING && race.phase !== PHASES.COUNTDOWN) return;
  race.paused = !race.paused;
  if (race.paused) {
    showOverlay('pause');
    stopAudio(audio);
  } else {
    showOverlay(null);
    startAudio(audio);
  }
}

function beginRace() {
  startAudio(audio);
  startCountdown(race);
  showOverlay(null);
}

function resetRace() {
  const fresh = createRace(track);
  Object.assign(race, fresh);
  race.paused = false;
  showOverlay('menu');
}

el('start-button').addEventListener('click', beginRace);
el('resume-button').addEventListener('click', togglePause);
el('restart-button').addEventListener('click', () => { resetRace(); beginRace(); });
el('race-again-button').addEventListener('click', () => { resetRace(); beginRace(); });
el('pause-button').addEventListener('click', togglePause);
attachInput(input, togglePause);

let lastTimestamp = 0;
let lapFlashTimer = 0;

function frame(timestamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, Math.max(0, (timestamp - lastTimestamp) / 1000 || 0.016));
  lastTimestamp = timestamp;
  if (frozen) {
    renderFrame();
    updateHud();
    return;
  }
  if (race.paused) return;

  if (race.phase === PHASES.COUNTDOWN) {
    race.countdownLeft -= dt;
    if (race.countdownLeft <= 0) startRace(race);
  }

  if (race.phase === PHASES.RACING) {
    const drive = driveFromInput(input);
    const playerEvents = stepCarPhysics(race.player, drive, dt, track);
    if (playerEvents.skid) addSkidMark(effects, race.player);
    if (playerEvents.dust) addDustPuff(effects, race.player);
    const playerProgress = totalProgress(race.player, track);
    for (const ai of race.cars.slice(1)) {
      if (ai.finished) {
        stepCarPhysics(ai, { throttle: 0.25, steer: 0 }, dt, track);
        continue;
      }
      const aiDrive = stepOpponent(ai, track, dt, playerProgress, totalProgress(ai, track));
      const ev = stepCarPhysics(ai, aiDrive, dt, track);
      if (ev.skid) addSkidMark(effects, ai);
      if (ev.dust) addDustPuff(effects, ai);
    }
    stepRaceClock(race, dt, (car) => {
      if (car.isPlayer && car.lap <= TOTAL_LAPS) {
        lapFlashTimer = 2;
        race.lastLapFlash = 2;
      }
    });
    updateAudio(audio, race.player.speed, race.player.drifting, true);
  } else {
    updateAudio(audio, 0, false, false);
  }

  if (lapFlashTimer > 0) {
    lapFlashTimer -= dt;
    race.lastLapFlash = Math.max(0, lapFlashTimer);
  }
  stepEffects(effects, dt);
  renderFrame();
  updateHud();
  if (race.phase === PHASES.FINISHED && resultsOverlay.classList.contains('hidden')) {
    showResults();
  }
}

function renderFrame() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  updateCamera(camera, race.player, canvas.width, canvas.height, overviewCamera);
  applyCameraTransform(ctx, camera, canvas.width, canvas.height);
  drawWorld(ctx, track, effects, race.player);
  drawCars(ctx, race.cars);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawSpeedLines(ctx, race.player, canvas.width, canvas.height);
}

// Test hook: lets an automated check read the live race state.
window.__aurora = { race, track, phase: () => race.phase };

if (shot) {
  applyShotMode(shot);
} else {
  showOverlay('menu');
}
requestAnimationFrame(frame);
