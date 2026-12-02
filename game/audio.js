// audio.js — synthesised engine and skid sounds. No audio files, no network:
// two detuned oscillators for the engine hum and filtered noise for skids,
// all built with the Web Audio API after the player's first click.

export function makeAudio() {
  return {
    ctx: null,
    engineOscA: null,
    engineOscB: null,
    engineGain: null,
    skidSource: null,
    skidGain: null,
    skidFilter: null,
    enabled: false,
  };
}

// Must be called from a user gesture (the Start click). Safe to call twice.
export function startAudio(audio) {
  if (audio.ctx) {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.ctx = ctx;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineGain.connect(ctx.destination);
    audio.engineOscA = ctx.createOscillator();
    audio.engineOscA.type = 'sawtooth';
    audio.engineOscA.frequency.value = 70;
    audio.engineOscA.connect(audio.engineGain);
    audio.engineOscB = ctx.createOscillator();
    audio.engineOscB.type = 'square';
    audio.engineOscB.frequency.value = 105;
    const oscBGain = ctx.createGain();
    oscBGain.gain.value = 0.4;
    audio.engineOscB.connect(oscBGain);
    oscBGain.connect(audio.engineGain);
    audio.engineOscA.start();
    audio.engineOscB.start();
    // Skid: looped white noise through a band-pass filter.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    audio.skidSource = ctx.createBufferSource();
    audio.skidSource.buffer = buffer;
    audio.skidSource.loop = true;
    audio.skidFilter = ctx.createBiquadFilter();
    audio.skidFilter.type = 'bandpass';
    audio.skidFilter.frequency.value = 900;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidSource.connect(audio.skidFilter);
    audio.skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(ctx.destination);
    audio.skidSource.start();
    audio.enabled = true;
  } catch (err) {
    audio.enabled = false;
  }
}

// Called every frame while racing: engine pitch follows speed, the skid
// channel opens while the player drifts.
export function updateAudio(audio, playerSpeed, drifting, racing) {
  if (!audio.enabled || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  const ratio = Math.min(1, Math.abs(playerSpeed) / 640);
  const targetGain = racing ? 0.05 + ratio * 0.06 : 0;
  audio.engineGain.gain.setTargetAtTime(targetGain, t, 0.08);
  const freq = 62 + ratio * 190 + (drifting ? 24 : 0);
  audio.engineOscA.frequency.setTargetAtTime(freq, t, 0.05);
  audio.engineOscB.frequency.setTargetAtTime(freq * 1.5, t, 0.05);
  const skidTarget = drifting && racing ? 0.12 : 0;
  audio.skidGain.gain.setTargetAtTime(skidTarget, t, 0.05);
}

export function stopAudio(audio) {
  if (!audio.enabled || !audio.ctx) return;
  const t = audio.ctx.currentTime;
  audio.engineGain.gain.setTargetAtTime(0, t, 0.05);
  audio.skidGain.gain.setTargetAtTime(0, t, 0.05);
}
