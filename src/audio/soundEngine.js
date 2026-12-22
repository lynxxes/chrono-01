import { createNoiseBuffer, startAmbienceStation } from './ambienceStations';

class ChronoSoundEngine {
  constructor() {
    this.ctx = null;
    this.foleyBus = null;
    this.tickBus = null;
    this.radioBus = null;
    this.radioAnalyser = null;
    this.noiseBuffers = null;

    this.volumes = { foley: 0.72, ticks: 0.45, radio: 0.55 };
    this.stopRadioFn = null;
    this.activeStationIndex = 0;
    this.radioPlaying = false;

    this.powerHumNodes = null;
    this.powerHumWanted = false;

    this.nixieHumNodes = null;
    this.tickAlternate = false;
    this.bootPlayed = false;
  }

  ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.foleyBus = this.ctx.createGain();
      this.tickBus = this.ctx.createGain();
      this.radioBus = this.ctx.createGain();
      this.radioAnalyser = this.ctx.createAnalyser();
      this.radioAnalyser.fftSize = 128;
      this.radioAnalyser.smoothingTimeConstant = 0.78;

      this.foleyBus.gain.value = this.volumes.foley;
      this.tickBus.gain.value = this.volumes.ticks;
      this.radioBus.gain.value = this.volumes.radio;

      this.foleyBus.connect(this.ctx.destination);
      this.tickBus.connect(this.ctx.destination);
      this.radioBus.connect(this.radioAnalyser);
      this.radioAnalyser.connect(this.ctx.destination);

      this.noiseBuffers = {
        white: createNoiseBuffer(this.ctx, 'white', 3),
        pink: createNoiseBuffer(this.ctx, 'pink', 4),
        brown: createNoiseBuffer(this.ctx, 'brown', 4),
      };
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (this.powerHumWanted && !this.powerHumNodes) {
      this._startPowerHum();
    }

