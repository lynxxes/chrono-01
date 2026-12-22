export const AMBIENCE_STATIONS = [
  { id: 'by-the-hearth', code: 'STN 01', name: 'BY THE HEARTH', freq: '88.3', desc: 'Crackling oak fire + 16-bit plucked chords' },
  { id: 'midnight-rain', code: 'STN 02', name: 'MIDNIGHT RAIN', freq: '90.7', desc: 'Stereo rain on glass + distant thunder' },
  { id: 'library-lofi', code: 'STN 03', name: '16-BIT LIBRARY LO-FI', freq: '92.4', desc: 'Detuned Rhodes chords + vinyl + 72 BPM beat' },
  { id: 'pine-ridge-wind', code: 'STN 04', name: 'PINE RIDGE WIND', freq: '94.9', desc: 'Sweeping forest gusts + sparse airy flute' },
  { id: 'orbital-deck-hum', code: 'STN 05', name: 'ORBITAL DECK HUM', freq: '96.8', desc: 'Resonant starship drone + telemetry bleeps' },
  { id: 'cassette-study-tape', code: 'STN 06', name: 'CASSETTE STUDY TAPE', freq: '98.5', desc: 'Warm tape hiss + nostalgic 16-bit arpeggios' },
  { id: 'arcade-rainstorm', code: 'STN 07', name: 'ARCADE RAINSTORM', freq: '100.3', desc: 'Soft rain bed + muted chiptune maj7 pads' },
  { id: 'dawn-cathedral-pads', code: 'STN 08', name: 'DAWN CATHEDRAL PADS', freq: '102.1', desc: 'Evolving harmonic fifths + organ swells' },
  { id: 'late-night-diner', code: 'STN 09', name: 'LATE NIGHT DINER', freq: '103.9', desc: 'Warm room tone + soft lo-fi jazz bass' },
  { id: 'harbor-fog', code: 'STN 10', name: 'HARBOR FOG', freq: '105.4', desc: 'Lapping waves + distant low foghorn' },
  { id: 'dungeon-synth', code: 'STN 11', name: 'DUNGEON SYNTH', freq: '106.7', desc: 'Retro fantasy minor pads + cavernous delay' },
  { id: 'pure-brown-noise', code: 'STN 12', name: 'PURE BROWN NOISE', freq: '107.9', desc: 'Deep warm brown noise for deep work' },
];

// Helper: MIDI note to Hz
function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Helper: Generate quantized 16-bit-ish soft wave-shaper curve for subtle retro grit
function makeBitGritCurve(steps = 36) {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / n - 1;
    const crushed = Math.round(x * steps) / steps;
    curve[i] = Math.tanh(crushed * 1.15);
  }
  return curve;
}

// Helper: Create looping noise buffer (white, pink, brown)
export function createNoiseBuffer(ctx, type = 'pink', seconds = 4) {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    if (type === 'white') {
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
    } else if (type === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.095;
        b6 = white * 0.115926;
      }
    } else {
      // brown noise
      let lastOut = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 2.8;
      }
    }
  }
  return buffer;
}

// Helper: Lightweight stereo delay network for warm ambience space
function createAmbienceDelay(ctx, destination, delayTime = 0.36, feedbackAmt = 0.35, wetAmt = 0.25) {
  const input = ctx.createGain();
  const delay = ctx.createDelay(1.5);
  delay.delayTime.value = delayTime;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1800;

  const feedback = ctx.createGain();
  feedback.gain.value = feedbackAmt;

  const wet = ctx.createGain();
  wet.gain.value = wetAmt;

  input.connect(delay);
  delay.connect(filter);
  filter.connect(feedback);
  feedback.connect(delay);
  filter.connect(wet);
  wet.connect(destination);

  return { input, nodes: [input, delay, filter, feedback, wet] };
}

/**
 * Starts one of the 12 procedural 16-bit ambience stations and returns a clean stop() handle.
 */
