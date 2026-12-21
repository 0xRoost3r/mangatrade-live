import type { ResolvedFlashSkill } from '../components/GrokBotZapOverlay';

let audioCtx: AudioContext | null = null;
let masterVolume = 0.7;
let unlockBound = false;

/**
 * Optional real SFX files placed in `public/sfx/`.
 * Supported: kirin.mp3, zenitsu.mp3, godspeed.mp3, elthor.mp3, railgun.mp3
 * If a file is missing or fails to load, Web Audio synthesis plays automatically.
 */
const SKILL_LIST: ResolvedFlashSkill[] = [
  'kirin',
  'zenitsu',
  'godspeed',
  'elthor',
  'railgun',
  'redthread',
];
const skillAudioBuffers = new Map<ResolvedFlashSkill, AudioBuffer>();
const skillLoadAttempted = new Set<ResolvedFlashSkill>();
let distortionCurve: Float32Array<ArrayBuffer> | null = null;

export function setMasterVolume(vol: number) {
  masterVolume = Math.max(0, Math.min(1, vol));
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
    }
  }
  if (!unlockBound && typeof window !== 'undefined') {
    unlockBound = true;
    const unlock = () => {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      // Preload optional custom MP3 files once audio context is unlocked
      for (const skill of SKILL_LIST) {
        void loadSkillSample(skill);
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getDistortionCurve(amount = 42): Float32Array<ArrayBuffer> {
  if (distortionCurve) return distortionCurve;
  const samples = 256;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  distortionCurve = curve;
  return curve;
}

async function loadSkillSample(skill: ResolvedFlashSkill) {
  if (skillLoadAttempted.has(skill) || typeof fetch === 'undefined') return;
  skillLoadAttempted.add(skill);

  const ctx = getCtx();
  if (!ctx) return;

  for (const ext of ['mp3', 'wav', 'ogg']) {
    try {
      const res = await fetch(`/sfx/${skill}.${ext}`, { cache: 'force-cache' });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/html')) continue;
      const arrayBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      skillAudioBuffers.set(skill, decoded);
      return;
    } catch {
      // ignore missing/invalid file and try next extension
    }
  }
}

function playSampleBuffer(buffer: AudioBuffer, gainScale = 0.85): boolean {
  const ctx = getCtx();
  if (!ctx || masterVolume <= 0) return false;
  try {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, Math.min(1, masterVolume * gainScale)), ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
    return true;
  } catch {
    return false;
  }
}

function connectWithPan(node: AudioNode, pan = 0, ctx?: AudioContext | null) {
  const c = ctx ?? getCtx();
  if (!c) return;
  if (typeof c.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
    const panner = c.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), c.currentTime);
    node.connect(panner);
    panner.connect(c.destination);
  } else {
    node.connect(c.destination);
  }
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.1,
  delay = 0,
  endFreq?: number,
  pan = 0,
  distort = false
) {
  const ctx = getCtx();
  if (!ctx || masterVolume <= 0) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const v = Math.max(0.001, volume * masterVolume);

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }

  gain.gain.setValueAtTime(0.0008, now);
  gain.gain.exponentialRampToValueAtTime(v, now + Math.min(0.012, duration * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  if (distort) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDistortionCurve(36);
    shaper.oversample = '2x';
    osc.connect(shaper);
    shaper.connect(gain);
  } else {
    osc.connect(gain);
  }

  connectWithPan(gain, pan, ctx);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playFilteredNoise(
  duration: number,
  filterType: BiquadFilterType,
  freq: number,
  q: number,
  volume: number,
  delay = 0,
  crackle = false,
  endFreq?: number,
  pan = 0
) {
  const ctx = getCtx();
  if (!ctx || masterVolume <= 0) return;

  const now = ctx.currentTime + delay;
  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const raw = Math.random() * 2 - 1;
    data[i] = crackle ? raw * (i % 6 < 2 || Math.random() < 0.08 ? 1 : 0.14) : raw;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq > 0) {
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  }
  filter.Q.setValueAtTime(q, now);

  const gain = ctx.createGain();
  const v = Math.max(0.001, volume * masterVolume);
  gain.gain.setValueAtTime(v, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  noise.connect(filter);
  filter.connect(gain);
  connectWithPan(gain, pan, ctx);
  noise.start(now);
}

function playSubImpact(startHz = 125, endHz = 32, duration = 0.48, volume = 0.28, delay = 0) {
  playTone(startHz, duration, 'sine', volume, delay, endHz, 0, false);
  playTone(startHz * 0.9, duration * 0.7, 'triangle', volume * 0.45, delay, endHz, 0, true);
}

export function playOrderOpen() {
  playTone(520, 0.08, 'triangle', 0.09, 0);
  playTone(780, 0.11, 'triangle', 0.09, 0.06);
}

export function playElectricZap() {
  playSubImpact(120, 42, 0.18, 0.14, 0);
  playTone(1700, 0.22, 'sawtooth', 0.11, 0, 160, 0, true);
  playFilteredNoise(0.24, 'bandpass', 3200, 2.2, 0.16, 0, true, 1200);
}

/**
 * Distinct anime sound FX for all 5 lightning skills.
 * Plays real sample from `/sfx/<skill>.(mp3|wav|ogg)` when present,
 * otherwise plays upgraded multi-layer Web Audio synthesis.
 */
export function playSkillFx(skill: ResolvedFlashSkill) {
  if (masterVolume <= 0) return;

  const customSample = skillAudioBuffers.get(skill);
  if (customSample && playSampleBuffer(customSample, 0.9)) {
    return;
  }
  // Kick off background fetch in case a sample was added after page load
  void loadSkillSample(skill);

  switch (skill) {
    case 'kirin':
      // Sasuke Raiton: Kirin — Sky-splitting dragon roar + massive rolling storm thunder
      playSubImpact(130, 28, 0.75, 0.34, 0.04);
      playFilteredNoise(0.7, 'lowpass', 950, 1.1, 0.28, 0, false, 180, -0.2);
      playFilteredNoise(0.42, 'bandpass', 2600, 2.4, 0.18, 0.03, true, 700, 0.25);
      // Dragon shriek descending through clouds
      playTone(1180, 0.34, 'sawtooth', 0.11, 0.02, 165, -0.15, true);
      playTone(860, 0.38, 'sawtooth', 0.09, 0.06, 120, 0.15, true);
      // Rolling echo thunder tail
      playFilteredNoise(0.55, 'lowpass', 380, 0.9, 0.16, 0.28, false, 110, 0.3);
      playFilteredNoise(0.48, 'bandpass', 1800, 2.0, 0.09, 0.24, true, 600, -0.25);
      break;

    case 'zenitsu':
      // Zenitsu Thunderclap & Flash — Razor katana unsheathe -> supersonic golden thunder dash
      // Metallic blade draw ring ("SHING!")
      playTone(3650, 0.16, 'sine', 0.1, 0, 2100, -0.35);
      playTone(5480, 0.12, 'sine', 0.06, 0.005, 3200, 0.35);
      playFilteredNoise(0.11, 'highpass', 4800, 1.6, 0.11, 0, false, 2400, -0.2);
      // Supersonic dash whip + golden lightning crack
      playSubImpact(180, 38, 0.36, 0.3, 0.09);
      playTone(2500, 0.2, 'sawtooth', 0.13, 0.08, 190, 0.3, true);
      playFilteredNoise(0.32, 'bandpass', 3800, 1.9, 0.24, 0.08, true, 800, 0.2);
      // Blade sheath snap / crisp echo crack
      playFilteredNoise(0.18, 'highpass', 2800, 2.2, 0.14, 0.22, true, 1600, -0.15);
      break;

    case 'godspeed':
      // Killua Kanmuru — Cold icy rapid staccato electric arcs zipping left-right
      playTone(2600, 0.065, 'square', 0.08, 0, 820, -0.65, true);
      playTone(3100, 0.065, 'square', 0.08, 0.055, 1180, 0.65, true);
      playTone(3600, 0.08, 'sawtooth', 0.09, 0.11, 560, -0.5, true);
      playTone(2900, 0.09, 'square', 0.08, 0.165, 920, 0.5, true);
      playSubImpact(150, 48, 0.22, 0.18, 0.06);
      playFilteredNoise(0.3, 'bandpass', 4400, 3.2, 0.17, 0.01, true, 1800, -0.2);
      playFilteredNoise(0.24, 'highpass', 5200, 2.6, 0.12, 0.12, true, 2200, 0.35);
      break;

    case 'elthor':
      // Enel El Thor — Colossal heavenly sky-pillar bass slam + divine harmonic judgment
      playSubImpact(105, 26, 0.85, 0.38, 0);
      // Descending divine chord sweep
      playTone(523.25, 0.45, 'triangle', 0.1, 0.02, 261.63, -0.3);
      playTone(783.99, 0.42, 'sine', 0.09, 0.02, 392.0, 0.3);
      playTone(1046.5, 0.36, 'sine', 0.06, 0.03, 523.25, 0);
      // Sky pillar noise burst + electric roar
      playFilteredNoise(0.62, 'lowpass', 720, 1.0, 0.28, 0, false, 150, 0);
      playFilteredNoise(0.42, 'bandpass', 2700, 2.0, 0.18, 0.04, true, 900, -0.15);
      playFilteredNoise(0.5, 'lowpass', 320, 0.8, 0.15, 0.32, false, 95, 0.15);
      break;

    case 'railgun':
      // Misaka Mikoto Railgun — Crisp coin flip ping -> EM charge whine -> Mach-7 plasma cannon
      // Coin flip metallic ping
      playTone(3136, 0.12, 'sine', 0.12, 0, 3090, -0.2);
      playTone(4698, 0.09, 'sine', 0.08, 0.008, 4620, 0.2);
      // Brief EM coil charge rise
      playTone(420, 0.1, 'sawtooth', 0.09, 0.06, 2600, 0, true);
      // Hyper-velocity kinetic plasma blast
      playSubImpact(210, 32, 0.5, 0.36, 0.14);
      playTone(2200, 0.38, 'sawtooth', 0.16, 0.14, 72, 0, true);
      playFilteredNoise(0.4, 'bandpass', 2200, 1.4, 0.24, 0.14, true, 420, 0);
      playFilteredNoise(0.32, 'highpass', 3400, 1.8, 0.12, 0.18, false, 900, 0.1);
      break;

    case 'redthread':
      // Molten Red Thread Close All — 1) Taut hot wire bind -> 2) Electric surge -> 3) Simultaneous detonation
      // Phase 1: Molten steel wire whip & sizzle wrap
      playTone(1950, 0.36, 'triangle', 0.08, 0, 2900, -0.35);
      playTone(2920, 0.32, 'sine', 0.055, 0.05, 1650, 0.35);
      playFilteredNoise(0.45, 'highpass', 4200, 1.5, 0.11, 0.02, false, 2400, 0);
      // Phase 2: High-voltage electric surge racing through the red thread
      playTone(1450, 0.32, 'square', 0.08, 0.56, 3600, -0.45, true);
      playTone(2800, 0.28, 'sawtooth', 0.09, 0.64, 980, 0.45, true);
      playFilteredNoise(0.36, 'bandpass', 3600, 2.5, 0.2, 0.56, true, 1600, 0);
      // Phase 3: Massive molten detonation boom & slag shatter
      playSubImpact(140, 26, 0.72, 0.38, 0.94);
      playTone(920, 0.35, 'sawtooth', 0.14, 0.94, 58, 0, true);
      playFilteredNoise(0.6, 'lowpass', 980, 1.0, 0.3, 0.94, false, 120, 0);
      playFilteredNoise(0.46, 'bandpass', 2500, 1.8, 0.22, 0.96, true, 650, -0.2);
      break;
  }
}

export function playTakeProfit() {
  // Bright major-9th victory chime + sparkle
  playTone(587.33, 0.12, 'triangle', 0.12, 0, undefined, -0.2);
  playTone(880.0, 0.13, 'triangle', 0.12, 0.07, undefined, 0.15);
  playTone(1174.66, 0.16, 'sine', 0.13, 0.14, undefined, -0.1);
  playTone(1479.98, 0.28, 'sine', 0.14, 0.21, undefined, 0.1);
}

export function playStopLoss() {
  playTone(280, 0.14, 'triangle', 0.08, 0, 190);
  playTone(190, 0.22, 'sawtooth', 0.06, 0.1, 125);
}

export function playGiftReceived(points = 1) {
  // Luxury arcade gift fanfare, brighter for larger gifts
  const boost = points >= 20 ? 1.15 : 1.0;
  playTone(659.25 * boost, 0.1, 'sine', 0.11, 0, undefined, -0.15);
  playTone(783.99 * boost, 0.1, 'sine', 0.11, 0.065, undefined, 0.15);
  playTone(1046.5 * boost, 0.14, 'triangle', 0.12, 0.13, undefined, 0);
  if (points >= 5) {
    playTone(1318.51 * boost, 0.22, 'sine', 0.12, 0.195, undefined, 0.2);
  }
}

export function playViewerJoin() {
  // Quiet, crisp welcome pop
  playTone(540, 0.06, 'sine', 0.045, 0, 760);
}
