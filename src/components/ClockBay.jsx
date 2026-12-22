import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';

// ============================================================================
// SHARED DIGIT BITMAPS & SEGMENT MAPS
// ============================================================================
const SEVEN_SEG_MAP = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
};

const MATRIX_5X7 = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['01110', '10001', '00001', '00110', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
};

function formatDigits(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.min(99, Math.floor(safe / 60));
  const secs = safe % 60;
  const mStr = String(mins).padStart(2, '0');
  const sStr = String(secs).padStart(2, '0');
  return [mStr[0], mStr[1], sStr[0], sStr[1]];
}

// ============================================================================
// 1. DIGITAL SPLIT-FLAP
// ============================================================================
function SplitFlapCard({ digit, accent = false }) {
  const prevRef = useRef(digit);
  const [anim, setAnim] = useState({ prev: digit, next: digit, flipping: false, key: 0 });

  useEffect(() => {
    if (digit !== prevRef.current) {
      const prev = prevRef.current;
      prevRef.current = digit;
      setAnim((a) => ({ prev, next: digit, flipping: true, key: a.key + 1 }));
      const t = window.setTimeout(() => {
        setAnim((a) => ({ ...a, prev: digit, flipping: false }));
      }, 340);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [digit]);

  return (
    <div className={`sf-card ${accent ? 'sf-card--accent' : ''}`}>
      <div className="sf-half sf-top">
        <span>{anim.next}</span>
      </div>
      <div className="sf-half sf-bottom">
        <span>{anim.flipping ? anim.prev : anim.next}</span>
      </div>
      {anim.flipping && (
        <div key={`top-${anim.key}`} className="sf-leaf sf-leaf-top">
          <span>{anim.prev}</span>
        </div>
      )}
      {anim.flipping && (
        <div key={`bot-${anim.key}`} className="sf-leaf sf-leaf-bottom">
          <span>{anim.next}</span>
        </div>
      )}
      <div className="sf-hinge" />
      <div className="sf-pin sf-pin-l" />
      <div className="sf-pin sf-pin-r" />
    </div>
  );
}

function SplitFlapClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-splitflap" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="sf-pair">
        <SplitFlapCard digit={digits[0]} />
        <SplitFlapCard digit={digits[1]} />
      </div>
      <div className={`sf-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <div className="sf-pair">
        <SplitFlapCard digit={digits[2]} accent />
        <SplitFlapCard digit={digits[3]} accent />
      </div>
    </div>
  );
}

// ============================================================================
// 2. 7-SEGMENT LED (SHARED GEOMETRY WITH 5. VFD)
// ============================================================================
function SevenSegDigit({ digit, variant = 'led' }) {
  const segs = SEVEN_SEG_MAP[digit] || SEVEN_SEG_MAP['0'];
  const paths = [
    'M 12 6 L 44 6 L 40 12 L 16 12 Z',
    'M 46 8 L 50 12 L 48 41 L 43 45 L 40 40 L 42 13 Z',
    'M 43 49 L 47 53 L 45 82 L 40 86 L 37 80 L 39 53 Z',
    'M 13 82 L 37 82 L 40 88 L 8 88 L 11 82 Z',
    'M 9 53 L 14 49 L 17 53 L 15 80 L 10 85 L 7 81 Z',
    'M 12 12 L 16 8 L 20 13 L 18 40 L 14 45 L 10 41 Z',
    'M 15 44 L 41 44 L 44 47 L 41 50 L 15 50 L 12 47 Z',
  ];

  return (
    <svg className={`seg-digit seg-digit--${variant}`} viewBox="0 0 56 94" aria-hidden="true">
      {paths.map((d, idx) => (
        <path key={idx} d={d} className={segs[idx] ? 'seg-on' : 'seg-off'} />
      ))}
    </svg>
  );
}

function SevenSegmentClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-sevenseg" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <SevenSegDigit digit={digits[0]} variant="led" />
      <SevenSegDigit digit={digits[1]} variant="led" />
      <div className={`seg-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <SevenSegDigit digit={digits[2]} variant="led" />
      <SevenSegDigit digit={digits[3]} variant="led" />
    </div>
  );
}

// ============================================================================
// 3. NIXIE TUBE ARRAY
// ============================================================================
function NixieTube({ digit }) {
  return (
    <div className="nixie-tube">
      <div className="nixie-mesh" />
      <div className="nixie-ghost-stack" aria-hidden="true">
        <span>8</span>
        <span>0</span>
      </div>
      <div className="nixie-digit">{digit}</div>
      <div className="nixie-glass-glint" />
      <div className="nixie-base" />
    </div>
  );
}

function NixieTubeClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-nixie" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <NixieTube digit={digits[0]} />
      <NixieTube digit={digits[1]} />
      <div className={`nixie-sep ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <NixieTube digit={digits[2]} />
      <NixieTube digit={digits[3]} />
    </div>
  );
}

// ============================================================================
// 4. DOT-MATRIX HANDHELD LCD
// ============================================================================
function DotMatrixDigit({ digit }) {
  const rows = MATRIX_5X7[digit] || MATRIX_5X7['0'];
  return (
    <div className="dm-digit">
      {rows.map((row, rIdx) =>
        row.split('').map((cell, cIdx) => (
          <span key={`${rIdx}-${cIdx}`} className={`dm-cell ${cell === '1' ? 'is-on' : 'is-off'}`} />
        ))
      )}
    </div>
  );
}

function DotMatrixClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-dotmatrix" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <DotMatrixDigit digit={digits[0]} />
      <DotMatrixDigit digit={digits[1]} />
      <div className={`dm-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <DotMatrixDigit digit={digits[2]} />
      <DotMatrixDigit digit={digits[3]} />
    </div>
  );
}