    return this.ctx;
  }

  unlock(bootJingleEnabled = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (bootJingleEnabled && !this.bootPlayed) {
      this.bootPlayed = true;
      this.playBootJingle();
    }
  }

  setVolumes({ foley, ticks, radio }) {
    this.volumes = {
      foley: foley ?? this.volumes.foley,
      ticks: ticks ?? this.volumes.ticks,
      radio: radio ?? this.volumes.radio,
    };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.foleyBus.gain.setTargetAtTime(this.volumes.foley, now, 0.02);
    this.tickBus.gain.setTargetAtTime(this.volumes.ticks, now, 0.02);
    this.radioBus.gain.setTargetAtTime(this.volumes.radio, now, 0.03);
  }

  getRadioAnalyser() {
    return this.radioAnalyser;
  }

  // =========================================================================
  // HARDWARE FOLEY SYNTHESIS
  // =========================================================================
  playKeyPress(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.foley <= 0.001) return;
    const now = ctx.currentTime;

    // Low mechanical body thud
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 145 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 48 : 68, now + (heavy ? 0.055 : 0.038));

    const env = ctx.createGain();
    env.gain.setValueAtTime(heavy ? 0.38 : 0.24, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.065 : 0.045));

    osc.connect(env);
    env.connect(this.foleyBus);
    osc.start(now);
    osc.stop(now + 0.08);

    // Tactile contact click burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffers.white;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(heavy ? 1800 : 2800, now);
    filt.Q.value = 2.4;

    const clickEnv = ctx.createGain();
    clickEnv.gain.setValueAtTime(heavy ? 0.28 : 0.2, now);
    clickEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);

    src.connect(filt);
    filt.connect(clickEnv);
    clickEnv.connect(this.foleyBus);
    src.start(now, Math.random(), 0.03);
  }

  playKeyRelease(heavy = false) {
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.foley <= 0.001) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffers.white;
    const filt = ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.setValueAtTime(heavy ? 2400 : 3400, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(heavy ? 0.12 : 0.08, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);

    src.connect(filt);
    filt.connect(env);
    env.connect(this.foleyBus);
    src.start(now, Math.random(), 0.02);
  }

  playRollerDetent(velocity = 1) {
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.foley <= 0.001) return;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(1.5, Math.max(0.85, 0.92 + Math.abs(velocity) * 0.08));

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920 * pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(280 * pitchBoost, now + 0.014);

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1900 * pitchBoost;
    filt.Q.value = 2.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.16, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    osc.connect(filt);
    filt.connect(env);
    env.connect(this.foleyBus);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  playToggleSwitch(on = true) {
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.foley <= 0.001) return;
    const now = ctx.currentTime;

    // Dual metal toggle snap
    [0, 0.018].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const baseFreq = on ? (idx === 0 ? 1100 : 1850) : (idx === 0 ? 1450 : 880);
      osc.frequency.setValueAtTime(baseFreq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.35, now + offset + 0.018);

      const env = ctx.createGain();
      env.gain.setValueAtTime(idx === 0 ? 0.14 : 0.25, now + offset);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.022);

      osc.connect(env);
      env.connect(this.foleyBus);
      osc.start(now + offset);
      osc.stop(now + offset + 0.026);
    });

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffers.white;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = on ? 4200 : 3000;
    filt.Q.value = 3.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.18, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    src.connect(filt);
    filt.connect(env);
    env.connect(this.foleyBus);
    src.start(now + 0.014, Math.random(), 0.03);
  }

  playMissionStamp() {
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.foley <= 0.001) return;
    const now = ctx.currentTime;

    // Heavy mechanical brass ink-stamp thunk
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(165, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.11);

    const thudEnv = ctx.createGain();
    thudEnv.gain.setValueAtTime(0.52, now);
    thudEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    thud.connect(thudEnv);
    thudEnv.connect(this.foleyBus);
    thud.start(now);
    thud.stop(now + 0.16);

    // Metallic ratchet latch
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffers.white;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 2100;
    filt.Q.value = 2.0;

    const clickEnv = ctx.createGain();
    clickEnv.gain.setValueAtTime(0.32, now);
    clickEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    src.connect(filt);
    filt.connect(clickEnv);
    clickEnv.connect(this.foleyBus);
    src.start(now, Math.random(), 0.06);

    // Crisp confirmation ping
    const ping = ctx.createOscillator();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(1046.5, now + 0.06);
    const pingEnv = ctx.createGain();
    pingEnv.gain.setValueAtTime(0.14, now + 0.06);
    pingEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    ping.connect(pingEnv);
    pingEnv.connect(this.foleyBus);
    ping.start(now + 0.06);
    ping.stop(now + 0.34);
  }

  playBootJingle() {
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.foley <= 0.001) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = idx === notes.length - 1 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, t);

      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 2200;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(idx === notes.length - 1 ? 0.16 : 0.09, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + (idx === notes.length - 1 ? 0.42 : 0.14));

      osc.connect(filt);
      filt.connect(env);
      env.connect(this.foleyBus);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  setPowerHum(enabled) {
    this.powerHumWanted = Boolean(enabled);
    if (!this.ctx) return;
    if (this.powerHumWanted) {
      if (!this.powerHumNodes) this._startPowerHum();
    } else {
      this._stopPowerHum();
    }
  }

  _startPowerHum() {
    if (!this.ctx || this.powerHumNodes) return;
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 60;
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 120;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 160;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.022;
    osc1.connect(filt);
    osc2.connect(filt);
    filt.connect(gain);
    gain.connect(this.foleyBus);
    osc1.start();
    osc2.start();
    this.powerHumNodes = { osc1, osc2, filt, gain };
  }

  _stopPowerHum() {
    if (!this.powerHumNodes) return;
    const { osc1, osc2, filt, gain } = this.powerHumNodes;
    try {
      osc1.stop();
      osc2.stop();
      osc1.disconnect();
      osc2.disconnect();
      filt.disconnect();
      gain.disconnect();
    } catch {
      // Ignore
    }
    this.powerHumNodes = null;
  }

  // =========================================================================
  // 8 CLOCK TICKING PROFILES
  // =========================================================================
  setNixieTickHum(active) {
    if (!this.ctx) return;
    if (active && this.volumes.ticks > 0.001) {
      if (!this.nixieHumNodes) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 60;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = 120;
        filt.Q.value = 2.0;
        const gain = this.ctx.createGain();
        gain.gain.value = 0.055;
        osc.connect(filt);
        filt.connect(gain);
        gain.connect(this.tickBus);
        osc.start();
        this.nixieHumNodes = { osc, filt, gain };
      }
    } else if (this.nixieHumNodes) {
      const { osc, filt, gain } = this.nixieHumNodes;
      try {
        osc.stop();
        osc.disconnect();
        filt.disconnect();
        gain.disconnect();
      } catch {
        // Ignore
      }
      this.nixieHumNodes = null;
    }
  }

  playTick(profile, totalSeconds = 0) {
    if (profile === 'silent' || profile === 'nixie-60hz') return;
    const ctx = this.ensureContext();
    if (!ctx || this.volumes.ticks <= 0.001) return;
    const now = ctx.currentTime;
    this.tickAlternate = !this.tickAlternate;

    switch (profile) {
      case 'mechanical-escapement': {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffers.white;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = this.tickAlternate ? 3600 : 2750;
        filt.Q.value = 5.0;

        const env = ctx.createGain();
        env.gain.setValueAtTime(this.tickAlternate ? 0.3 : 0.23, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);

        src.connect(filt);
        filt.connect(env);
        env.connect(this.tickBus);
        src.start(now, Math.random(), 0.025);
        break;
      }

      case 'split-flap-clack': {
        const isMinuteRoll = totalSeconds % 60 === 0;
        const hits = isMinuteRoll ? [0, 0.032] : [0];
        hits.forEach((offset, idx) => {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffers.pink;
          const filt = ctx.createBiquadFilter();
          filt.type = 'bandpass';
          filt.frequency.value = idx === 0 ? 1150 : 1650;
          filt.Q.value = 1.8;

          const env = ctx.createGain();
          env.gain.setValueAtTime(isMinuteRoll ? 0.34 : 0.16, now + offset);
          env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.032);

          src.connect(filt);
          filt.connect(env);
          env.connect(this.tickBus);
          src.start(now + offset, Math.random(), 0.04);
        });
        break;
      }

      case 'quartz-wall': {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1600, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.008);
        const filt = ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.value = 900;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.18, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.011);
        osc.connect(filt);
        filt.connect(env);
        env.connect(this.tickBus);
        osc.start(now);
        osc.stop(now + 0.015);
        break;
      }

      case 'wooden-metronome': {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        const freq = this.tickAlternate ? 880 : 720;
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.025);
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = freq;
        filt.Q.value = 6.5;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.45, now);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
        osc.connect(filt);
        filt.connect(env);
        env.connect(this.tickBus);
        osc.start(now);
        osc.stop(now + 0.055);
        break;
      }

      case 'soft-heartbeat': {
        [0, 0.16].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 78 : 66, now + offset);
          osc.frequency.exponentialRampToValueAtTime(34, now + offset + 0.12);
          const env = ctx.createGain();
          env.gain.setValueAtTime(idx === 0 ? 0.34 : 0.22, now + offset);
          env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);
          osc.connect(env);
          env.connect(this.tickBus);
          osc.start(now + offset);
          osc.stop(now + offset + 0.16);
        });
        break;
      }

      case 'sonar-interval': {
        if (totalSeconds % 10 !== 0) return;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, now);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.2, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        osc.connect(env);
        env.connect(this.tickBus);
        osc.start(now);
        osc.stop(now + 1.2);
        break;
      }

      default:
        break;
    }
  }

  // =========================================================================
  // 5 PHASE COMPLETION ALERTS
  // =========================================================================
  playCompletionChime(chimeId = 'vintage-desk-bell') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const target = this.foleyBus;

    switch (chimeId) {
      case 'vintage-desk-bell': {
        const partials = [
          { f: 1120, g: 0.28, d: 1.8 },
          { f: 2245, g: 0.16, d: 1.25 },
          { f: 3090, g: 0.1, d: 0.85 },
          { f: 4510, g: 0.06, d: 0.45 },
        ];
        partials.forEach(({ f, g, d }) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now);
          const env = ctx.createGain();
          env.gain.setValueAtTime(g, now);
          env.gain.exponentialRampToValueAtTime(0.0001, now + d);
          osc.connect(env);
          env.connect(target);
          osc.start(now);
          osc.stop(now + d + 0.05);
        });
        break;
      }

      case 'analog-chime': {
        [
          { f: 659.25, t: 0, d: 0.9 },
          { f: 523.25, t: 0.28, d: 1.3 },
        ].forEach(({ f, t, d }) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, now + t);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, now + t);
          env.gain.linearRampToValueAtTime(0.28, now + t + 0.015);
          env.gain.exponentialRampToValueAtTime(0.0001, now + t + d);
          osc.connect(env);
          env.connect(target);
          osc.start(now + t);
          osc.stop(now + t + d + 0.05);
        });
        break;
      }

      case 'victory-16bit': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
        const times = [0, 0.09, 0.18, 0.27, 0.42, 0.54];
        notes.forEach((f, idx) => {
          const t = now + times[idx];
          const osc = ctx.createOscillator();
          osc.type = 'square';
          osc.frequency.setValueAtTime(f, t);
          const filt = ctx.createBiquadFilter();
          filt.type = 'lowpass';
          filt.frequency.value = 2400;
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.14, t);
          env.gain.exponentialRampToValueAtTime(0.0001, t + (idx === notes.length - 1 ? 0.55 : 0.14));
          osc.connect(filt);
          filt.connect(env);
          env.connect(target);
          osc.start(t);
          osc.stop(t + 0.6);
        });
        break;
      }

      case 'woodblock-double': {
        [0, 0.18].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(idx === 0 ? 820 : 1040, now + offset);
          const filt = ctx.createBiquadFilter();
          filt.type = 'bandpass';
          filt.frequency.value = idx === 0 ? 820 : 1040;
          filt.Q.value = 5.5;
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.45, now + offset);
          env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.11);
          osc.connect(filt);
          filt.connect(env);
          env.connect(target);
          osc.start(now + offset);
          osc.stop(now + offset + 0.14);
        });
        break;
      }

      case 'soft-radar-ping':
      default: {
        [0, 0.55].forEach((offset, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1318.5, now + offset);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, now + offset);
          env.gain.linearRampToValueAtTime(idx === 0 ? 0.22 : 0.11, now + offset + 0.015);
          env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 1.1);
          osc.connect(env);
          env.connect(target);
          osc.start(now + offset);
          osc.stop(now + offset + 1.15);
        });
        break;
      }
    }
  }

  // =========================================================================
  // AMBIENCE RADIO CONTROL
  // =========================================================================
  startRadio(stationIndex) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopRadio();
    this.activeStationIndex = stationIndex;
    this.radioPlaying = true;
    this.stopRadioFn = startAmbienceStation(ctx, this.radioBus, stationIndex, this.noiseBuffers);
  }

  stopRadio() {
    this.radioPlaying = false;
    if (this.stopRadioFn) {
      const fn = this.stopRadioFn;
      this.stopRadioFn = null;
      fn();
    }
  }

  syncRadio(enabled, stationIndex) {
    if (!enabled) {
      if (this.radioPlaying) this.stopRadio();
      return;
    }
    if (!this.radioPlaying || this.activeStationIndex !== stationIndex) {
      this.startRadio(stationIndex);
    }
  }
}

export const soundEngine = new ChronoSoundEngine();
