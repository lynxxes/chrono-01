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
// 0:A, 1:B, 2:C, 3:D, 4:E, 5:F, 6:G1, 7:G2, 8:H(TL), 9:I(T), 10:J(TR), 11:K(BL), 12:L(B), 13:M(BR)
const FOURTEEN_SEG_MAP = {
  '0': [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0],
  '1': [0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0],
  '3': [1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0],
  '4': [0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  '5': [1, 0, 0, 1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1],
  '6': [1, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0],
  '7': [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0],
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

// Crisp bold geometric SVG stroke numerals for Split-Flap negative-space tiles & Nixie wireframe
const GEO_NUMERAL_PATHS = {
  '0': 'M 18 14 H 46 C 50 14 52 17 52 22 V 74 C 52 79 50 82 46 82 H 18 C 14 82 12 79 12 74 V 22 C 12 17 14 14 18 14 Z',
  '1': 'M 22 24 L 35 14 V 82 M 20 82 H 48',
  '2': 'M 14 25 C 14 16 20 14 32 14 C 45 14 51 18 51 28 C 51 39 43 45 31 54 L 14 68 V 82 H 52',
  '3': 'M 14 15 H 50 L 32 44 H 40 C 48 44 52 50 52 62 C 52 76 44 82 31 82 C 20 82 14 78 12 71',
  '4': 'M 43 82 V 14 L 12 58 H 54',
  '5': 'M 50 14 H 16 L 14 45 C 19 41 25 39 33 39 C 45 39 52 46 52 60 C 52 75 44 82 31 82 C 20 82 14 77 12 70',
  '6': 'M 48 16 C 42 14 37 14 32 14 C 19 14 13 24 13 48 C 13 73 20 82 33 82 C 45 82 52 74 52 61 C 52 48 45 41 33 41 C 24 41 17 45 13 51',
  '7': 'M 12 14 H 52 L 26 82',
  '8': 'M 32 46 C 20 46 14 40 14 29 C 14 19 21 14 32 14 C 43 14 50 19 50 29 C 50 40 44 46 32 46 Z M 32 46 C 19 46 12 53 12 65 C 12 76 20 82 32 82 C 44 82 52 76 52 65 C 52 53 45 46 32 46 Z',
  '9': 'M 16 80 C 22 82 27 82 32 82 C 45 82 51 72 51 48 C 51 23 44 14 31 14 C 19 14 12 22 12 35 C 12 48 19 55 31 55 C 40 55 47 51 51 45',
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
// 01. DIGITAL SPLIT-FLAP (BOLD SOLID-INK FLIP TILES + NEGATIVE-SPACE NUMERALS)
// ============================================================================
function SplitFlapNumeral({ digit }) {
  const d = GEO_NUMERAL_PATHS[digit] || GEO_NUMERAL_PATHS['0'];
  return (
    <svg className="sf-num-svg" viewBox="0 0 64 96" aria-hidden="true">
      <path d={d} className="sf-num-stroke" />
    </svg>
  );
}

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
          <SplitFlapNumeral digit={anim.next} />
        </div>
      </div>
      <div className="sf-half sf-bottom">
        <div className="sf-glyph-wrap">
          <SplitFlapNumeral digit={anim.flipping ? anim.prev : anim.next} />
        </div>
      </div>
      {anim.flipping && (
        <div key={`top-${anim.key}`} className="sf-leaf sf-leaf-top">
          <div className="sf-glyph-wrap">
            <SplitFlapNumeral digit={anim.prev} />
          </div>
        </div>
      )}
      {anim.flipping && (
        <div key={`bot-${anim.key}`} className="sf-leaf sf-leaf-bottom">
          <div className="sf-glyph-wrap">
            <SplitFlapNumeral digit={anim.next} />
          </div>
        </div>
      )}
      <div className="sf-hinge-gap" />
      <div className="sf-notch sf-notch-l" />
      <div className="sf-notch sf-notch-r" />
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
function SevenSegDigit({ digit, className = '' }) {
  const segs = SEVEN_SEG_MAP[digit] || SEVEN_SEG_MAP['0'];
  const paths = [
    'M 11 5 L 45 5 L 40 13 L 16 13 Z',
    'M 47 7 L 52 12 L 49 42 L 44 46 L 40 41 L 43 13 Z',
    'M 44 50 L 49 54 L 46 84 L 41 89 L 37 81 L 40 54 Z',
    'M 13 83 L 38 83 L 41 91 L 7 91 L 11 83 Z',
    'M 8 54 L 13 50 L 17 54 L 14 81 L 9 87 L 6 82 Z',
    'M 11 12 L 16 7 L 20 13 L 17 41 L 13 46 L 9 42 Z',
    'M 15 44 L 41 44 L 45 48 L 41 52 L 15 52 L 11 48 Z',
  ];

  return (
    <svg className={`seg-digit ${className}`} viewBox="0 0 58 96" aria-hidden="true">
      {paths.map((d, idx) => (
        <path key={idx} d={d} className={segs[idx] ? 'seg-on' : 'seg-off'} />
      ))}
    </svg>
  );
}

function SevenSegmentClock({ digits, isRunning, blinkOn }) {
  return (
    <div className="clock-sevenseg" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <SevenSegDigit digit={digits[0]} />
      <SevenSegDigit digit={digits[1]} />
      <div className={`seg-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
        <span />
        <span />
      </div>
      <SevenSegDigit digit={digits[2]} />
      <SevenSegDigit digit={digits[3]} />
    </div>
  );
}

// ============================================================================
// 03. 14-SEGMENT STARBURST (AVIONICS / 1980s CALCULATOR ALPHANUMERIC)
// ============================================================================
function FourteenSegDigit({ digit }) {
  const segs = FOURTEEN_SEG_MAP[digit] || FOURTEEN_SEG_MAP['0'];
  const paths = [
    'M 10 5 L 50 5 L 45 12 L 15 12 Z',
    'M 52 7 L 56 11 L 54 43 L 49 46 L 46 41 L 48 13 Z',
    'M 49 50 L 54 53 L 52 85 L 47 89 L 44 83 L 46 54 Z',
    'M 12 84 L 46 84 L 49 91 L 7 91 L 10 84 Z',
    'M 8 53 L 13 50 L 16 54 L 14 83 L 9 88 L 6 84 Z',
    'M 10 11 L 14 7 L 18 13 L 16 41 L 12 46 L 8 43 Z',
    'M 14 45 L 29 45 L 30 48 L 28 51 L 14 51 L 12 48 Z',
    'M 32 45 L 46 45 L 48 48 L 46 51 L 31 51 L 30 48 Z',
    'M 18 14 L 23 14 L 29 37 L 27 43 L 22 40 L 17 20 Z',
    'M 28 14 L 33 14 L 32 43 L 27 43 Z',
    'M 44 14 L 46 20 L 36 41 L 32 43 L 33 37 L 40 14 Z',
    'M 26 53 L 30 55 L 20 82 L 15 82 L 15 75 L 22 56 Z',
    'M 27 53 L 32 53 L 31 82 L 26 82 Z',
    'M 33 53 L 37 56 L 44 75 L 43 82 L 38 82 L 32 59 Z',
  ];

  return (
    <svg className="seg-digit seg-digit--starburst" viewBox="0 0 62 96" aria-hidden="true">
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
// 04. 5X7 DOT-MATRIX (HEROIC SQUARE LIQUID-CRYSTAL MATRIX)
// ============================================================================
function DotMatrixDigit({ digit, className = 'dm-digit' }) {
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
// 05. CASIO FIELD LCD (CONDENSED SPORTS-WATCH + INVERTED INDICATOR STRIP)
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
          <SevenSegDigit digit={digits[0]} className="casio-seg-tall" />
          <SevenSegDigit digit={digits[1]} className="casio-seg-tall" />
        </div>
        <div className={`casio-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
          <span />
          <span />
        </div>
        <div className="casio-secs-box">
          <span className="casio-secs-tag">SEC</span>
          <div className="casio-secs">
            <SevenSegDigit digit={digits[2]} className="casio-seg-small" />
            <SevenSegDigit digit={digits[3]} className="casio-seg-small" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 06. BRAUN ANALOG SWEEP (CRISP 1-BIT MONOCHROME DIAL)
// ============================================================================
function BraunAnalogClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const totalSecs = displayMs / 1000;
  const secDiscrete = Math.floor(totalSecs) % 60;
  const minFloat = (totalSecs / 60) % 60;
  const secAngle = secDiscrete * 6;
  const minAngle = minFloat * 6;

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clampedProgress);

  return (
    <div className="clock-braun" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <svg className="braun-dial" viewBox="0 0 120 120" shapeRendering="crispEdges">
        <circle cx="60" cy="60" r="55" className="braun-rim" />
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
              y1={isMajor ? 8 : 10}
              x2="60"
              y2={isMajor ? 18 : 15}
              transform={`rotate(${i * 6} 60 60)`}
              className={isMajor ? 'braun-tick-major' : 'braun-tick-minor'}
            />
          );
        })}
        <line
          x1="60"
          y1="66"
          x2="60"
          y2="24"
          transform={`rotate(${minAngle} 60 60)`}
          className="braun-hand-min"
        />
        <g transform={`rotate(${secAngle} 60 60)`}>
          <line x1="60" y1="74" x2="60" y2="16" className="braun-hand-sec" />
          <rect x="56" y="56" width="8" height="8" className="braun-cap" />
        </g>
        <rect x="36" y="74" width="48" height="17" className="braun-subwin" />
        <text x="60" y="86" textAnchor="middle" className="braun-subtext">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </text>
      </svg>

      <div className="braun-meta">
        <span className="lcd-inv-pill">BRAUN SWEEP</span>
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
// 08. VFD FLUORESCENT BAR (MONOCHROME VACUUM SEGMENTS + FILAMENT SCANLINES)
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
        <SevenSegDigit digit={digits[0]} />
        <SevenSegDigit digit={digits[1]} />
        <div className={`seg-colon ${isRunning && !blinkOn ? 'is-dim' : ''}`}>
          <span />
          <span />
        </div>
        <SevenSegDigit digit={digits[2]} />
        <SevenSegDigit digit={digits[3]} />
      </div>
      <div className="vfd-footer">
        <span className="lcd-inv-pill">VFD-4X7</span>
        <span>{phaseLabel}</span>
        <span className="lcd-inv-pill">{isRunning ? 'RUN' : 'HLD'}</span>
      </div>
    </div>
  );
}

