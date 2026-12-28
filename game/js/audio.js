// All sound is synthesized with WebAudio: granite rumble, stone clacks,
// brush swishes and a soft chime when an end is scored. No audio files.

let audioContext = null;
let masterGain = null;
let rumbleSource = null;
let rumbleGain = null;
let rumbleFilter = null;
let muted = false;

export function ensureAudio() {
  if (audioContext) {
    if (audioContext.state === 'suspended') audioContext.resume();
    return audioContext;
  }
  const Factory = window.AudioContext || window.webkitAudioContext;
  if (!Factory) return null;
  audioContext = new Factory();
  masterGain = audioContext.createGain();
  masterGain.gain.value = muted ? 0 : 0.85;
  masterGain.connect(audioContext.destination);
  startStoneRumble();
  return audioContext;
}

export function setAudioMuted(value) {
  muted = value;
  if (masterGain) masterGain.gain.value = muted ? 0 : 0.85;
}

function noiseBuffer(seconds) {
  const length = Math.floor(audioContext.sampleRate * seconds);
  const buffer = audioContext.createBuffer(1, length, audioContext.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function startStoneRumble() {
  rumbleSource = audioContext.createBufferSource();
  rumbleSource.buffer = noiseBuffer(2);
  rumbleSource.loop = true;
  rumbleFilter = audioContext.createBiquadFilter();
  rumbleFilter.type = 'lowpass';
  rumbleFilter.frequency.value = 220;
  rumbleGain = audioContext.createGain();
  rumbleGain.gain.value = 0;
  rumbleSource.connect(rumbleFilter).connect(rumbleGain).connect(masterGain);
  rumbleSource.start();
}

// Called every frame with the sliding stone's speed (0 when still).
export function setSlideRumble(speed) {
  if (!audioContext || !rumbleGain) return;
  const level = Math.min(0.16, speed / 3200);
  rumbleGain.gain.setTargetAtTime(level, audioContext.currentTime, 0.08);
  rumbleFilter.frequency.setTargetAtTime(160 + speed * 0.7, audioContext.currentTime, 0.08);
}

export function playStoneClack(strength) {
  if (!ensureAudio()) return;
  const now = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1480 + strength * 700, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
  gain.gain.setValueAtTime(0.05 + strength * 0.22, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
  osc.connect(gain).connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.16);
}

export function playSweepSwish() {
  if (!ensureAudio()) return;
  const now = audioContext.currentTime;
  const source = audioContext.createBufferSource();
  source.buffer = noiseBuffer(0.22);
  const filter = audioContext.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.linearRampToValueAtTime(1900, now + 0.18);
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.07, now + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  source.connect(filter).connect(gain).connect(masterGain);
  source.start(now);
}

export function playReleaseWhoosh() {
  if (!ensureAudio()) return;
  const now = audioContext.currentTime;
  const source = audioContext.createBufferSource();
  source.buffer = noiseBuffer(0.4);
  const filter = audioContext.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(500, now);
  filter.frequency.exponentialRampToValueAtTime(140, now + 0.38);
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
  source.connect(filter).connect(gain).connect(masterGain);
  source.start(now);
}

export function playScoreChime(big) {
  if (!ensureAudio()) return;
  const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25];
  notes.forEach((frequency, index) => {
    const start = audioContext.currentTime + index * 0.13;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
    osc.connect(gain).connect(masterGain);
    osc.start(start);
    osc.stop(start + 0.6);
  });
}

export function playUiClick() {
  if (!ensureAudio()) return;
  const now = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.type = 'sine';
  osc.frequency.value = 740;
  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
  osc.connect(gain).connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.1);
}
