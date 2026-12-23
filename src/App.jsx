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
  const [importStatus, setImportStatus] = useState('');

  // Minimal retro text-input prompt ONLY when renaming a Mission or Habit via physical OK
  const [textPrompt, setTextPrompt] = useState(null); // { kind: 'mission'|'habits', index, value }

  // Drift-proof timer state
  const protocol = PROTOCOL_MAP[state.protocolId] || POMODORO_PROTOCOLS[0];
  const [phase, setPhase] = useState('focus'); // 'focus' | 'break'
  const [cycleBlock, setCycleBlock] = useState(1);
  const [isRunning, setIsRunning] = useState(false);

  const initialMs = getProtocolFocusMs(protocol, state.customFocusMin);
  const [durationMs, setDurationMs] = useState(initialMs);
  const [displayMs, setDisplayMs] = useState(initialMs);

  // Refs for drift-proof timestamps, Wake Lock, BK long-press, and active menu hardware handlers
  const targetEndTimestampRef = useRef(null);
  const stopwatchOriginRef = useRef(null);
  const remainingSnapshotRef = useRef(initialMs);
  const lastTickSecondRef = useRef(Math.ceil(initialMs / 1000));
  const wakeLockRef = useRef(null);
  const menuHandlersRef = useRef(null);
  const bkHoldTimerRef = useRef(null);
  const bkHeldTriggeredRef = useRef(false);
  const fileInputRef = useRef(null);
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

  const registerHardwareHandlers = useCallback((handlers) => {
    menuHandlersRef.current = handlers;
    return () => {
      if (menuHandlersRef.current === handlers) menuHandlersRef.current = null;
    };
  }, []);

  // Persist to localStorage
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Sync browser theme-color
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.chassisBase);
  }, [theme.chassisBase]);

  // Unlock Web Audio cleanly on first user gesture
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

  useEffect(() => {
    const active =
      isRunning &&
      phase === 'focus' &&
      state.tickEnabled &&
      state.tickProfile === 'nixie-60hz';
    soundEngine.setNixieTickHum(active);
    return () => soundEngine.setNixieTickHum(false);
  }, [isRunning, phase, state.tickEnabled, state.tickProfile]);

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
      // Unsupported browser fallback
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
  // STATE UPDATERS & PHYSICAL HARDWARE ACTIONS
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

  const handleToggleStartPause = useCallback(() => {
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
  }, [isRunning, phase, protocol, state.customFocusMin]);

  const handleResetTimer = useCallback(() => {
    soundEngine.playMissionStamp();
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
  }, [cycleBlock, phase, protocol, state.customBreakMin, state.customFocusMin]);

  const handleSkipPhase = useCallback(() => {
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
  }, [cycleBlock, handlePhaseComplete, isRunning, phase, protocol, state.customBreakMin, state.customFocusMin]);

  // 1. Physical Hero START / PAUSE / OK Key
  const handleHeroPress = useCallback(() => {
    if (screenMode !== 'clock') {
      menuHandlersRef.current?.onOk?.();
      return;
    }
    handleToggleStartPause();
  }, [handleToggleStartPause, screenMode]);

  // 2. Physical Vertical Knurled Wheel
  const handleWheelStep = useCallback(
    (dir) => {
      if (screenMode !== 'clock') {
        menuHandlersRef.current?.onWheel?.(dir);
        return;
      }

      if (isRunning) {
        const nextVol = Math.min(
          1,
          Math.max(0, Math.round((stateRef.current.volumes.radio + dir * 0.05) * 20) / 20)
        );
        const nextVolumes = { ...stateRef.current.volumes, radio: nextVol };
        soundEngine.setVolumes(nextVolumes);
        updateState({
          volumes: nextVolumes,
          radioEnabled: nextVol > 0,
        });
        return;
      }

      if (protocol.mode === 'stopwatch' && phase === 'focus') return;
      const minMs = 5 * 60_000;
      const maxMs = 90 * 60_000;
      const nextMs = Math.min(maxMs, Math.max(minMs, remainingSnapshotRef.current + dir * 60_000));
      remainingSnapshotRef.current = nextMs;
      setDurationMs(nextMs);
      setDisplayMs(nextMs);
      const mins = Math.round(nextMs / 60_000);
      if (stateRef.current.protocolId === 'custom') {
        if (phase === 'focus') updateState({ customFocusMin: mins });
        else updateState({ customBreakMin: Math.min(60, mins) });
      }
    },
    [isRunning, phase, protocol.mode, screenMode, updateState]
  );

  // 3. Physical Recessed ◀ and ▶ Stepper Keys
  const handleStepperPress = useCallback(
    (dir) => {
      soundEngine.playKeyPress(false);
      if (screenMode !== 'clock') {
        menuHandlersRef.current?.onStepLR?.(dir);
        return;
      }

      // Clock Mode: ◀ cycles active Mission, ▶ cycles Ambience Radio Station (and toggles radio on/off cleanly)
      if (dir < 0) {
        setState((prev) => ({
          ...prev,
          activeMissionIndex: (prev.activeMissionIndex + 1) % prev.missions.length,
        }));
      } else {
        setState((prev) => {
          if (!prev.radioEnabled) {
            return { ...prev, radioEnabled: true };
          }
          if (prev.stationIndex === AMBIENCE_STATIONS.length - 1) {
            return { ...prev, stationIndex: 0, radioEnabled: false };
          }
          return { ...prev, stationIndex: prev.stationIndex + 1, radioEnabled: true };
        });
      }
    },
    [screenMode]
  );

  // 4. Physical Top-Right BK Pill Key (Short-press = Back/Skip, Long-press = Reset in Clock Mode)
  const handleBkPointerDown = () => {
    soundEngine.playKeyPress(false);
    bkHeldTriggeredRef.current = false;
    if (screenMode === 'clock' && !textPrompt) {
      bkHoldTimerRef.current = window.setTimeout(() => {
        bkHeldTriggeredRef.current = true;
        handleResetTimer();
      }, 550);
    }
  };

  const handleBkPointerUp = () => {
    soundEngine.playKeyRelease(false);
    if (bkHoldTimerRef.current) {
      window.clearTimeout(bkHoldTimerRef.current);
      bkHoldTimerRef.current = null;
    }
    if (bkHeldTriggeredRef.current) return;

    if (textPrompt) {
      setTextPrompt(null);
      return;
    }
    if (screenMode !== 'clock') {
      menuHandlersRef.current?.onBack?.();
      return;
    }
    handleSkipPhase();
  };

  const handleBkPointerCancel = () => {
    if (bkHoldTimerRef.current) {
      window.clearTimeout(bkHoldTimerRef.current);
      bkHoldTimerRef.current = null;
    }
  };

  // Optional desktop keyboard shortcuts mapped 1:1 to physical keys (paused while typing in rename prompt)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (textPrompt) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        soundEngine.playRollerDetent(1);
        handleWheelStep(1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        soundEngine.playRollerDetent(1);
        handleWheelStep(-1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepperPress(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepperPress(1);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        soundEngine.playKeyPress(true);
        handleHeroPress();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (screenMode !== 'clock') {
          menuHandlersRef.current?.onBack?.();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [textPrompt, handleWheelStep, handleStepperPress, handleHeroPress, screenMode]);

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
    setImportStatus('EXPORTED SAVE JSON');
  };

  const handleImportFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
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
      soundEngine.playMissionStamp();
      setImportStatus('IMPORTED SAVE JSON OK');
    } catch {
      setImportStatus('ERROR: INVALID JSON');
    } finally {
      e.target.value = '';
    }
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
    setImportStatus('FACTORY DEFAULTS RESTORED');
  };

  const handleSaveTextPrompt = (e) => {
    e.preventDefault();
    if (!textPrompt) return;
    soundEngine.playMissionStamp();
    if (textPrompt.kind === 'mission') {
      const clean = textPrompt.value.trim().toUpperCase().slice(0, 36) || `MISSION ${textPrompt.index + 1}`;
      setState((prev) => ({
        ...prev,
        missions: prev.missions.map((m, i) => (i === textPrompt.index ? { ...m, title: clean } : m)),
      }));
    } else if (textPrompt.kind === 'habits') {
      setState((prev) => ({
        ...prev,
        habits: prev.habits.map((h, i) => {
          const clean = (textPrompt.values[i] || h.label)
            .toUpperCase()
            .replace(/[^A-Z0-9-]/g, '')
            .slice(0, 4);
          return { ...h, label: clean || h.label };
        }),
      }));
    }
    setTextPrompt(null);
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
    '--scr-bg-center': screenPalette.bgCenter,
    '--scr-bg-deep': screenPalette.bgDeep,
    '--scr-fg': screenPalette.fg,
    '--scr-fg-dim': screenPalette.fgDim,
    '--scr-ghost': screenPalette.ghost,
    '--scr-shadow': screenPalette.shadow,
    '--scr-grid-gap': screenPalette.gridGap,
  };

  return (
    <div className="viewport-stage" style={hardwareStyle}>
      <main
        className={`desk-chassis surface-${theme.surface}`}
        aria-label="CHRONO-01 Horizontal Desk Chronograph"
      >
        <div className="chassis-grain-layer" aria-hidden="true" />
        <div className="chassis-edge-highlight" aria-hidden="true" />

        {/* Corner Machined Hex Screws */}
        <span className="hex-screw hex-tl" aria-hidden="true" />
        <span className="hex-screw hex-tr" aria-hidden="true" />
        <span className="hex-screw hex-bl" aria-hidden="true" />
        <span className="hex-screw hex-br" aria-hidden="true" />

        {/* ================================================================ */}
        {/* 1. TOP SLIM HEADER BAR: CHRONO-01 | LOG | SYS | BK | LED         */}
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
            <button
              type="button"
              className="pill-key"
              title="Back / Exit menu — In Clock: tap to skip phase, hold to reset"
              onPointerDown={handleBkPointerDown}
              onPointerUp={handleBkPointerUp}
              onPointerLeave={handleBkPointerCancel}
              onPointerCancel={handleBkPointerCancel}
            >
              BK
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
        {/* MAIN TWO-ZONE SPLIT: LEFT ~70% PASSIVE LCD / RIGHT ~30% CONTROLS */}
        {/* ================================================================ */}
        <div className="chassis-body-split">
          {/* 2. LEFT MAIN STAGE: 100% NON-TOUCHSCREEN PASSIVE REFLECTIVE LCD */}
          <section className="lcd-stage-column" aria-label="Passive Monochrome Reflective LCD">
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
                      screenPalette={screenPalette}
                    />
                  )}

                  {screenMode === 'log' && (
                    <LcdLogMenu
                      missions={state.missions}
                      activeMissionIndex={state.activeMissionIndex}
                      onSelectMission={(idx) => updateState({ activeMissionIndex: idx })}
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
                      onRequestRenameMission={(idx) =>
                        setTextPrompt({
                          kind: 'mission',
                          index: idx,
                          value: state.missions[idx]?.title || '',
                        })
                      }
                      habits={state.habits}
                      onToggleHabit={handleToggleHabit}
                      onRequestRenameHabit={() =>
                        setTextPrompt({
                          kind: 'habits',
                          values: state.habits.map((h) => h.label),
                        })
                      }
                      dailyStats={state.dailyStats}
                      onClose={() => switchScreenMode('clock')}
                      registerHardwareHandlers={registerHardwareHandlers}
                    />
                  )}

                  {screenMode === 'sys' && (
                    <LcdSysMenu
                      state={state}
                      onApplyFullTheme={applyFullTheme}
                      onUpdateState={updateState}
                      onSelectProtocol={selectProtocol}
                      onExportSave={handleExportSave}
                      onTriggerImport={() => fileInputRef.current?.click()}
                      onFactoryReset={handleFactoryReset}
                      importStatus={importStatus}
                      onClose={() => switchScreenMode('clock')}
                      registerHardwareHandlers={registerHardwareHandlers}
                    />
                  )}
                </div>

                {/* Passive Optical / Polarizer Overlays */}
                <div className="screen-overlay-scanlines" aria-hidden="true" />
                <div className="screen-overlay-grid" aria-hidden="true" />
                <div className="screen-overlay-grain" aria-hidden="true" />
                <div className="screen-overlay-glare" aria-hidden="true" />
                <div className="screen-overlay-vignette" aria-hidden="true" />
              </div>
            </div>
          </section>

          {/* 3. RIGHT CONTROL COLUMN (~30%): WHEEL + ◀▶ STEPPER + START/OK + SPEAKER */}
          <aside className="right-control-column" aria-label="Physical Hardware Control Column">
            {/* Top: Realistic Machined Cylindrical Diamond-Knurled Roller */}
            <VerticalWheel
              onStep={handleWheelStep}
              contextLabel={wheelContextLabel}
              valueLabel={wheelValueLabel}
            />

            {/* Middle: Compact Recessed ◀ and ▶ Matte-Beveled Stepper Keys */}
            <div className="stepper-key-pair" role="group" aria-label="Left and Right Stepper Keys">
              <button
                type="button"
                className="stepper-key"
                aria-label={screenMode === 'clock' ? 'Cycle active mission' : 'Previous tab or value'}
                onPointerUp={() => soundEngine.playKeyRelease(false)}
                onClick={() => handleStepperPress(-1)}
              >
                ◀
              </button>
              <button
                type="button"
                className="stepper-key"
                aria-label={screenMode === 'clock' ? 'Cycle ambience radio station' : 'Next tab or value'}
                onPointerUp={() => soundEngine.playKeyRelease(false)}
                onClick={() => handleStepperPress(1)}
              >
                ▶
              </button>
            </div>

            {/* Lower-Middle: Hero START / PAUSE / OK Key */}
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

        {/* Hidden file input for JSON save import triggered via physical OK in SYS */}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={handleImportFileChange}
        />
      </main>

      {/* Minimal Retro Text-Input Prompt (ONLY when renaming a Mission/Habit via physical OK) */}
      {textPrompt && (
        <div className="retro-prompt-backdrop" role="dialog" aria-modal="true" aria-label="Hardware Text Input">
          <form className="retro-prompt-box" onSubmit={handleSaveTextPrompt}>
            <div className="retro-prompt-head">
              <span>
                {textPrompt.kind === 'mission'
                  ? `RENAME OBJ ${String(textPrompt.index + 1).padStart(2, '0')}`
                  : 'RENAME HABIT LABELS (4-CHAR)'}
              </span>
              <button
                type="button"
                className="retro-prompt-btn"
                onClick={() => {
                  soundEngine.playKeyPress(false);
                  setTextPrompt(null);
                }}
              >
                BK
              </button>
            </div>

            {textPrompt.kind === 'mission' ? (
              <input
                type="text"
                autoFocus
                maxLength={36}
                className="retro-prompt-input"
                value={textPrompt.value}
                onChange={(e) =>
                  setTextPrompt((p) => ({ ...p, value: e.target.value.toUpperCase() }))
                }
              />
            ) : (
              <div className="retro-habit-inputs">
                {textPrompt.values.map((val, i) => (
                  <label key={i} className="retro-habit-field">
                    <span>H{i + 1}</span>
                    <input
                      type="text"
                      autoFocus={i === 0}
                      maxLength={4}
                      className="retro-prompt-input retro-prompt-input--short"
                      value={val}
                      onChange={(e) => {
                        const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 4);
                        setTextPrompt((p) => ({
                          ...p,
                          values: p.values.map((v, idx) => (idx === i ? clean : v)),
                        }));
                      }}
                    />
                  </label>
                ))}
              </div>
            )}

            <div className="retro-prompt-actions">
              {textPrompt.kind === 'mission' && (
                <button
                  type="button"
                  className="retro-prompt-btn"
                  onClick={() => {
                    const idx = textPrompt.index;
                    const cur = state.missions[idx];
                    if (cur && !cur.done) soundEngine.playMissionStamp();
                    else soundEngine.playKeyPress(false);
                    setState((prev) => ({
                      ...prev,
                      missions: prev.missions.map((m, i) =>
                        i === idx
                          ? { ...m, done: !m.done, stampedAt: !m.done ? new Date().toISOString() : null }
                          : m
                      ),
                    }));
                    setTextPrompt(null);
                  }}
                >
                  STAMP DONE
                </button>
              )}
              <button type="submit" className="retro-prompt-btn is-primary">
                OK / SAVE
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