// ============================================================================
// 5. VFD VACUUM FLUORESCENT
// ============================================================================
function VfdClock({ digits, isRunning, blinkOn, phaseLabel }) {
  return (
    <div className="clock-vfd" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="vfd-filaments" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="vfd-row">
        <SevenSegDigit digit={digits[0]} variant="vfd" />
        <SevenSegDigit digit={digits[1]} variant="vfd" />
        <div className={`seg-colon vfd-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
          <span />
          <span />
        </div>
        <SevenSegDigit digit={digits[2]} variant="vfd" />
        <SevenSegDigit digit={digits[3]} variant="vfd" />
      </div>
      <div className="vfd-footer">
        <span>VFD-4X7</span>
        <span>{phaseLabel}</span>
        <span>{isRunning ? 'RUN' : 'HLD'}</span>
      </div>
    </div>
  );
}

// ============================================================================
// 6. BRAUN ANALOG SWEEP
// ============================================================================
function BraunAnalogClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const totalSecs = displayMs / 1000;
  const secFloat = totalSecs % 60;
  const minFloat = (totalSecs / 60) % 60;
  const secAngle = secFloat * 6;
  const minAngle = minFloat * 6;

  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clampedProgress);

  return (
    <div className="clock-braun" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <svg className="braun-dial" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="55" className="braun-face" />
        <circle cx="60" cy="60" r="53" className="braun-rim" />
        <circle cx="60" cy="60" r={radius} className="braun-arc-track" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          className="braun-arc-fill"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 60 60)"
        />
        {Array.from({ length: 60 }, (_, i) => {
          const isMajor = i % 5 === 0;
          return (
            <line
              key={i}
              x1="60"
              y1={isMajor ? 9 : 11}
              x2="60"
              y2={isMajor ? 17 : 15}
              transform={`rotate(${i * 6} 60 60)`}
              className={isMajor ? 'braun-tick-major' : 'braun-tick-minor'}
            />
          );
        })}
        <line
          x1="60"
          y1="65"
          x2="60"
          y2="24"
          transform={`rotate(${minAngle} 60 60)`}
          className="braun-hand-min"
        />
        <g transform={`rotate(${secAngle} 60 60)`}>
          <line x1="60" y1="72" x2="60" y2="18" className="braun-hand-sec" />
          <circle cx="60" cy="60" r="3.4" className="braun-cap" />
        </g>
        <rect x="40" y="74" width="40" height="14" rx="2" className="braun-subwin" />
        <text x="60" y="84" textAnchor="middle" className="braun-subtext">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </text>
      </svg>

      <div className="braun-meta">
        <span className="braun-meta-tag">CHRONO SWEEP</span>
        <span className="braun-meta-val">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </span>
        <span className="braun-meta-sub">
          {phaseLabel} // {isRunning ? 'ACTIVE' : 'STANDBY'}
        </span>
      </div>
    </div>
  );
}

// ============================================================================
// 7. FLIP-DOT ELECTROMECHANICAL
// ============================================================================
function FlipDotDigit({ digit }) {
  const rows = MATRIX_5X7[digit] || MATRIX_5X7['0'];
  return (
    <div className="fd-digit">
      {rows.map((row, rIdx) =>
        row.split('').map((cell, cIdx) => (
          <span key={`${rIdx}-${cIdx}`} className={`fd-disc ${cell === '1' ? 'is-flipped' : ''}`} />
        ))
      )}
    </div>
  );
}

function FlipDotClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-flipdot" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <FlipDotDigit digit={digits[0]} />
      <FlipDotDigit digit={digits[1]} />
      <div className={`fd-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <FlipDotDigit digit={digits[2]} />
      <FlipDotDigit digit={digits[3]} />
    </div>
  );
}

// ============================================================================
// 8. TACTICAL TELEMETRY
// ============================================================================
function TacticalTelemetryClock({ digits, displayMs, progress, isRunning, phaseLabel }) {
  const tenths = Math.floor((displayMs % 1000) / 100);
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const bars = 28;

  return (
    <div className="clock-telemetry" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="tel-top">
        <span className="tel-time">
          {digits[0]}{digits[1]}
          <span className="tel-colon">:</span>
          {digits[2]}{digits[3]}
          <span className="tel-tenths">.{tenths}</span>
        </span>
        <div className="tel-readout-col">
          <span className="tel-badge">{phaseLabel}</span>
          <span className="tel-pct">{String(pct).padStart(3, '0')}%</span>
        </div>
      </div>

      <div className="tel-radar-wrap">
        <div className="tel-radar-bars">
          {Array.from({ length: bars }, (_, idx) => {
            const threshold = (idx + 1) / bars;
            const active = progress >= threshold - 0.02;
            const waveHeight =
              32 + Math.round(Math.abs(Math.sin(idx * 0.7 + (isRunning ? displayMs / 500 : 0))) * 62);
            return (
              <span
                key={idx}
                className={`tel-bar ${active ? 'is-lit' : ''}`}
                style={{ height: `${waveHeight}%` }}
              />
            );
          })}
        </div>
        <div className="tel-sweep-line" style={{ left: `${Math.min(98, Math.max(1, pct))}%` }} />
      </div>
    </div>
  );
}

// ============================================================================
// MINIATURE 16-BIT AUDIO WAVEFORM CANVAS FOR QUIET BOTTOM STRIP
// ============================================================================
function MiniWaveCanvas({ radioEnabled, colorFg, colorDim }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let t = 0;
    const dataArray = new Uint8Array(64);

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const count = 8;
      const gap = 2;
      const bw = Math.max(2, Math.floor((w - gap * (count - 1)) / count));
      const analyser = soundEngine.getRadioAnalyser();

      let live = false;
      if (radioEnabled && analyser) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < 12; i += 1) {
          if (dataArray[i] > 2) {
            live = true;
            break;
          }
        }
      }
      t += radioEnabled ? 0.14 : 0.02;

      for (let i = 0; i < count; i += 1) {
        let lvl = 0.16;
        if (radioEnabled) {
          lvl = live
            ? Math.max(0.2, Math.min(1, dataArray[i * 2 + 1] / 170))
            : 0.28 + 0.52 * Math.abs(Math.sin(t + i * 0.65));
        }
        const steps = 5;
        const pxH = Math.max(2, Math.round((Math.round(lvl * steps) / steps) * h));
        ctx.fillStyle = radioEnabled ? colorFg : colorDim;
        ctx.fillRect(i * (bw + gap), h - pxH, bw, pxH);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [radioEnabled, colorFg, colorDim]);

  return <canvas ref={canvasRef} width={34} height={11} className="lcd-mini-wave" aria-hidden="true" />;
}