// ============================================================================
// 09. NIXIE WIREFRAME (ARCHED TUBE OUTLINES + CATHODE MESH + WIRE NUMERALS)
// ============================================================================
function NixieTube({ digit }) {
  const d = GEO_NUMERAL_PATHS[digit] || GEO_NUMERAL_PATHS['0'];
  const ghostD = GEO_NUMERAL_PATHS['8'];
  return (
    <div className="nixie-tube">
      <div className="nixie-mesh" aria-hidden="true" />
      <svg className="nixie-wire-svg" viewBox="0 0 64 96" aria-hidden="true">
        <path d={ghostD} className="nixie-wire-ghost" />
        <path d={d} className="nixie-wire-active" />
      </svg>
      <div className="nixie-base" aria-hidden="true" />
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
        <circle cx="55" cy="55" r="51" className="braun-rim" />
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
            y1="7"
            x2="55"
            y2={i % 3 === 0 ? 18 : 14}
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
          className="braun-hand-min"
        />
        <rect x="51" y="51" width="8" height="8" className="braun-cap" />
        <rect x="31" y="66" width="48" height="19" className="braun-subwin" />
        <text x="55" y="79" textAnchor="middle" className="twin-dial-num">
          {numericStr}
        </text>
      </svg>
      <span className="lcd-inv-pill">{label}</span>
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
// 11. SONAR / RADAR SWEEP (MONOCHROME RADIAL COUNTDOWN + SWEEPING WEDGE)
// ============================================================================
function SonarRadarClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = circ * clamped;
  const sweepAngle = isRunning
    ? ((displayMs / 1000) % 10) * 36
    : clamped * 360;

  return (
    <div className="clock-sonar" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <svg className="sonar-svg" viewBox="0 0 120 120" shapeRendering="crispEdges">
        <circle cx="60" cy="60" r="55" className="sonar-ring-ghost" />
        <circle cx="60" cy="60" r="36" className="sonar-ring-ghost" />
        <circle cx="60" cy="60" r="20" className="sonar-ring-ghost" />
        <line x1="5" y1="60" x2="115" y2="60" className="sonar-axis" />
        <line x1="60" y1="5" x2="60" y2="115" className="sonar-axis" />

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

        <g transform={`rotate(${sweepAngle} 60 60)`}>
          <path d="M 60 60 L 60 12 A 48 48 0 0 0 26 26 Z" className="sonar-wedge" />
          <line x1="60" y1="60" x2="60" y2="10" className="sonar-needle" />
        </g>

        <rect x="26" y="46" width="68" height="28" className="sonar-center-box" />
        <text x="60" y="65" textAnchor="middle" className="sonar-center-text">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </text>
      </svg>

      <div className="sonar-meta">
        <span className="lcd-inv-pill">SONAR LOCK</span>
        <span className="sonar-pct">{String(Math.round((1 - clamped) * 100)).padStart(3, '0')}%</span>
        <span className="braun-meta-sub">{phaseLabel} // {isRunning ? 'SWEEP' : 'HOLD'}</span>
      </div>
    </div>
  );
}

// ============================================================================
// 12. PIXEL HOURGLASS (DOT-MATRIX SAND + HEROIC 7-SEG NUMERALS)
// ============================================================================
function PixelHourglassClock({ displayMs, progress, isRunning, digits, phaseLabel }) {
  const cols = 13;
  const rows = 19;
  const clamped = Math.max(0, Math.min(1, progress));
  const tickPhase = Math.floor(displayMs / 180) % 3;

  const cells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let cellState = 'empty';
      const distFromMid = Math.abs(r - 9);

      if (r === 0 || r === rows - 1) {
        cellState = 'frame';
      } else {
        const halfInner = Math.max(0, Math.min(4, Math.floor((distFromMid + 1) / 2)));
        const leftWall = 6 - halfInner - 1;
        const rightWall = 6 + halfInner + 1;

        if (c === leftWall || c === rightWall) {
          cellState = 'frame';
        } else if (c > leftWall && c < rightWall) {
          cellState = 'ghost';
          if (r >= 1 && r <= 8) {
            const topRowsRemaining = Math.round((1 - clamped) * 8);
            if (r >= 9 - topRowsRemaining) cellState = 'sand';
          }
          if (r === 9 && clamped < 0.99 && (isRunning || clamped > 0)) {
            cellState = 'sand';
          }
          if (r >= 10 && r <= 17) {
            const botRowsFilled = Math.round(clamped * 8);
            if (r >= 18 - botRowsFilled) {
              cellState = 'sand';
            } else if (isRunning && c === 6 && clamped < 0.99 && (r + tickPhase) % 2 === 0) {
              cellState = 'sand';
            }
          }
        }
      }
      cells.push({ r, c, cellState });
    }
  }

  return (
    <div className="clock-hourglass" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="hg-grid" aria-hidden="true">
        {cells.map(({ r, c, cellState }) => (
          <span key={`${r}-${c}`} className={`hg-px hg-px--${cellState}`} />
        ))}
      </div>

      <div className="hg-right">
        <div className="hg-digits-row">
          <SevenSegDigit digit={digits[0]} className="hg-seg-digit" />
          <SevenSegDigit digit={digits[1]} className="hg-seg-digit" />
          <div className="hg-colon-dots">
            <span />
            <span />
          </div>
          <SevenSegDigit digit={digits[2]} className="hg-seg-digit" />
          <SevenSegDigit digit={digits[3]} className="hg-seg-digit" />
        </div>
        <div className="hg-sub-bar">
          <span className="lcd-inv-pill">{phaseLabel}</span>
          <span>{Math.round(clamped * 100)}% ELAPSED</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 13. BINARY BCD MATRIX (4 HEROIC MONOCHROME COLUMNS + DECIMAL READOUT)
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
        <span className="lcd-inv-pill">DEC</span>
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
  const pxPerMinute = 20;
  const translateX = -(minutesFloat * pxPerMinute);

  return (
    <div className="clock-vernier" aria-label={`${digits[0]}${digits[1]}:${digits[2]}${digits[3]}`}>
      <div className="vernier-top">
        <span className="vernier-readout">
          {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
        </span>
        <span className="lcd-inv-pill">
          {phaseLabel} // {isRunning ? 'TRACK' : 'TUNED'}
        </span>
      </div>

      <div className="vernier-window">
        <div className="vernier-track" style={{ transform: `translateX(${translateX}px)` }}>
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

        <div className="vernier-needle" aria-hidden="true">
          <span className="vernier-needle-head" />
          <span className="vernier-needle-line" />
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 15. TACTICAL TELEMETRY (OVERSIZED BOLD NUMERALS + 24-BLOCK PROGRESS METER)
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
            {digits[0]}{digits[1]}:{digits[2]}{digits[3]}
            <span className="tel-tenths">.{tenths}</span>
          </span>
        </div>
        <div className="tel-readout-col">
          <span className="lcd-inv-pill">{phaseLabel}</span>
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
// PASSIVE MINIATURE 16-BIT AUDIO WAVEFORM CANVAS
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
// MAIN CLOCK BAY EXPORT — 100% PASSIVE NON-INTERACTIVE MONOCHROME LCD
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
  screenPalette,
}) {
  const totalSeconds = Math.ceil(displayMs / 1000);
  const digits = formatDigits(totalSeconds);
  const blinkOn = Math.floor(displayMs / 500) % 2 === 0;
  const resolvedStyle = clockStyle === 'nixie-tube' ? 'nixie-wireframe' : clockStyle;

  return (
    <div className="lcd-clock-stage">
      {/* Top Passive Telemetry Hairline */}
      <div className="lcd-clock-topline">
        <span className="lcd-topline-left">
          {protocolLabel} <span className="lcd-dot">•</span> {cycleText}
        </span>
        <span className="lcd-inv-pill">{isRunning ? phaseLabel : 'STANDBY'}</span>
      </div>

      {/* Heroic Centerpiece Clock Renderer (~65% LCD Height) */}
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

      {/* Passive Mission / Radio Status Strip + Hardware Key Legend */}
      <div className="lcd-clock-footer">
        <div className="lcd-bottom-strip">
          <div className="lcd-strip-mission">
            <span className="lcd-inv-tag">OBJ {String(missionIndex + 1).padStart(2, '0')}</span>{' '}
            <span className={mission.done ? 'is-stamped' : ''}>{mission.title}</span>
          </div>

          <span className="lcd-strip-bullet" aria-hidden="true">•</span>

          <div className="lcd-strip-radio">
            <span className={`lcd-strip-dot ${radioEnabled ? 'is-on' : ''}`} />
            <span className="lcd-strip-stn">
              {station.code}: {station.name}
            </span>
            <MiniWaveCanvas
              radioEnabled={radioEnabled}
              colorFg={screenPalette.fg}
              colorDim={screenPalette.fgDim}
            />
          </div>
        </div>

        <div className="lcd-hw-legend" aria-hidden="true">
          <span>WHEEL: TIME/VOL</span>
          <span>•</span>
          <span>◀▶: MISSION/STN</span>
          <span>•</span>
          <span>OK: {isRunning ? 'PAUSE' : 'START'}</span>
          <span>•</span>
          <span>HOLD BK: RST</span>
        </div>
      </div>
    </div>
  );
}