export function startAmbienceStation(ctx, destination, stationIndex, noiseBuffers) {
  const station = AMBIENCE_STATIONS[stationIndex] || AMBIENCE_STATIONS[0];
  const nodes = [];
  const sources = [];
  const intervals = [];
  const timeouts = [];
  let stopped = false;

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, ctx.currentTime);
  master.gain.exponentialRampToValueAtTime(1.0, ctx.currentTime + 0.45);
  master.connect(destination);
  nodes.push(master);

  const trackNode = (n) => {
    nodes.push(n);
    return n;
  };
  const trackSource = (s) => {
    sources.push(s);
    return s;
  };
  const trackInterval = (fn, ms) => {
    const id = window.setInterval(() => {
      if (!stopped) fn();
    }, ms);
    intervals.push(id);
    return id;
  };
  const trackTimeout = (fn, ms) => {
    const id = window.setTimeout(() => {
      if (!stopped) fn();
    }, ms);
    timeouts.push(id);
    return id;
  };

  const addLoopingNoise = (type, filterType, freq, q, gainVal) => {
    const src = trackSource(ctx.createBufferSource());
    src.buffer = noiseBuffers[type];
    src.loop = true;
    const filter = trackNode(ctx.createBiquadFilter());
    filter.type = filterType;
    filter.frequency.value = freq;
    if (q) filter.Q.value = q;
    const gain = trackNode(ctx.createGain());
    gain.gain.value = gainVal;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
    return { src, filter, gain };
  };

  const addLfo = (targetParam, rateHz, depth) => {
    const lfo = trackSource(ctx.createOscillator());
    lfo.type = 'sine';
    lfo.frequency.value = rateHz;
    const lfoGain = trackNode(ctx.createGain());
    lfoGain.gain.value = depth;
    lfo.connect(lfoGain);
    lfoGain.connect(targetParam);
    lfo.start();
    return { lfo, lfoGain };
  };

  const playNote = (midi, {
    type = 'triangle',
    attack = 0.04,
    decay = 1.2,
    gainVal = 0.08,
    filterFreq = 1600,
    detune = 0,
    target = master,
    when = ctx.currentTime,
  } = {}) => {
    if (stopped) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToHz(midi), when);
    osc.detune.setValueAtTime(detune, when);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(filterFreq, when);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gainVal, when + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);

    osc.connect(filt);
    filt.connect(env);
    env.connect(target);
    osc.start(when);
    osc.stop(when + attack + decay + 0.06);
  };

  const triggerCrackle = (gainScale = 0.14, freqMin = 1600, freqMax = 4800) => {
    if (stopped) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffers.white;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(freqMin + Math.random() * (freqMax - freqMin), now);
    filt.Q.value = 3.2;

    const env = ctx.createGain();
    const peak = gainScale * (0.4 + Math.random() * 0.8);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.014 + Math.random() * 0.025);

    src.connect(filt);
    filt.connect(env);
    env.connect(master);
    src.start(now, Math.random() * 2.5, 0.06);
  };

  // =========================================================================
  // STATION IMPLEMENTATIONS (ALL 12 COMPLETE)
  // =========================================================================
  switch (station.id) {
    // 01. BY THE HEARTH — Crackling oak fire + warm 16-bit plucked chords
    case 'by-the-hearth': {
      const bed = addLoopingNoise('brown', 'lowpass', 240, 0.8, 0.36);
      addLfo(bed.filter.frequency, 0.22, 70);
      addLoopingNoise('pink', 'bandpass', 620, 1.2, 0.05);

      const delay = createAmbienceDelay(ctx, master, 0.32, 0.28, 0.24);
      delay.nodes.forEach(trackNode);

      // Fire pops and oak crackles
      const schedulePop = () => {
        triggerCrackle(0.24, 1400, 5200);
        if (Math.random() < 0.38) {
          trackTimeout(() => triggerCrackle(0.16, 800, 2400), 35 + Math.random() * 90);
        }
        trackTimeout(schedulePop, 120 + Math.random() * 680);
      };
      trackTimeout(schedulePop, 120);

      // Warm 16-bit acoustic folk progression (Cadd9 -> Am7 -> Fmaj7 -> G6)
      const chords = [
        [48, 55, 60, 62, 64],
        [45, 52, 57, 60, 64],
        [41, 48, 53, 57, 60],
        [43, 50, 55, 59, 64],
      ];
      let chordIdx = 0;
      const strumChord = () => {
        const chord = chords[chordIdx % chords.length];
        chordIdx += 1;
        const now = ctx.currentTime;
        chord.forEach((midi, i) => {
          const offset = i * 0.095 + Math.random() * 0.02;
          playNote(midi, {
            type: 'triangle',
            attack: 0.012,
            decay: 2.6,
            gainVal: 0.052,
            filterFreq: 1350,
            when: now + offset,
            target: master,
          });
          playNote(midi + 12, {
            type: 'sine',
            attack: 0.01,
            decay: 1.5,
            gainVal: 0.018,
            filterFreq: 1800,
            when: now + offset,
            target: delay.input,
          });
        });
      };
      strumChord();
      trackInterval(strumChord, 4400);
      break;
    }

    // 02. MIDNIGHT RAIN — Stereo rain on glass + distant thunder rolls
    case 'midnight-rain': {
      const rainMain = addLoopingNoise('pink', 'bandpass', 1500, 0.55, 0.28);
      addLfo(rainMain.filter.frequency, 0.08, 360);
      const rainRoof = addLoopingNoise('brown', 'lowpass', 340, 0.7, 0.25);
      addLfo(rainRoof.gain.gain, 0.06, 0.05);
      addLoopingNoise('white', 'highpass', 4200, 0.7, 0.045);

      // Occasional raindrop pings on glass
      trackInterval(() => {
        if (Math.random() < 0.65) {
          playNote(76 + Math.floor(Math.random() * 14), {
            type: 'sine',
            attack: 0.004,
            decay: 0.14,
            gainVal: 0.012 + Math.random() * 0.012,
            filterFreq: 3200,
          });
        }
      }, 420);

      // Distant thunder rolls
      const triggerThunder = () => {
        if (stopped) return;
        const now = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffers.brown;
        const filt = ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(140, now);
        filt.frequency.exponentialRampToValueAtTime(52, now + 4.8);

        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.45, now + 0.65);
        env.gain.linearRampToValueAtTime(0.28, now + 1.8);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 5.2);

        src.connect(filt);
        filt.connect(env);
        env.connect(master);
        src.start(now, 0, 5.4);

        trackTimeout(triggerThunder, 9000 + Math.random() * 11000);
      };
      trackTimeout(triggerThunder, 2600);
      break;
    }

    // 03. 16-BIT LIBRARY LO-FI — Detuned Rhodes chords, vinyl crackle, 72 BPM beat
    case 'library-lofi': {
      const shaper = trackNode(ctx.createWaveShaper());
      shaper.curve = makeBitGritCurve(40);
      const busFilt = trackNode(ctx.createBiquadFilter());
      busFilt.type = 'lowpass';
      busFilt.frequency.value = 2100;
      shaper.connect(busFilt);
      busFilt.connect(master);

      addLoopingNoise('pink', 'bandpass', 2400, 0.9, 0.025);
      trackInterval(() => {
        if (Math.random() < 0.55) triggerCrackle(0.075, 2200, 6000);
      }, 260);

      const chords = [
        [50, 57, 60, 64, 67], // Dm9
        [43, 53, 59, 62, 64], // G13
        [48, 55, 59, 62, 64], // Cmaj9
        [45, 52, 55, 59, 60], // Am9
      ];
      let step = 0;
      const stepMs = (60 / 72 / 2) * 1000; // 8th notes at 72 BPM (~416ms)

      const tickSeq = () => {
        const now = ctx.currentTime;
        const barStep = step % 8;
        const chordIdx = Math.floor(step / 8) % chords.length;

        // Play warm detuned Rhodes chord on downbeat
        if (barStep === 0) {
          chords[chordIdx].forEach((midi) => {
            playNote(midi, {
              type: 'triangle',
              attack: 0.04,
              decay: 3.1,
              gainVal: 0.038,
              filterFreq: 1400,
              detune: (Math.random() - 0.5) * 10,
              target: shaper,
              when: now,
            });
          });
        }

        // Dusty soft kick on 0 and 5
        if (barStep === 0 || barStep === 5) {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(110, now);
          osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.24, now);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
          osc.connect(env);
          env.connect(busFilt);
          osc.start(now);
          osc.stop(now + 0.2);
        }

        // Soft brushed snare on 2 and 6
        if (barStep === 2 || barStep === 6) {
          const src = ctx.createBufferSource();
          src.buffer = noiseBuffers.pink;
          const filt = ctx.createBiquadFilter();
          filt.type = 'bandpass';
          filt.frequency.value = 1400;
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.085, now);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
          src.connect(filt);
          filt.connect(env);
          env.connect(busFilt);
          src.start(now, Math.random(), 0.12);
        }

        // Quiet dusty closed hat on off-beats
        if (barStep % 2 === 1) {
          const src = ctx.createBufferSource();
          src.buffer = noiseBuffers.white;
          const filt = ctx.createBiquadFilter();
          filt.type = 'highpass';
          filt.frequency.value = 5500;
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.022, now);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
          src.connect(filt);
          filt.connect(env);
          env.connect(busFilt);
          src.start(now, Math.random(), 0.05);
        }

        step += 1;
      };

      tickSeq();
      trackInterval(tickSeq, stepMs);
      break;
    }

    // 04. PINE RIDGE WIND — Sweeping bandpass wind gusts + sparse airy flute/pad tones
    case 'pine-ridge-wind': {
      const windLow = addLoopingNoise('pink', 'bandpass', 420, 2.2, 0.26);
      addLfo(windLow.filter.frequency, 0.09, 210);
      addLfo(windLow.gain.gain, 0.07, 0.09);

      const windHigh = addLoopingNoise('pink', 'bandpass', 1100, 3.8, 0.1);
      addLfo(windHigh.filter.frequency, 0.13, 420);

      const delay = createAmbienceDelay(ctx, master, 0.48, 0.42, 0.34);
      delay.nodes.forEach(trackNode);

      const pentatonic = [62, 64, 67, 69, 71, 74, 76, 79];
      const playFlute = () => {
        const midi = pentatonic[Math.floor(Math.random() * pentatonic.length)];
        playNote(midi, {
          type: 'sine',
          attack: 0.9,
          decay: 3.4,
          gainVal: 0.042,
          filterFreq: 1900,
          target: delay.input,
        });
        playNote(midi - 12, {
          type: 'triangle',
          attack: 1.1,
          decay: 3.8,
          gainVal: 0.025,
          filterFreq: 900,
          target: master,
        });
        trackTimeout(playFlute, 3400 + Math.random() * 4400);
      };
      trackTimeout(playFlute, 900);
      break;
    }

    // 05. ORBITAL DECK HUM — Deep starship engine drone + subtle periodic telemetry bleeps
    case 'orbital-deck-hum': {
      const rumble = addLoopingNoise('brown', 'lowpass', 150, 1.4, 0.42);
      addLfo(rumble.filter.frequency, 0.05, 35);

      const drone1 = trackSource(ctx.createOscillator());
      drone1.type = 'sawtooth';
      drone1.frequency.value = 55;
      const drone2 = trackSource(ctx.createOscillator());
      drone2.type = 'triangle';
      drone2.frequency.value = 82.41;

      const droneFilt = trackNode(ctx.createBiquadFilter());
      droneFilt.type = 'lowpass';
      droneFilt.frequency.value = 170;
      droneFilt.Q.value = 3.2;
      addLfo(droneFilt.frequency, 0.06, 48);

      const droneGain = trackNode(ctx.createGain());
      droneGain.gain.value = 0.13;
      drone1.connect(droneFilt);
      drone2.connect(droneFilt);
      droneFilt.connect(droneGain);
      droneGain.connect(master);
      drone1.start();
      drone2.start();

      const delay = createAmbienceDelay(ctx, master, 0.28, 0.36, 0.28);
      delay.nodes.forEach(trackNode);

      // Periodic calm orbital telemetry bleeps
      const bleepNotes = [76, 81, 83, 88, 91];
      const scheduleBleep = () => {
        const count = Math.random() < 0.5 ? 2 : 3;
        const now = ctx.currentTime;
        for (let i = 0; i < count; i += 1) {
          const midi = bleepNotes[Math.floor(Math.random() * bleepNotes.length)];
          playNote(midi, {
            type: 'sine',
            attack: 0.008,
            decay: 0.16,
            gainVal: 0.024,
            filterFreq: 2600,
            when: now + i * 0.14,
            target: delay.input,
          });
        }
        trackTimeout(scheduleBleep, 4200 + Math.random() * 5800);
      };
      trackTimeout(scheduleBleep, 1400);
      break;
    }

    // 06. CASSETTE STUDY TAPE — Analog tape hiss + nostalgic slow 16-bit arpeggio progression
    case 'cassette-study-tape': {
      addLoopingNoise('white', 'bandpass', 3200, 0.7, 0.032);
      addLoopingNoise('brown', 'lowpass', 180, 0.8, 0.1);

      const tapeFilter = trackNode(ctx.createBiquadFilter());
      tapeFilter.type = 'lowpass';
      tapeFilter.frequency.value = 1650;
      tapeFilter.connect(master);

      const delay = createAmbienceDelay(ctx, tapeFilter, 0.42, 0.34, 0.32);
      delay.nodes.forEach(trackNode);

      const progressions = [
        [60, 64, 67, 71, 74, 71, 67, 64],
        [57, 60, 64, 67, 72, 67, 64, 60],
        [53, 57, 60, 64, 69, 64, 60, 57],
        [55, 59, 62, 67, 71, 67, 62, 59],
      ];
      let arpStep = 0;
      const runArp = () => {
        const bar = Math.floor(arpStep / 8) % progressions.length;
        const note = progressions[bar][arpStep % 8];
        const wobble = Math.sin(arpStep * 0.4) * 9;
        playNote(note, {
          type: 'square',
          attack: 0.025,
          decay: 0.78,
          gainVal: 0.026,
          filterFreq: 1200,
          detune: wobble,
          target: delay.input,
        });
        if (arpStep % 8 === 0) {
          playNote(note - 12, {
            type: 'triangle',
            attack: 0.08,
            decay: 3.6,
            gainVal: 0.065,
            filterFreq: 750,
            target: tapeFilter,
          });
        }
        arpStep += 1;
      };
      runArp();
      trackInterval(runArp, 520);
      break;
    }

    // 07. ARCADE RAINSTORM — Soft rain bed + muted retro chiptune major-7th ambient pads
    case 'arcade-rainstorm': {
      const rain = addLoopingNoise('pink', 'bandpass', 1650, 0.6, 0.21);
      addLfo(rain.filter.frequency, 0.09, 280);

      const shaper = trackNode(ctx.createWaveShaper());
      shaper.curve = makeBitGritCurve(24);
      const chipFilt = trackNode(ctx.createBiquadFilter());
      chipFilt.type = 'lowpass';
      chipFilt.frequency.value = 1150;
      shaper.connect(chipFilt);
      chipFilt.connect(master);

      const delay = createAmbienceDelay(ctx, chipFilt, 0.38, 0.35, 0.28);
      delay.nodes.forEach(trackNode);

      const padChords = [
        [53, 57, 60, 64], // Fmaj7
        [52, 55, 59, 62], // Em7
        [50, 53, 57, 60], // Dm7
        [48, 52, 55, 59], // Cmaj7
      ];
      let idx = 0;
      const playPad = () => {
        const chord = padChords[idx % padChords.length];
        idx += 1;
        chord.forEach((midi, i) => {
          playNote(midi, {
            type: i % 2 === 0 ? 'square' : 'triangle',
            attack: 0.85,
            decay: 4.5,
            gainVal: i % 2 === 0 ? 0.017 : 0.032,
            filterFreq: 1050,
            detune: (i - 1.5) * 6,
            target: shaper,
          });
        });
        playNote(chord[3] + 12, {
          type: 'square',
          attack: 0.03,
          decay: 0.9,
          gainVal: 0.014,
          filterFreq: 1300,
          target: delay.input,
        });
      };
      playPad();
      trackInterval(playPad, 4800);
      break;
    }

    // 08. DAWN CATHEDRAL PADS — Lush harmonic fifths & warm resonant organ swells
    case 'dawn-cathedral-pads': {
      const delay = createAmbienceDelay(ctx, master, 0.62, 0.52, 0.42);
      delay.nodes.forEach(trackNode);

      const chords = [
        [48, 55, 60, 67, 72], // C5
        [45, 52, 57, 64, 69], // A5
        [41, 48, 53, 60, 65], // F5
        [43, 50, 55, 62, 67], // G5
      ];
      let idx = 0;
      const playOrganSwell = () => {
        const chord = chords[idx % chords.length];
        idx += 1;
        chord.forEach((midi, i) => {
          playNote(midi, {
            type: i < 2 ? 'triangle' : 'sine',
            attack: 2.2,
            decay: 5.8,
            gainVal: i < 2 ? 0.045 : 0.026,
            filterFreq: 1400,
            detune: (i - 2) * 4,
            target: i % 2 === 0 ? master : delay.input,
          });
        });
      };
      playOrganSwell();
      trackInterval(playOrganSwell, 6200);
      break;
    }

    // 09. LATE NIGHT DINER — Warm brown-noise room tone + ultra-soft lo-fi jazz bassline pulses
    case 'late-night-diner': {
      const room = addLoopingNoise('brown', 'lowpass', 280, 0.7, 0.3);
      addLfo(room.filter.frequency, 0.14, 45);
      addLoopingNoise('pink', 'bandpass', 950, 1.1, 0.038);

      // Soft walking bassline in F major / D minor
      const bassWalk = [41, 45, 48, 46, 45, 43, 41, 40, 38, 41, 45, 43, 43, 45, 46, 48];
      const compChords = [
        [57, 60, 64],
        [55, 58, 62],
        [53, 57, 60],
        [52, 55, 58],
      ];
      let beat = 0;
      const stepJazz = () => {
        const midi = bassWalk[beat % bassWalk.length];
        playNote(midi, {
          type: 'triangle',
          attack: 0.02,
          decay: 0.62,
          gainVal: 0.11,
          filterFreq: 380,
          target: master,
        });
        if (beat % 4 === 0) {
          const chord = compChords[Math.floor(beat / 4) % compChords.length];
          chord.forEach((cMidi) => {
            playNote(cMidi, {
              type: 'sine',
              attack: 0.05,
              decay: 2.0,
              gainVal: 0.022,
              filterFreq: 950,
              target: master,
            });
          });
        }
        beat += 1;
      };
      stepJazz();
      trackInterval(stepJazz, 780);
      break;
    }

    // 10. HARBOR FOG — Gentle lapping water waves + rare distant low foghorn
    case 'harbor-fog': {
      const waves = addLoopingNoise('pink', 'lowpass', 520, 0.9, 0.24);
      addLfo(waves.filter.frequency, 0.11, 260);
      addLfo(waves.gain.gain, 0.11, 0.11);

      const deepWater = addLoopingNoise('brown', 'lowpass', 180, 0.8, 0.22);
      addLfo(deepWater.gain.gain, 0.07, 0.06);

      const delay = createAmbienceDelay(ctx, master, 0.55, 0.45, 0.35);
      delay.nodes.forEach(trackNode);

      const soundFoghorn = () => {
        if (stopped) return;
        const now = ctx.currentTime;
        [36, 43].forEach((midi, idx) => {
          const osc = ctx.createOscillator();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(midiToHz(midi), now);
          const filt = ctx.createBiquadFilter();
          filt.type = 'lowpass';
          filt.frequency.setValueAtTime(290, now);
          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, now);
          env.gain.linearRampToValueAtTime(idx === 0 ? 0.065 : 0.032, now + 1.1);
          env.gain.linearRampToValueAtTime(idx === 0 ? 0.055 : 0.026, now + 2.8);
          env.gain.exponentialRampToValueAtTime(0.0001, now + 4.8);
          osc.connect(filt);
          filt.connect(env);
          env.connect(delay.input);
          env.connect(master);
          osc.start(now);
          osc.stop(now + 5.0);
        });
        trackTimeout(soundFoghorn, 13000 + Math.random() * 10000);
      };
      trackTimeout(soundFoghorn, 3200);
      break;
    }

    // 11. DUNGEON SYNTH — Atmospheric retro fantasy minor-key synth pads + cavernous delay
    case 'dungeon-synth': {
      const delay = createAmbienceDelay(ctx, master, 0.54, 0.54, 0.45);
      delay.nodes.forEach(trackNode);

      const shaper = trackNode(ctx.createWaveShaper());
      shaper.curve = makeBitGritCurve(32);
      shaper.connect(master);
      shaper.connect(delay.input);

      // D Dorian / Aeolian medieval chords: Dm -> C -> Bb -> A5
      const chords = [
        [50, 57, 62, 65],
        [48, 55, 60, 64],
        [46, 53, 58, 62],
        [45, 52, 57, 64],
      ];
      const harpScale = [62, 64, 65, 69, 72, 74, 76];
      let chordIdx = 0;

      const playDungeonChord = () => {
        const chord = chords[chordIdx % chords.length];
        chordIdx += 1;
        chord.forEach((midi, i) => {
          playNote(midi, {
            type: i === 0 ? 'sawtooth' : 'triangle',
            attack: 1.4,
            decay: 4.8,
            gainVal: i === 0 ? 0.022 : 0.032,
            filterFreq: 860,
            detune: (i - 1.5) * 7,
            target: shaper,
          });
        });
      };
      playDungeonChord();
      trackInterval(playDungeonChord, 5400);

      trackInterval(() => {
        if (Math.random() < 0.72) {
          const midi = harpScale[Math.floor(Math.random() * harpScale.length)];
          playNote(midi, {
            type: 'triangle',
            attack: 0.015,
            decay: 1.8,
            gainVal: 0.03,
            filterFreq: 1600,
            target: delay.input,
          });
        }
      }, 1350);
      break;
    }

    // 12. PURE BROWN NOISE — Clean, warm, deeply filtered brown noise for deep work
    case 'pure-brown-noise':
    default: {
      addLoopingNoise('brown', 'lowpass', 360, 0.65, 0.55);
      addLoopingNoise('brown', 'lowpass', 120, 0.7, 0.35);
      break;
    }
  }

  return () => {
    stopped = true;
    intervals.forEach((id) => window.clearInterval(id));
    timeouts.forEach((id) => window.clearTimeout(id));
    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    } catch {
      // Ignore if context closed
    }
    window.setTimeout(() => {
      sources.forEach((s) => {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // Already stopped
        }
      });
      nodes.forEach((n) => {
        try {
          n.disconnect();
        } catch {
          // Already disconnected
        }
      });
    }, 200);
  };
}
