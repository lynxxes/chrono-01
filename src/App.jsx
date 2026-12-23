import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHASSIS_THEMES, THEME_MAP } from './data/themes';
import { DEFAULT_VISUAL_FILTERS, SCREEN_MAP, SCREEN_PALETTES } from './data/screens';
import { POMODORO_PROTOCOLS, PROTOCOL_MAP } from './data/protocols';
import {
  createDefaultState,
  getLocalDateKey,
  getPreviousDateKey,
  loadState,
  reconcileMidnightHabits,
  sanitizeImportedState,
  saveState,
} from './data/storage';
import { AMBIENCE_STATIONS } from './audio/ambienceStations';
import { soundEngine } from './audio/soundEngine';
import ClockBay from './components/ClockBay';
import VerticalWheel from './components/VerticalWheel';
import LcdLogMenu from './components/LcdLogMenu';
import LcdSysMenu from './components/LcdSysMenu';

function getProtocolFocusMs(protocol, customFocusMin) {
  if (protocol.id === 'flowtime') return 0;
  if (protocol.id === 'custom') return customFocusMin * 60 * 1000;
  return protocol.focusMin * 60 * 1000;
}

function getProtocolBreakMs(protocol, customBreakMin, blockIndex) {
  if (protocol.id === 'custom') return customBreakMin * 60 * 1000;
  const isLong = blockIndex > 0 && blockIndex % protocol.cyclesBeforeLong === 0;
  return (isLong ? protocol.longBreakMin : protocol.shortBreakMin) * 60 * 1000;
}