// ============================================================================
// MAIN CLOCK BAY EXPORT (LIVES DIRECTLY INSIDE THE UNIFIED GIANT LCD)
// ============================================================================
export default function ClockBay({
  clockStyle,
  displayMs,
  progress,
  isRunning,
  phaseLabel,
  protocolLabel,
  cycleText,
  mission,
  missionIndex,
  station,
  radioEnabled,
  onToggleRadio,
  onSkipPhase,
  onResetTimer,
  isFlowtimeFocus,
  screenPalette,
}) {
  const totalSeconds = Math.ceil(displayMs / 1000);
  const digits = formatDigits(totalSeconds);
  const blinkOn = Math.floor(displayMs / 500) % 2 === 0;

  return (
    <div className="lcd-clock-stage">
      {/* Subtle Top Telemetry Hairline */}
      <div className="lcd-clock-topline">
        <span className="lcd-topline-left">
          {protocolLabel} <span className="lcd-dot">•</span> {cycleText}
        </span>
        <div className="lcd-topline-actions">
          <button
            type="button"
            className="lcd-inline-cmd"
            onClick={onSkipPhase}
            title={isFlowtimeFocus ? 'Bank flow session & take 20% earned break' : 'Skip phase'}
          >
            {isFlowtimeFocus ? 'EARN BRK' : 'SKIP'}
          </button>
          <button
            type="button"
            className="lcd-inline-cmd"
            onClick={onResetTimer}
            title="Reset timer"
          >
            RST
          </button>
        </div>
      </div>

      {/* Giant Centerpiece Clock Renderer */}
      <div className="lcd-clock-center">
        {clockStyle === 'split-flap' && (
          <SplitFlapClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {clockStyle === 'seven-segment' && (
          <SevenSegmentClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {clockStyle === 'nixie-tube' && (
          <NixieTubeClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {clockStyle === 'dot-matrix' && (
          <DotMatrixClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {clockStyle === 'vfd' && (
          <VfdClock
            digits={digits}
            isRunning={isRunning}
            blinkOn={blinkOn}
            phaseLabel={phaseLabel}
          />
        )}
        {clockStyle === 'braun-analog' && (
          <BraunAnalogClock
            displayMs={displayMs}
            progress={progress}
            isRunning={isRunning}
            digits={digits}
            phaseLabel={phaseLabel}
          />
        )}
        {clockStyle === 'flip-dot' && (
          <FlipDotClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {clockStyle === 'telemetry-bar' && (
          <TacticalTelemetryClock
            digits={digits}
            displayMs={displayMs}
            progress={progress}
            isRunning={isRunning}
            phaseLabel={phaseLabel}
          />
        )}
      </div>

      {/* Single Quiet Bottom Status Strip inside the LCD */}
      <div className="lcd-bottom-strip">
        <div className="lcd-strip-mission" title={mission.title}>
          <span className="lcd-strip-code">OBJ {String(missionIndex + 1).padStart(2, '0')} //</span>{' '}
          <span className={mission.done ? 'is-stamped' : ''}>{mission.title}</span>
        </div>

        <span className="lcd-strip-bullet" aria-hidden="true">•</span>

        <button
          type="button"
          className="lcd-strip-radio"
          onClick={onToggleRadio}
          title="Tap to toggle 16-bit Ambience Radio"
        >
          <span className={`lcd-strip-dot ${radioEnabled ? 'is-on' : ''}`} />
          <span className="lcd-strip-stn">
            {station.code}: {station.name}
          </span>
          <MiniWaveCanvas
            radioEnabled={radioEnabled}
            colorFg={screenPalette.fg}
            colorDim={screenPalette.fgDim}
          />
        </button>
      </div>
    </div>
  );
}
