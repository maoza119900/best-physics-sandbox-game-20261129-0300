// Procedural sound effects, all synthesized with WebAudio: no audio files ship with
// the game. The context is created on the first user gesture, so autoplay rules never
// block it; every effect is throttled so a collapsing tower does not become noise.
export function createSound() {
  let ctx = null;
  let lastThud = 0;
  let lastCrack = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function noise(dur, gain, lowpass) {
    const audio = ensure();
    if (!audio) return;
    const now = audio.currentTime;
    const len = Math.max(1, Math.floor(audio.sampleRate * dur));
    const buffer = audio.createBuffer(1, len, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = audio.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter).connect(amp).connect(audio.destination);
    src.start(now);
  }

  return {
    /** Wake the audio context from a user gesture. */
    unlock() {
      const audio = ensure();
      if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
    },
    /** A soft wooden thud, louder with the impact speed. */
    thud(speed) {
      const now = performance.now();
      if (now - lastThud < 70) return;
      lastThud = now;
      const v = Math.min(0.25, speed / 900);
      tone(110, 0.12, 'sine', v, 55);
      noise(0.08, v * 0.6, 900);
    },
    /** The crack of a beam snapping. */
    crack() {
      const now = performance.now();
      if (now - lastCrack < 120) return;
      lastCrack = now;
      noise(0.16, 0.3, 2400);
      tone(320, 0.08, 'square', 0.08, 90);
    },
    /** The pop of a blast. */
    blast() {
      noise(0.35, 0.4, 700);
      tone(90, 0.3, 'sine', 0.3, 40);
    },
    /** A bright chime when a challenge completes. */
    chime() {
      tone(660, 0.25, 'sine', 0.18);
      setTimeout(() => tone(880, 0.3, 'sine', 0.18), 90);
      setTimeout(() => tone(1320, 0.4, 'sine', 0.14), 180);
    },
    /** A short click when a tool is picked. */
    click() {
      tone(520, 0.05, 'square', 0.06);
    },
  };
}
