import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';

// ============================================================================
// SHARED BITMAPS & SEGMENT MAPS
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

// 14-Segment Starburst indices:
// 0:A(top), 1:B(top-R), 2:C(bot-R), 3:D(bot), 4:E(bot-L), 5:F(top-L),
// 6:G1(mid-L), 7:G2(mid-R), 8:H(diag-TL), 9:I(vert-T), 10:J(diag-TR),
// 11:K(diag-BL), 12:L(vert-B), 13:M(diag-BR)
const FOURTEEN_SEG_MAP = {
  '0': [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0], // slashed retro 0
  '1': [0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], // diagonal serif 1
  '2': [1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0],
  '3': [1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
  '4': [0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  '5': [1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1], // diagonal 5 tail
  '6': [1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  '7': [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0], // classic avionics diagonal 7
  '8': [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  '9': [1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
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

// Reusable 5x7 Pixel Glyph (used by Split-Flap, Dot-Matrix, Hourglass, Telemetry)
function PixelGlyph({ digit, className = 'dm-digit' }) {
  const rows = MATRIX_5X7[digit] || MATRIX_5X7['0'];
  return (
    <div className={className} aria-hidden="true">
      {rows.map((row, rIdx) =>
        row.split('').map((cell, cIdx) => (
          <span key={`${rIdx}-${cIdx}`} className={`dm-cell ${cell === '1' ? 'is-on' : 'is-off'}`} />
        ))
      )}
    </div>
  );
}

// ============================================================================
// 01. DIGITAL SPLIT-FLAP (PIXEL-RENDERED FLIP CARDS WITH HINGE & ROLLOVER)
// ============================================================================
function SplitFlapCard({ digit }) {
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
    <div className="sf-card">
      <div className="sf-half sf-top">
        <div className="sf-glyph-wrap">
          <PixelGlyph digit={anim.next} className="sf-pixel-glyph" />
        </div>
      </div>
      <div className="sf-half sf-bottom">
        <div className="sf-glyph-wrap">
          <PixelGlyph digit={anim.flipping ? anim.prev : anim.next} className="sf-pixel-glyph" />
        </div>
      </div>
      {anim.flipping && (
        <div key={`top-${anim.key}`} className="sf-leaf sf-leaf-top">
          <div className="sf-glyph-wrap">
            <PixelGlyph digit={anim.prev} className="sf-pixel-glyph" />
          </div>
        </div>
      )}
      {anim.flipping && (
        <div key={`bot-${anim.key}`} className="sf-leaf sf-leaf-bottom">
          <div className="sf-glyph-wrap">
            <PixelGlyph digit={anim.next} className="sf-pixel-glyph" />
          </div>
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
        <SplitFlapCard digit={digits[2]} />
        <SplitFlapCard digit={digits[3]} />
      </div>
    </div>
  );
}

// ============================================================================
// 02. 7-SEGMENT CLASSIC LCD (SHARED BY 05. CASIO & 08. VFD)
// ============================================================================
function SevenSegDigit({ digit, variant = 'lcd', className = '' }) {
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
    <svg
      className={`seg-digit seg-digit--${variant} ${className}`}
      viewBox="0 0 56 94"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {paths.map((d, idx) => (
        <path key={idx} d={d} className={segs[idx] ? 'seg-on' : 'seg-off'} />
      ))}
    </svg>
  );
}

function SevenSegmentClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-sevenseg" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <SevenSegDigit digit={digits[0]} variant="lcd" />
      <SevenSegDigit digit={digits[1]} variant="lcd" />
      <div className={`seg-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <SevenSegDigit digit={digits[2]} variant="lcd" />
      <SevenSegDigit digit={digits[3]} variant="lcd" />
    </div>
  );
}

// ============================================================================
// 03. 14-SEGMENT STARBURST (1980s AVIONICS / CALCULATOR ALPHANUMERIC)
// ============================================================================
function FourteenSegDigit({ digit }) {
  const segs = FOURTEEN_SEG_MAP[digit] || FOURTEEN_SEG_MAP['0'];
  const paths = [
    'M 10 5 L 48 5 L 44 11 L 14 11 Z', // 0: A top
    'M 50 7 L 54 11 L 52 42 L 48 45 L 45 41 L 47 12 Z', // 1: B top-R
    'M 48 49 L 52 52 L 50 83 L 46 87 L 43 82 L 45 53 Z', // 2: C bot-R
    'M 12 83 L 44 83 L 47 89 L 8 89 L 11 83 Z', // 3: D bot
    'M 8 52 L 12 49 L 15 53 L 13 82 L 8 86 L 6 82 Z', // 4: E bot-L
    'M 10 11 L 14 7 L 17 12 L 15 41 L 11 45 L 8 42 Z', // 5: F top-L
    'M 14 44 L 28 44 L 29 47 L 27 50 L 14 50 L 12 47 Z', // 6: G1 mid-L
    'M 31 44 L 45 44 L 47 47 L 45 50 L 30 50 L 29 47 Z', // 7: G2 mid-R
    'M 18 14 L 22 14 L 28 36 L 26 42 L 22 39 L 17 20 Z', // 8: H diag-TL
    'M 28 13 L 32 13 L 31 42 L 27 42 Z', // 9: I vert-T
    'M 43 14 L 45 20 L 35 40 L 31 42 L 32 36 L 39 14 Z', // 10: J diag-TR
    'M 26 52 L 29 54 L 19 80 L 15 80 L 15 74 L 22 55 Z', // 11: K diag-BL
    'M 27 52 L 31 52 L 30 81 L 26 81 Z', // 12: L vert-B
    'M 32 52 L 36 55 L 43 74 L 42 80 L 38 80 L 31 58 Z', // 13: M diag-BR
  ];

  return (
    <svg className="seg-digit seg-digit--starburst" viewBox="0 0 60 94" aria-hidden="true">
      {paths.map((d, idx) => (
        <path key={idx} d={d} className={segs[idx] ? 'seg-on' : 'seg-off'} />
      ))}
    </svg>
  );
}

function Starburst14Clock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-starburst" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <FourteenSegDigit digit={digits[0]} />
      <FourteenSegDigit digit={digits[1]} />
      <div className={`seg-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <FourteenSegDigit digit={digits[2]} />
      <FourteenSegDigit digit={digits[3]} />
    </div>
  );
}

// ============================================================================
// 04. 5X7 DOT-MATRIX HANDHELD LCD
// ============================================================================
function DotMatrixClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-dotmatrix" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <PixelGlyph digit={digits[0]} />
      <PixelGlyph digit={digits[1]} />
      <div className={`dm-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <PixelGlyph digit={digits[2]} />
      <PixelGlyph digit={digits[3]} />
    </div>
  );
}

// ============================================================================
// 05. CASIO FIELD LCD (CONDENSED SPORTS-WATCH + MICRO-INDICATOR STRIP)
// ============================================================================
function CasioFieldClock({ digits, isRunning, blinkOn, phaseLabel, cycleText, radioEnabled }) {
  return (
    <div className="clock-casio" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="casio-top-strip">
        <span className={`casio-ind ${radioEnabled ? 'is-lit' : ''}`}>SIG</span>
        <span className={`casio-ind ${isRunning ? 'is-lit' : ''}`}>RUN</span>
        <span className={`casio-ind ${phaseLabel === 'FOCUS' ? 'is-lit' : ''}`}>FOC</span>
        <span className={`casio-ind ${phaseLabel === 'BREAK' ? 'is-lit' : ''}`}>BRK</span>
        <span className="casio-ind is-lit">{cycleText}</span>
        <span className="casio-ind is-lit">24H</span>
      </div>

      <div className="casio-body">
        <div className="casio-mins">
          <SevenSegDigit digit={digits[0]} variant="lcd" className="casio-seg-tall" />
          <SevenSegDigit digit={digits[1]} variant="lcd" className="casio-seg-tall" />
        </div>
        <div className={`casio-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
          <span />
          <span />
        </div>
        <div className="casio-secs-box">
          <span className="casio-secs-tag">SEC</span>
          <div className="casio-secs">
            <SevenSegDigit digit={digits[2]} variant="lcd" className="casio-seg-small" />
            <SevenSegDigit digit={digits[3]} variant="lcd" className="casio-seg-small" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 06. BRAUN ANALOG SWEEP (1-BIT PIXELATED CIRCULAR DIAL)
// ============================================================================
function BraunAnalogClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const totalSecs = displayMs / 1000;
  const secDiscrete = Math.floor(totalSecs) % 60;
  const minFloat = (totalSecs / 60) % 60;
  const secAngle = secDiscrete * 6;
  const minAngle = minFloat * 6;

  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clampedProgress);

  return (
    <div className="clock-braun" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <svg className="braun-dial" viewBox="0 0 120 120" shapeRendering="crispEdges">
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
              y2={isMajor ? 18 : 15}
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
          <rect x="57" y="57" width="6" height="6" className="braun-cap" />
        </g>
        <rect x="38" y="74" width="44" height="15" className="braun-subwin" />
        <text x="60" y="85" textAnchor="middle" className="braun-subtext">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </text>
      </svg>

      <div className="braun-meta">
        <span className="braun-meta-tag">1-BIT SWEEP</span>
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
// 07. FLIP-DOT MATRIX (CIRCULAR MAGNETIC DISCS)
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
// 08. VFD FLUORESCENT BAR (GLOWING VACUUM SEGMENTS + HORIZONTAL FILAMENTS)
// ============================================================================
function VfdClock({ digits, isRunning, blinkOn, phaseLabel }) {
  return (
    <div className="clock-vfd" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="vfd-filaments" aria-hidden="true">
        <span />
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
// 09. NIXIE WIREFRAME (PIXEL-STYLED WIRE-MESH TUBES + CATHODE GRID)
// ============================================================================
function NixieTube({ digit }) {
  return (
    <div className="nixie-tube">
      <div className="nixie-mesh" />
      <div className="nixie-ghost-stack" aria-hidden="true">
        <PixelGlyph digit="8" className="nixie-pixel-ghost" />
      </div>
      <div className="nixie-pixel-active">
        <PixelGlyph digit={digit} className="nixie-pixel-glyph" />
      </div>
      <div className="nixie-base" />
    </div>
  );
}

function NixieWireframeClock({ digits, isRunning, blinkOn }) {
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
// 10. TWIN-DIAL CHRONOGRAPH (LEFT: MINUTES, RIGHT: SECONDS)
// ============================================================================
function SubDialSvg({ value, maxVal, label, numericStr }) {
  const frac = Math.max(0, Math.min(1, value / maxVal));
  const angle = frac * 360;
  const r = 39;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - frac);

  return (
    <div className="twin-dial-unit">
      <svg className="twin-dial-svg" viewBox="0 0 110 110" shapeRendering="crispEdges">
        <circle cx="55" cy="55" r="50" className="braun-rim" />
        <circle cx="55" cy="55" r={r} className="braun-arc-track" />
        <circle
          cx="55"
          cy="55"
          r={r}
          className="braun-arc-fill"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          transform="rotate(-90 55 55)"
        />
        {Array.from({ length: 12 }, (_, i) => (
          <line
            key={i}
            x1="55"
            y1="8"
            x2="55"
            y2={i % 3 === 0 ? 17 : 14}
            transform={`rotate(${i * 30} 55 55)`}
            className={i % 3 === 0 ? 'braun-tick-major' : 'braun-tick-minor'}
          />
        ))}
        <line
          x1="55"
          y1="55"
          x2="55"
          y2="18"
          transform={`rotate(${angle} 55 55)`}
          className="braun-hand-sec"
        />
        <rect x="52" y="52" width="6" height="6" className="braun-cap" />
        <rect x="33" y="66" width="44" height="17" className="braun-subwin" />
        <text x="55" y="78" textAnchor="middle" className="twin-dial-num">
          {numericStr}
        </text>
      </svg>
      <span className="twin-dial-lbl">{label}</span>
    </div>
  );
}

function TwinDialClock({ displayMs, digits }) {
  const totalSecs = Math.ceil(displayMs / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return (
    <div className="clock-twindial" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <SubDialSvg value={mins % 60} maxVal={60} label="MINUTES" numericStr={`${digits[0]}${digits[1]}`} />
      <SubDialSvg value={secs} maxVal={60} label="SECONDS" numericStr={`${digits[2]}${digits[3]}`} />
    </div>
  );
}

// ============================================================================
// 11. SONAR / RADAR SWEEP (RADIAL COUNTDOWN RING + SWEEPING RADAR LINE)
// ============================================================================
function SonarRadarClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = circ * clamped; // ring drains down as progress advances
  const sweepAngle = isRunning
    ? ((displayMs / 1000) % 10) * 36
    : clamped * 360;

  return (
    <div className="clock-sonar" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <svg className="sonar-svg" viewBox="0 0 120 120" shapeRendering="crispEdges">
        {/* Concentric range rings & crosshairs */}
        <circle cx="60" cy="60" r="54" className="sonar-ring-ghost" />
        <circle cx="60" cy="60" r="36" className="sonar-ring-ghost" />
        <circle cx="60" cy="60" r="20" className="sonar-ring-ghost" />
        <line x1="6" y1="60" x2="114" y2="60" className="sonar-axis" />
        <line x1="60" y1="6" x2="60" y2="114" className="sonar-axis" />

        {/* Radial countdown ring */}
        <circle cx="60" cy="60" r={r} className="braun-arc-track" />
        <circle
          cx="60"
          cy="60"
          r={r}
          className="sonar-countdown-ring"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 60 60)"
        />

        {/* Sweeping radar beam */}
        <g transform={`rotate(${sweepAngle} 60 60)`}>
          <path d="M 60 60 L 60 12 A 48 48 0 0 0 26 26 Z" className="sonar-wedge" />
          <line x1="60" y1="60" x2="60" y2="10" className="sonar-needle" />
        </g>

        {/* Center numeric cutout */}
        <rect x="30" y="47" width="60" height="26" className="sonar-center-box" />
        <text x="60" y="65" textAnchor="middle" className="sonar-center-text">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </text>
      </svg>

      <div className="sonar-meta">
        <span className="braun-meta-tag">SONAR LOCK</span>
        <span className="sonar-pct">{String(Math.round((1 - clamped) * 100)).padStart(3, '0')}% REM</span>
        <span className="braun-meta-sub">{phaseLabel} // {isRunning ? 'SWEEP' : 'HOLD'}</span>
      </div>
    </div>
  );
}

// ============================================================================
// 12. PIXEL HOURGLASS (DOT-MATRIX SAND GRAINS + BOLD NUMERALS)
// ============================================================================
function PixelHourglassClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const cols = 13;
  const rows = 19;
  const clamped = Math.max(0, Math.min(1, progress));
  const tickPhase = Math.floor(displayMs / 180) % 3;

  // Build crisp 13x19 pixel matrix
  const cells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let state = 'empty'; // 'empty' | 'frame' | 'sand' | 'ghost'
      const distFromMid = Math.abs(r - 9);

      // Top & bottom wooden/glass caps
      if (r === 0 || r === rows - 1) {
        state = 'frame';
      } else {
        // Hourglass interior width tapers from 9px down to 1px at row 9
        const halfInner = Math.max(0, Math.min(4, Math.floor((distFromMid + 1) / 2)));
        const leftWall = 6 - halfInner - 1;
        const rightWall = 6 + halfInner + 1;

        if (c === leftWall || c === rightWall) {
          state = 'frame';
        } else if (c > leftWall && c < rightWall) {
          state = 'ghost';
          // Top bulb (rows 1..8): empties from top down as progress goes 0 -> 1
          if (r >= 1 && r <= 8) {
            const topRowsRemaining = Math.round((1 - clamped) * 8);
            const fillStartRow = 9 - topRowsRemaining;
            if (r >= fillStartRow) state = 'sand';
          }
          // Neck (row 9): active falling grain
          if (r === 9 && clamped < 0.99 && (isRunning || clamped > 0)) {
            state = 'sand';
          }
          // Bottom bulb (rows 10..17): fills from bottom up + falling stream
          if (r >= 10 && r <= 17) {
            const botRowsFilled = Math.round(clamped * 8);
            const pileStartRow = 18 - botRowsFilled;
            if (r >= pileStartRow) {
              state = 'sand';
            } else if (isRunning && c === 6 && clamped < 0.99 && (r + tickPhase) % 2 === 0) {
              state = 'sand';
            }
          }
        }
      }
      cells.push({ r, c, state });
    }
  }

  return (
    <div className="clock-hourglass" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="hg-grid" aria-hidden="true">
        {cells.map(({ r, c, state }) => (
          <span key={`${r}-${c}`} className={`hg-px hg-px--${state}`} />
        ))}
      </div>

      <div className="hg-right">
        <div className="hg-digits-row">
          <PixelGlyph digit={digits[0]} className="hg-glyph" />
          <PixelGlyph digit={digits[1]} className="hg-glyph" />
          <span className="hg-colon">:</span>
          <PixelGlyph digit={digits[2]} className="hg-glyph" />
          <PixelGlyph digit={digits[3]} className="hg-glyph" />
        </div>
        <div className="hg-sub-bar">
          <span>{phaseLabel}</span>
          <span>{Math.round(clamped * 100)}% ELAPSED</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 13. BINARY BCD MATRIX (4 COLUMNS M M : S S + NUMERIC READOUT BELOW)
// ============================================================================
function BinaryBcdClock({ digits, isRunning, blinkOn }) {
  const weights = [8, 4, 2, 1];
  const nums = digits.map((d) => Number(d) || 0);

  return (
    <div className="clock-bcd" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="bcd-weights" aria-hidden="true">
        {weights.map((w) => (
          <span key={w}>{w}</span>
        ))}
        <span className="bcd-weight-spacer">DEC</span>
      </div>

      {[0, 1, 'sep', 2, 3].map((slot) => {
        if (slot === 'sep') {
          return (
            <div key="sep" className={`bcd-sep ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
              <span />
              <span />
            </div>
          );
        }
        const val = nums[slot];
        return (
          <div key={slot} className="bcd-col">
            {weights.map((w) => {
              const bitOn = (val & w) !== 0;
              return <span key={w} className={`bcd-bit ${bitOn ? 'is-on' : 'is-off'}`} />;
            })}
            <span className="bcd-dec-digit">{digits[slot]}</span>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// 14. VERNIER TUNER SCALE (SLIDING RADIO-DIAL RULER + FIXED CENTER NEEDLE)
// ============================================================================
function VernierTunerClock({ displayMs, digits, phaseLabel, isRunning }) {
  const minutesFloat = Math.min(90, Math.max(0, displayMs / 60000));
  const pxPerMinute = 18;
  // Translate ruler so current minutesFloat sits precisely under the fixed center hairline
  const translateX = -(minutesFloat * pxPerMinute);

  return (
    <div className="clock-vernier" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="vernier-top">
        <span className="vernier-readout">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </span>
        <span className="vernier-tag">
          {phaseLabel} // {isRunning ? 'TRACKING' : 'TUNED'}
        </span>
      </div>

      <div className="vernier-window">
        <div
          className="vernier-track"
          style={{ transform: `translateX(${translateX}px)` }}
        >
          {Array.from({ length: 91 }, (_, min) => {
            const isMajor = min % 5 === 0;
            return (
              <div
                key={min}
                className={`vernier-tick ${isMajor ? 'is-major' : ''}`}
                style={{ left: `${min * pxPerMinute}px` }}
              >
                <span className="vernier-tick-mark" />
                {isMajor && (
                  <span className="vernier-tick-num">{String(min).padStart(2, '0')}</span>
                )}
              </div>
            );
          })}
        </div>

        {/* Fixed center vernier hairline needle */}
        <div className="vernier-needle" aria-hidden="true">
          <span className="vernier-needle-head" />
          <span className="vernier-needle-line" />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 15. TACTICAL TELEMETRY (OVERSIZED BOLD PIXEL NUMERALS + BLOCK METER)
// ============================================================================
function TacticalTelemetryClock({ digits, displayMs, progress, phaseLabel }) {
  const tenths = Math.floor((displayMs % 1000) / 100);
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  const blocks = 24;
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * blocks);

  return (
    <div className="clock-telemetry" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="tel-top">
        <div className="tel-time-stack">
          <span className="tel-time-ghost" aria-hidden="true">88:88.8</span>
          <span className="tel-time">
            {digits[0]}{digits[1]}
            <span className="tel-colon">:</span>
            {digits[2]}{digits[3]}
            <span className="tel-tenths">.{tenths}</span>
          </span>
        </div>
        <div className="tel-readout-col">
          <span className="tel-badge">{phaseLabel}</span>
          <span className="tel-pct">{String(pct).padStart(3, '0')}%</span>
        </div>
      </div>

      <div className="tel-block-meter" aria-hidden="true">
        {Array.from({ length: blocks }, (_, idx) => (
          <span key={idx} className={`tel-meter-cell ${idx < filled ? 'is-lit' : ''}`} />
        ))}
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
// MAIN CLOCK BAY EXPORT (ALL 15 DOT-MATRIX CLOCK RENDERERS)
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
  // Graceful migration if a saved state had legacy 'nixie-tube'
  const resolvedStyle = clockStyle === 'nixie-tube' ? 'nixie-wireframe' : clockStyle;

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

      {/* Giant Centerpiece Clock Renderer (15 Styles) */}
      <div className="lcd-clock-center">
        {resolvedStyle === 'split-flap' && (
          <SplitFlapClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'seven-segment' && (
          <SevenSegmentClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'starburst-14' && (
          <Starburst14Clock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'dot-matrix' && (
          <DotMatrixClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'casio-field' && (
          <CasioFieldClock
            digits={digits}
            isRunning={isRunning}
            blinkOn={blinkOn}
            phaseLabel={phaseLabel}
            cycleText={cycleText}
            radioEnabled={radioEnabled}
          />
        )}
        {resolvedStyle === 'braun-analog' && (
          <BraunAnalogClock
            displayMs={displayMs}
            progress={progress}
            isRunning={isRunning}
            digits={digits}
            phaseLabel={phaseLabel}
          />
        )}
        {resolvedStyle === 'flip-dot' && (
          <FlipDotClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'vfd' && (
          <VfdClock
            digits={digits}
            isRunning={isRunning}
            blinkOn={blinkOn}
            phaseLabel={phaseLabel}
          />
        )}
        {resolvedStyle === 'nixie-wireframe' && (
          <NixieWireframeClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'twin-dial' && (
          <TwinDialClock displayMs={displayMs} digits={digits} />
        )}
        {resolvedStyle === 'sonar-radar' && (
          <SonarRadarClock
            displayMs={displayMs}
            progress={progress}
            isRunning={isRunning}
            digits={digits}
            phaseLabel={phaseLabel}
          />
        )}
        {resolvedStyle === 'pixel-hourglass' && (
          <PixelHourglassClock
            displayMs={displayMs}
            progress={progress}
            isRunning={isRunning}
            digits={digits}
            phaseLabel={phaseLabel}
          />
        )}
        {resolvedStyle === 'binary-bcd' && (
          <BinaryBcdClock digits={digits} isRunning={isRunning} blinkOn={blinkOn} />
        )}
        {resolvedStyle === 'vernier-tuner' && (
          <VernierTunerClock
            displayMs={displayMs}
            digits={digits}
            phaseLabel={phaseLabel}
            isRunning={isRunning}
          />
        )}
        {resolvedStyle === 'telemetry-bar' && (
          <TacticalTelemetryClock
            digits={digits}
            displayMs={displayMs}
            progress={progress}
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