export default function App() {
  const [state, setState] = useState(() => loadState());
  const [screenMode, setScreenMode] = useState('clock'); // 'clock' | 'log' | 'sys'
  const [lcdBlinkKey, setLcdBlinkKey] = useState(0);

  // Drift-proof timer state
  const protocol = PROTOCOL_MAP[state.protocolId] || POMODORO_PROTOCOLS[0];
  const [phase, setPhase] = useState('focus'); // 'focus' | 'break'
  const [cycleBlock, setCycleBlock] = useState(1);
  const [isRunning, setIsRunning] = useState(false);

  const initialMs = getProtocolFocusMs(protocol, state.customFocusMin);
  const [durationMs, setDurationMs] = useState(initialMs);
  const [displayMs, setDisplayMs] = useState(initialMs);

  // Drift-proof timestamp refs & menu hardware bridges
  const targetEndTimestampRef = useRef(null);
  const stopwatchOriginRef = useRef(null);
  const remainingSnapshotRef = useRef(initialMs);
  const lastTickSecondRef = useRef(Math.ceil(initialMs / 1000));
  const wakeLockRef = useRef(null);
  const menuWheelHandlerRef = useRef(null);
  const menuSelectHandlerRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const theme = THEME_MAP[state.themeId] || CHASSIS_THEMES[0];
  const screenPalette = SCREEN_MAP[state.screenId] || SCREEN_PALETTES[0];
  const station = AMBIENCE_STATIONS[state.stationIndex] || AMBIENCE_STATIONS[0];

  const switchScreenMode = useCallback((target) => {
    setScreenMode((prev) => {
      const next = prev === target ? 'clock' : target;
      setLcdBlinkKey((k) => k + 1);
      return next;
    });
  }, []);

  const registerWheelHandler = useCallback((fn) => {
    menuWheelHandlerRef.current = fn;
    return () => {
      if (menuWheelHandlerRef.current === fn) menuWheelHandlerRef.current = null;
    };
  }, []);

  const registerSelectHandler = useCallback((fn) => {
    menuSelectHandlerRef.current = fn;
    return () => {
      if (menuSelectHandlerRef.current === fn) menuSelectHandlerRef.current = null;
    };
  }, []);

  // Persist to localStorage
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Sync browser theme-color with active chassis
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.chassisBase);
  }, [theme.chassisBase]);

  // Unlock Web Audio cleanly on first user interaction
  useEffect(() => {
    const unlockOnce = () => {
      soundEngine.setVolumes(stateRef.current.volumes);
      soundEngine.setPowerHum(stateRef.current.powerHumEnabled);
      soundEngine.unlock(stateRef.current.bootJingleEnabled);
      if (stateRef.current.radioEnabled) {
        soundEngine.syncRadio(true, stateRef.current.stationIndex);
      }
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  useEffect(() => {
    soundEngine.setVolumes(state.volumes);
  }, [state.volumes]);

  useEffect(() => {
    soundEngine.setPowerHum(state.powerHumEnabled);
  }, [state.powerHumEnabled]);

  useEffect(() => {
    if (soundEngine.ctx) {
      soundEngine.syncRadio(state.radioEnabled, state.stationIndex);
    }
  }, [state.radioEnabled, state.stationIndex]);

  // Continuous Nixie 60Hz hum tick profile
  useEffect(() => {
    const active =
      isRunning &&
      phase === 'focus' &&
      state.tickEnabled &&
      state.tickProfile === 'nixie-60hz';
    soundEngine.setNixieTickHum(active);
    return () => soundEngine.setNixieTickHum(false);
  }, [isRunning, phase, state.tickEnabled, state.tickProfile]);

  // Auto-reset habits at local midnight
  useEffect(() => {
    const id = window.setInterval(() => {
      setState((prev) => reconcileMidnightHabits(prev));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Screen Wake Lock
  const requestWakeLock = useCallback(async () => {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      }
    } catch {
      // Fallback gracefully when Wake Lock API is unsupported
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      wakeLockRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isRunning) requestWakeLock();
    else releaseWakeLock();
    return () => {
      releaseWakeLock();
    };
  }, [isRunning, requestWakeLock, releaseWakeLock]);

  const recordCompletedFocus = useCallback((elapsedMs) => {
    const mins = Math.max(1, Math.round(elapsedMs / 60000));
    const today = getLocalDateKey();
    setState((prev) => {
      const existing = prev.dailyStats[today] || { focusMinutes: 0, blocks: 0 };
      return {
        ...prev,
        dailyStats: {
          ...prev.dailyStats,
          [today]: {
            focusMinutes: existing.focusMinutes + mins,
            blocks: existing.blocks + 1,
          },
        },
      };
    });
  }, []);

  const handlePhaseComplete = useCallback(
    (completedPhase, completedDurationMs) => {
      soundEngine.playCompletionChime(stateRef.current.chimeId);
      setIsRunning(false);
      targetEndTimestampRef.current = null;
      stopwatchOriginRef.current = null;

      const curProto = PROTOCOL_MAP[stateRef.current.protocolId] || POMODORO_PROTOCOLS[0];
      if (completedPhase === 'focus') {
        recordCompletedFocus(completedDurationMs);
        const nextBreakMs =
          curProto.id === 'flowtime'
            ? Math.max(60_000, Math.round(completedDurationMs * 0.2))
            : getProtocolBreakMs(curProto, stateRef.current.customBreakMin, cycleBlock);
        setPhase('break');
        setDurationMs(nextBreakMs);
        setDisplayMs(nextBreakMs);
        remainingSnapshotRef.current = nextBreakMs;
        lastTickSecondRef.current = Math.ceil(nextBreakMs / 1000);
      } else {
        const nextBlock = cycleBlock >= curProto.cyclesBeforeLong ? 1 : cycleBlock + 1;
        setCycleBlock(nextBlock);
        const nextFocusMs = getProtocolFocusMs(curProto, stateRef.current.customFocusMin);
        setPhase('focus');
        setDurationMs(nextFocusMs);
        setDisplayMs(nextFocusMs);
        remainingSnapshotRef.current = nextFocusMs;
        lastTickSecondRef.current = Math.ceil(nextFocusMs / 1000);
      }
    },
    [cycleBlock, recordCompletedFocus]
  );

  // Drift-proof clock loop anchored to Date.now()
  const syncClockNow = useCallback(() => {
    const isStopwatch = protocol.mode === 'stopwatch' && phase === 'focus';
    if (isStopwatch) {
      if (stopwatchOriginRef.current === null) return;
      const elapsed = Math.max(0, Date.now() - stopwatchOriginRef.current);
      remainingSnapshotRef.current = elapsed;
      setDisplayMs(elapsed);

      const wholeSec = Math.floor(elapsed / 1000);
      if (wholeSec !== lastTickSecondRef.current) {
        lastTickSecondRef.current = wholeSec;
        if (stateRef.current.tickEnabled) {
          soundEngine.playTick(stateRef.current.tickProfile, wholeSec);
        }
      }
      return;
    }

    if (targetEndTimestampRef.current === null) return;
    const rem = Math.max(0, targetEndTimestampRef.current - Date.now());
    remainingSnapshotRef.current = rem;
    setDisplayMs(rem);

    const wholeSec = Math.ceil(rem / 1000);
    if (wholeSec !== lastTickSecondRef.current && rem > 0) {
      lastTickSecondRef.current = wholeSec;
      if (phase === 'focus' && stateRef.current.tickEnabled) {
        soundEngine.playTick(stateRef.current.tickProfile, wholeSec);
      }
    }

    if (rem <= 0) {
      handlePhaseComplete(phase, durationMs);
    }
  }, [durationMs, handlePhaseComplete, phase, protocol.mode]);

  useEffect(() => {
    if (!isRunning) return undefined;
    const id = window.setInterval(syncClockNow, 100);
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        syncClockNow();
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, [isRunning, requestWakeLock, syncClockNow]);

  // =========================================================================
  // STATE UPDATERS & HARDWARE ACTIONS
  // =========================================================================
  const updateState = useCallback((patch) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  const applyFullTheme = useCallback((themeId) => {
    const t = THEME_MAP[themeId];
    if (!t) return;
    setState((prev) => ({
      ...prev,
      themeId: t.id,
      screenId: t.defaultScreenId,
      clockStyle: t.defaultClockStyle,
      filters: { ...DEFAULT_VISUAL_FILTERS, ...t.defaultFilters },
    }));
  }, []);

  const selectProtocol = useCallback((protoId) => {
    const nextProto = PROTOCOL_MAP[protoId] || POMODORO_PROTOCOLS[0];
    setIsRunning(false);
    targetEndTimestampRef.current = null;
    stopwatchOriginRef.current = null;
    setPhase('focus');
    setCycleBlock(1);
    const nextMs = getProtocolFocusMs(nextProto, stateRef.current.customFocusMin);
    setDurationMs(nextMs);
    setDisplayMs(nextMs);
    remainingSnapshotRef.current = nextMs;
    lastTickSecondRef.current = Math.ceil(nextMs / 1000);
    setState((prev) => ({ ...prev, protocolId: nextProto.id }));
  }, []);

  useEffect(() => {
    if (state.protocolId === 'custom' && !isRunning) {
      const ms =
        phase === 'focus'
          ? state.customFocusMin * 60 * 1000
          : state.customBreakMin * 60 * 1000;
      setDurationMs(ms);
      setDisplayMs(ms);
      remainingSnapshotRef.current = ms;
    }
  }, [state.protocolId, state.customFocusMin, state.customBreakMin, phase, isRunning]);

  const handleToggleStartPause = () => {
    soundEngine.ensureContext();
    const isStopwatch = protocol.mode === 'stopwatch' && phase === 'focus';

    if (isRunning) {
      if (isStopwatch && stopwatchOriginRef.current !== null) {
        const elapsed = Math.max(0, Date.now() - stopwatchOriginRef.current);
        remainingSnapshotRef.current = elapsed;
        setDisplayMs(elapsed);
      } else if (targetEndTimestampRef.current !== null) {
        const rem = Math.max(0, targetEndTimestampRef.current - Date.now());
        remainingSnapshotRef.current = rem;
        setDisplayMs(rem);
      }
      targetEndTimestampRef.current = null;
      stopwatchOriginRef.current = null;
      setIsRunning(false);
    } else {
      if (isStopwatch) {
        stopwatchOriginRef.current = Date.now() - remainingSnapshotRef.current;
        lastTickSecondRef.current = Math.floor(remainingSnapshotRef.current / 1000);
      } else {
        const startMs =
          remainingSnapshotRef.current > 0
            ? remainingSnapshotRef.current
            : getProtocolFocusMs(protocol, state.customFocusMin);
        if (remainingSnapshotRef.current <= 0) {
          setDurationMs(startMs);
          setDisplayMs(startMs);
          remainingSnapshotRef.current = startMs;
        }
        targetEndTimestampRef.current = Date.now() + startMs;
        lastTickSecondRef.current = Math.ceil(startMs / 1000);
      }
      setIsRunning(true);
    }
  };

  // Hero button acts as START/PAUSE in Clock Mode, or OK/SELECT in LOG/SYS Menu Mode
  const handleHeroPress = () => {
    if (screenMode !== 'clock') {
      menuSelectHandlerRef.current?.();
      return;
    }
    handleToggleStartPause();
  };

  // Vertical knurled wheel context behavior:
  // - Menu Mode: scrolls highlighted menu cursor up/down
  // - Clock Mode (Idle): scrolls Focus minutes (5-90)
  // - Clock Mode (Running): adjusts Ambience Radio volume
  const handleWheelStep = (dir) => {
    if (screenMode !== 'clock') {
      menuWheelHandlerRef.current?.(dir);
      return;
    }

    if (isRunning) {
      const nextVol = Math.min(
        1,
        Math.max(0, Math.round((state.volumes.radio + dir * 0.05) * 20) / 20)
      );
      const nextVolumes = { ...state.volumes, radio: nextVol };
      soundEngine.setVolumes(nextVolumes);
      updateState({
        volumes: nextVolumes,
        radioEnabled: nextVol > 0 ? true : false,
      });
      return;
    }

    // Idle clock mode: adjust minutes (5-90)
    if (protocol.mode === 'stopwatch' && phase === 'focus') return;
    const minMs = 5 * 60_000;
    const maxMs = 90 * 60_000;
    const nextMs = Math.min(maxMs, Math.max(minMs, remainingSnapshotRef.current + dir * 60_000));
    remainingSnapshotRef.current = nextMs;
    setDurationMs(nextMs);
    setDisplayMs(nextMs);
    const mins = Math.round(nextMs / 60_000);
    if (state.protocolId === 'custom') {
      if (phase === 'focus') updateState({ customFocusMin: mins });
      else updateState({ customBreakMin: Math.min(60, mins) });
    }
  };

  const handleResetTimer = () => {
    soundEngine.playKeyPress(false);
    setIsRunning(false);
    targetEndTimestampRef.current = null;
    stopwatchOriginRef.current = null;
    const ms =
      phase === 'focus'
        ? getProtocolFocusMs(protocol, state.customFocusMin)
        : getProtocolBreakMs(protocol, state.customBreakMin, cycleBlock);
    setDurationMs(ms);
    setDisplayMs(ms);
    remainingSnapshotRef.current = ms;
    lastTickSecondRef.current = Math.ceil(ms / 1000);
  };

  const handleSkipPhase = () => {
    soundEngine.playKeyPress(false);
    const isStopwatch = protocol.mode === 'stopwatch' && phase === 'focus';
    if (isStopwatch) {
      const elapsed =
        isRunning && stopwatchOriginRef.current !== null
          ? Date.now() - stopwatchOriginRef.current
          : remainingSnapshotRef.current;
      if (elapsed >= 60_000) {
        handlePhaseComplete('focus', elapsed);
        return;
      }
    }

    setIsRunning(false);
    targetEndTimestampRef.current = null;
    stopwatchOriginRef.current = null;

    if (phase === 'focus') {
      const brkMs = getProtocolBreakMs(protocol, state.customBreakMin, cycleBlock);
      setPhase('break');
      setDurationMs(brkMs);
      setDisplayMs(brkMs);
      remainingSnapshotRef.current = brkMs;
    } else {
      const nextBlock = cycleBlock >= protocol.cyclesBeforeLong ? 1 : cycleBlock + 1;
      setCycleBlock(nextBlock);
      const focMs = getProtocolFocusMs(protocol, state.customFocusMin);
      setPhase('focus');
      setDurationMs(focMs);
      setDisplayMs(focMs);
      remainingSnapshotRef.current = focMs;
    }
  };

  const handleToggleHabit = (idx) => {
    const today = getLocalDateKey();
    const yesterday = getPreviousDateKey(today);
    setState((prev) => {
      const reconciled = reconcileMidnightHabits(prev);
      const habits = reconciled.habits.map((h, i) => {
        if (i !== idx) return h;
        const nextChecked = !h.checked;
        let nextStreak = h.streak || 0;
        let nextLast = h.lastCompletedDate;
        if (nextChecked) {
          if (h.lastCompletedDate !== today) {
            nextStreak = h.lastCompletedDate === yesterday ? nextStreak + 1 : 1;
            nextLast = today;
          }
        } else if (h.lastCompletedDate === today) {
          nextStreak = Math.max(0, nextStreak - 1);
          nextLast = nextStreak > 0 ? yesterday : null;
        }
        return { ...h, checked: nextChecked, streak: nextStreak, lastCompletedDate: nextLast };
      });
      return { ...reconciled, habits };
    });
  };

  const handleExportSave = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chrono-01-save-${getLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSave = (parsed) => {
    const sanitized = sanitizeImportedState(parsed);
    setState(sanitized);
    const nextProto = PROTOCOL_MAP[sanitized.protocolId] || POMODORO_PROTOCOLS[0];
    setIsRunning(false);
    targetEndTimestampRef.current = null;
    stopwatchOriginRef.current = null;
    setPhase('focus');
    const ms = getProtocolFocusMs(nextProto, sanitized.customFocusMin);
    setDurationMs(ms);
    setDisplayMs(ms);
    remainingSnapshotRef.current = ms;
  };

  const handleFactoryReset = () => {
    const fresh = createDefaultState();
    setState(fresh);
    setIsRunning(false);
    targetEndTimestampRef.current = null;
    stopwatchOriginRef.current = null;
    setPhase('focus');
    setCycleBlock(1);
    const ms = getProtocolFocusMs(POMODORO_PROTOCOLS[0], fresh.customFocusMin);
    setDurationMs(ms);
    setDisplayMs(ms);
    remainingSnapshotRef.current = ms;
    soundEngine.stopRadio();
  };

  // Telemetry derivations
  const activeMission = state.missions[state.activeMissionIndex] || state.missions[0];

  const progress = useMemo(() => {
    if (protocol.mode === 'stopwatch' && phase === 'focus') {
      return Math.min(1, (displayMs % 3_600_000) / 3_600_000);
    }
    if (durationMs <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - displayMs / durationMs));
  }, [displayMs, durationMs, phase, protocol.mode]);

  const protocolLabel =
    protocol.id === 'custom'
      ? `CUSTOM ${String(state.customFocusMin).padStart(2, '0')}:${String(state.customBreakMin).padStart(2, '0')}`
      : protocol.label;

  const cycleText =
    phase === 'focus'
      ? protocol.mode === 'stopwatch'
        ? `FLOW +${Math.max(1, Math.round((displayMs * 0.2) / 60000))}M`
        : `BLK ${cycleBlock}/${protocol.cyclesBeforeLong}`
      : `BREAK ${cycleBlock}/${protocol.cyclesBeforeLong}`;

  const ledStatusClass = !isRunning
    ? 'led-standby'
    : phase === 'focus'
      ? 'led-focus'
      : 'led-break';

  const wheelContextLabel =
    screenMode !== 'clock' ? 'MENU' : isRunning ? 'VOL' : 'TIME';

  const wheelValueLabel =
    screenMode !== 'clock'
      ? 'NAV'
      : isRunning
        ? `${Math.round(state.volumes.radio * 100)}%`
        : `${String(Math.round(displayMs / 60000)).padStart(2, '0')}M`;

  const heroLabel =
    screenMode !== 'clock' ? 'OK' : isRunning ? 'PAUSE' : 'START';

  const heroSubLabel =
    screenMode !== 'clock' ? 'SELECT' : isRunning ? (phase === 'focus' ? 'FOCUS' : 'BREAK') : 'CHRONO';

  const lcdFilterClasses = [
    'giant-lcd-screen',
    `scanlines-${state.filters.scanlines}`,
    state.filters.pixelGrid ? 'has-pixel-grid' : '',
    state.filters.paperGrain ? 'has-paper-grain' : '',
    state.filters.glassGlare ? 'has-glass-glare' : '',
    screenPalette.isLight ? 'is-light-screen' : 'is-dark-screen',
  ]
    .filter(Boolean)
    .join(' ');

  const hardwareStyle = {
    '--ch-top': theme.chassisTop,
    '--ch-base': theme.chassisBase,
    '--ch-bottom': theme.chassisBottom,
    '--ch-edge': theme.chassisEdge,
    '--seam-line': theme.seamLine,
    '--bezel-bg': theme.bezelBg,
    '--bezel-inner': theme.bezelInner,
    '--bezel-ring': theme.bezelRing,
    '--key-top': theme.keyTop,
    '--key-base': theme.keyBase,
    '--key-bottom': theme.keyBottom,
    '--key-text': theme.keyText,
    '--hero-top': theme.heroTop,
    '--hero-base': theme.heroBase,
    '--hero-bottom': theme.heroBottom,
    '--hero-text': theme.heroText,
    '--hero-glow': theme.heroGlow,
    '--ink-primary': theme.inkPrimary,
    '--ink-muted': theme.inkMuted,
    '--metal-light': theme.metalLight,
    '--metal-mid': theme.metalMid,
    '--metal-dark': theme.metalDark,
    '--grain-opacity': theme.grainOpacity,
    '--specular': theme.specular,
    '--backdrop': theme.backdrop,
    '--scr-bg': screenPalette.bg,
    '--scr-bg-deep': screenPalette.bgDeep,
    '--scr-fg': screenPalette.fg,
    '--scr-fg-dim': screenPalette.fgDim,
    '--scr-accent': screenPalette.accent,
    '--scr-ghost': screenPalette.ghost,
    '--scr-shadow': screenPalette.shadow,
    '--scr-grid-gap': screenPalette.gridGap,
    '--scr-glow': screenPalette.glow,
  };

  return (
    <div className="viewport-stage" style={hardwareStyle}>
      <main
        className={`desk-chassis surface-${theme.surface}`}
        aria-label="CHRONO-01 Horizontal Desk Chronograph"
      >
        {/* Subtle Material Grain & Specular Rim */}
        <div className="chassis-grain-layer" aria-hidden="true" />
        <div className="chassis-edge-highlight" aria-hidden="true" />

        {/* Corner Machined Hex Screws */}
        <span className="hex-screw hex-tl" aria-hidden="true" />
        <span className="hex-screw hex-tr" aria-hidden="true" />
        <span className="hex-screw hex-bl" aria-hidden="true" />
        <span className="hex-screw hex-br" aria-hidden="true" />

        {/* ================================================================ */}
        {/* 1. TOP SLIM HEADER BAR                                           */}
        {/* ================================================================ */}
        <header className="slim-header-bar">
          <div className="header-brand">
            <h1 className="brand-wordmark">CHRONO-01</h1>
          </div>

          <div className="header-controls">
            <button
              type="button"
              className={`pill-key ${screenMode === 'log' ? 'is-active' : ''}`}
              onPointerDown={() => soundEngine.playKeyPress(false)}
              onPointerUp={() => soundEngine.playKeyRelease(false)}
              onClick={() => switchScreenMode('log')}
            >
              LOG
            </button>
            <button
              type="button"
              className={`pill-key ${screenMode === 'sys' ? 'is-active' : ''}`}
              onPointerDown={() => soundEngine.playKeyPress(false)}
              onPointerUp={() => soundEngine.playKeyRelease(false)}
              onClick={() => switchScreenMode('sys')}
            >
              SYS
            </button>
            <span
              className={`status-led-dome ${ledStatusClass}`}
              role="status"
              aria-label={isRunning ? (phase === 'focus' ? 'Focus Active' : 'Break Active') : 'Standby'}
              title={isRunning ? (phase === 'focus' ? 'Focus Active' : 'Break Active') : 'Standby'}
            />
          </div>
        </header>

        {/* ================================================================ */}
        {/* MAIN TWO-ZONE BODY: LEFT ~70% GIANT LCD / RIGHT ~30% CONTROLS    */}
        {/* ================================================================ */}
        <div className="chassis-body-split">
          {/* 2. LEFT MAIN STAGE (~70%): THE SINGLE UNIFIED GIANT RECESSED LCD */}
          <section className="lcd-stage-column" aria-label="Unified Recessed LCD Viewport">
            <div className="giant-lcd-bezel">
              <div className={lcdFilterClasses}>
                <div key={lcdBlinkKey} className="lcd-viewport-inner lcd-refresh-blink">
                  {screenMode === 'clock' && (
                    <ClockBay
                      clockStyle={state.clockStyle}
                      displayMs={displayMs}
                      progress={progress}
                      isRunning={isRunning}
                      phaseLabel={phase === 'focus' ? 'FOCUS' : 'BREAK'}
                      protocolLabel={protocolLabel}
                      cycleText={cycleText}
                      mission={activeMission}
                      missionIndex={state.activeMissionIndex}
                      station={station}
                      radioEnabled={state.radioEnabled}
                      onToggleRadio={() => {
                        soundEngine.playToggleSwitch(!state.radioEnabled);
                        updateState({ radioEnabled: !state.radioEnabled });
                      }}
                      onSkipPhase={handleSkipPhase}
                      onResetTimer={handleResetTimer}
                      isFlowtimeFocus={protocol.mode === 'stopwatch' && phase === 'focus'}
                      screenPalette={screenPalette}
                    />
                  )}

                  {screenMode === 'log' && (
                    <LcdLogMenu
                      missions={state.missions}
                      activeMissionIndex={state.activeMissionIndex}
                      onSelectMission={(idx) => updateState({ activeMissionIndex: idx })}
                      onUpdateMissionTitle={(idx, title) =>
                        setState((prev) => ({
                          ...prev,
                          missions: prev.missions.map((m, i) => (i === idx ? { ...m, title } : m)),
                        }))
                      }
                      onToggleMissionDone={(idx) =>
                        setState((prev) => ({
                          ...prev,
                          missions: prev.missions.map((m, i) =>
                            i === idx
                              ? { ...m, done: !m.done, stampedAt: !m.done ? new Date().toISOString() : null }
                              : m
                          ),
                        }))
                      }
                      onClearDoneMissions={() =>
                        setState((prev) => ({
                          ...prev,
                          missions: prev.missions.map((m) => ({ ...m, done: false, stampedAt: null })),
                        }))
                      }
                      habits={state.habits}
                      onToggleHabit={handleToggleHabit}
                      onUpdateHabitLabel={(idx, label) =>
                        setState((prev) => ({
                          ...prev,
                          habits: prev.habits.map((h, i) => (i === idx ? { ...h, label } : h)),
                        }))
                      }
                      dailyStats={state.dailyStats}
                      onClose={() => switchScreenMode('clock')}
                      registerWheelHandler={registerWheelHandler}
                      registerSelectHandler={registerSelectHandler}
                    />
                  )}

                  {screenMode === 'sys' && (
                    <LcdSysMenu
                      state={state}
                      onApplyFullTheme={applyFullTheme}
                      onUpdateState={updateState}
                      onSelectProtocol={selectProtocol}
                      onExportSave={handleExportSave}
                      onImportSave={handleImportSave}
                      onFactoryReset={handleFactoryReset}
                      onClose={() => switchScreenMode('clock')}
                      registerWheelHandler={registerWheelHandler}
                      registerSelectHandler={registerSelectHandler}
                    />
                  )}
                </div>

                {/* Optical / Surface Glass Overlays */}
                <div className="screen-overlay-scanlines" aria-hidden="true" />
                <div className="screen-overlay-grid" aria-hidden="true" />
                <div className="screen-overlay-grain" aria-hidden="true" />
                <div className="screen-overlay-glare" aria-hidden="true" />
                <div className="screen-overlay-vignette" aria-hidden="true" />
              </div>
            </div>
          </section>

          {/* 3. RIGHT CONTROL COLUMN (~30%): WHEEL + HERO BUTTON + SPEAKER */}
          <aside className="right-control-column" aria-label="Hardware Control Column">
            {/* Top: Machined Vertical Knurled Metal Scroll Wheel */}
            <VerticalWheel
              onStep={handleWheelStep}
              contextLabel={wheelContextLabel}
              valueLabel={wheelValueLabel}
            />

            {/* Middle: Bold Softly Beveled Hero START / PAUSE / OK Button */}
            <button
              type="button"
              className={`hero-start-key ${isRunning && screenMode === 'clock' ? 'is-running' : ''}`}
              onPointerDown={() => soundEngine.playKeyPress(true)}
              onPointerUp={() => soundEngine.playKeyRelease(true)}
              onClick={handleHeroPress}
            >
              <span className="hero-indicator-bar" aria-hidden="true" />
              <span className="hero-key-label">{heroLabel}</span>
              <span className="hero-key-sub">{heroSubLabel}</span>
            </button>

            {/* Bottom: Quiet Minimalist Grid of Machined Speaker Pinholes */}
            <div className="speaker-pinhole-grid" aria-hidden="true">
              {Array.from({ length: 36 }, (_, i) => (
                <span key={i} className="pinhole-dot" />
              ))}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
