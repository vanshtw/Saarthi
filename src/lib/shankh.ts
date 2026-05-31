/**
 * Shankh dhwani — synthesized conch shell call.
 *
 * Built with Web Audio API: a small stack of sine harmonics over the
 * fundamental, a band-passed noise layer for the "breath of the
 * conch", a lowpass that slowly opens (mimicking the resonant body
 * blooming as the breath builds), and a subtle vibrato + pitch drop
 * over the duration (the player running low on breath).
 *
 * No assets — pure synthesis, ~150 lines, ~3.5 seconds end-to-end.
 * The fundamental sits at D3 (146 Hz) which is in the ballpark for a
 * mid-sized shankh; tweak via opts.fundamental for a smaller (higher)
 * or larger (lower) shell.
 *
 * Returns a controller you can stop early — useful when the welcome
 * cinematic gets skipped before the conch finishes.
 */

export interface ShankhOptions {
  /** Fundamental frequency in Hz. Default 146 (D3). */
  fundamental?: number;
  /** Total duration in seconds. Default 3.5. */
  duration?: number;
  /** Peak volume (0–1). Default 0.55. */
  volume?: number;
}

export interface ShankhController {
  /** Cuts the sound short (fast fade). Idempotent. */
  stop: () => void;
  /** Resolves when playback naturally finishes (or after stop()). */
  done: Promise<void>;
}

export function playShankh(opts: ShankhOptions = {}): ShankhController {
  const noop: ShankhController = {
    stop: () => {},
    done: Promise.resolve(),
  };

  if (typeof window === "undefined") return noop;

  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return noop;

  const ctx = new AudioCtx();
  // Some webviews start the context suspended until a user gesture.
  // Resume eagerly; if it fails, we still try to play (silent worst case).
  void ctx.resume().catch(() => {});

  const f = opts.fundamental ?? 146;
  const duration = opts.duration ?? 3.5;
  const volume = opts.volume ?? 0.55;
  const now = ctx.currentTime;
  const stopAt = now + duration;

  // ── Master gain with attack / sustain / release ─────────────────
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(volume, now + 0.5); // slow swell
  master.gain.setValueAtTime(volume, stopAt - 0.8);
  master.gain.exponentialRampToValueAtTime(0.0001, stopAt);
  master.connect(ctx.destination);

  // ── Resonant lowpass that sweeps open ───────────────────────────
  // Mimics the body of the conch blooming as breath fills it.
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(380, now);
  lowpass.frequency.linearRampToValueAtTime(2400, now + 0.9);
  lowpass.frequency.linearRampToValueAtTime(1500, stopAt);
  lowpass.Q.value = 2.2;
  lowpass.connect(master);

  // ── Pitch vibrato LFO (~4.5 Hz, ±3 Hz) ──────────────────────────
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 4.5;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 3;
  lfo.connect(lfoGain);
  lfo.start(now);
  lfo.stop(stopAt + 0.1);

  // ── Harmonic stack ──────────────────────────────────────────────
  // Real shankh has very strong 2nd + 3rd harmonics, weaker higher ones.
  const harmonics: Array<{
    mult: number;
    gain: number;
    type: OscillatorType;
  }> = [
    { mult: 1, gain: 0.95, type: "sine" },
    { mult: 2, gain: 0.55, type: "sine" },
    { mult: 3, gain: 0.32, type: "sine" },
    { mult: 4, gain: 0.18, type: "sine" },
    { mult: 5, gain: 0.1, type: "triangle" },
    { mult: 6, gain: 0.06, type: "triangle" },
  ];

  const oscs: OscillatorNode[] = [];
  for (const h of harmonics) {
    const osc = ctx.createOscillator();
    osc.type = h.type;
    osc.frequency.setValueAtTime(f * h.mult, now);
    // Tiny pitch drop over the duration — breath running out.
    osc.frequency.linearRampToValueAtTime(f * h.mult * 0.985, stopAt);
    // LFO modulates each oscillator's frequency.
    lfoGain.connect(osc.frequency);

    const g = ctx.createGain();
    g.gain.value = h.gain;
    osc.connect(g);
    g.connect(lowpass);

    osc.start(now);
    osc.stop(stopAt + 0.1);
    oscs.push(osc);
  }

  // ── Breath layer (band-passed white noise) ──────────────────────
  const noiseLen = Math.ceil(ctx.sampleRate * duration);
  const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseLen; i++) {
    data[i] = (Math.random() * 2 - 1) * 0.3;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuf;

  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.value = 1100;
  noiseFilter.Q.value = 1.6;

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, now);
  noiseGain.gain.linearRampToValueAtTime(0.08, now + 0.35); // breath rises
  noiseGain.gain.linearRampToValueAtTime(0.035, now + 1.6); // settles
  noiseGain.gain.linearRampToValueAtTime(0.0001, stopAt);

  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(master);
  noise.start(now);
  noise.stop(stopAt + 0.1);

  // ── Controller ──────────────────────────────────────────────────
  let resolveDone: () => void;
  const done = new Promise<void>((res) => {
    resolveDone = res;
  });

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    const t = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    } catch {
      // ignore
    }
    setTimeout(() => {
      try {
        for (const o of oscs) o.stop();
        lfo.stop();
        noise.stop();
      } catch {
        // already stopped
      }
      void ctx.close().catch(() => {});
      resolveDone();
    }, 200);
  };

  // Natural completion timer
  setTimeout(() => {
    if (!stopped) {
      void ctx.close().catch(() => {});
      resolveDone();
    }
  }, duration * 1000 + 250);

  return { stop, done };
}
