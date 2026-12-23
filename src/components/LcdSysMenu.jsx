import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CHASSIS_THEMES, THEME_MAP } from '../data/themes';
import { SCREEN_MAP, SCREEN_PALETTES } from '../data/screens';
import {
  CHIME_OPTIONS,
  CLOCK_STYLES,
  CLOCK_STYLE_MAP,
  POMODORO_PROTOCOLS,
  PROTOCOL_MAP,
  TICK_PROFILES,
} from '../data/protocols';
import { AMBIENCE_STATIONS } from '../audio/ambienceStations';
import { soundEngine } from '../audio/soundEngine';

function renderMonoMeter(val) {
  const filled = Math.round(Math.max(0, Math.min(1, val)) * 8);
  return `${'█'.repeat(filled)}${'░'.repeat(8 - filled)} ${String(Math.round(val * 100)).padStart(3, ' ')}%`;
}

export default function LcdSysMenu({
  state,
  onApplyFullTheme,
  onUpdateState,
  onSelectProtocol,
  onExportSave,
  onTriggerImport,
  onFactoryReset,
  importStatus,
  onClose,
  registerHardwareHandlers,
}) {
  const [cursor, setCursor] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const bodyRef = useRef(null);

  const activeTheme = THEME_MAP[state.themeId] || CHASSIS_THEMES[0];
  const activeScreen = SCREEN_MAP[state.screenId] || SCREEN_PALETTES[0];
  const activeClock = CLOCK_STYLE_MAP[state.clockStyle] || CLOCK_STYLES[0];
  const activeProtocol = PROTOCOL_MAP[state.protocolId] || POMODORO_PROTOCOLS[0];
  const activeStation = AMBIENCE_STATIONS[state.stationIndex] || AMBIENCE_STATIONS[0];
  const activeTick = TICK_PROFILES.find((t) => t.id === state.tickProfile) || TICK_PROFILES[0];
  const activeChime = CHIME_OPTIONS.find((c) => c.id === state.chimeId) || CHIME_OPTIONS[0];

  const rows = useMemo(
    () => [
      { id: 'theme', code: '01', label: 'DEVICE THEME', value: `${activeTheme.code} ${activeTheme.name}` },
      { id: 'clock', code: '02', label: 'CLOCK STYLE', value: `${activeClock.code} ${activeClock.name}` },
      { id: 'screen', code: '03', label: 'SCREEN PALETTE', value: `${activeScreen.code} ${activeScreen.name.toUpperCase()}` },
      { id: 'chassis', code: '04', label: 'CHASSIS SHELL', value: `${activeTheme.code} ${activeTheme.name}` },
      { id: 'pixelGrid', code: '05', label: 'PIXEL TEXTURE', value: state.filters.pixelGrid ? 'ON' : 'OFF' },
      { id: 'scanlines', code: '06', label: 'SCANLINES', value: state.filters.scanlines.toUpperCase() },
      { id: 'paperGrain', code: '07', label: 'SURFACE GRAIN', value: state.filters.paperGrain ? 'ON' : 'OFF' },
      { id: 'glassGlare', code: '08', label: 'GLASS SHEEN', value: state.filters.glassGlare ? 'ON' : 'OFF' },
      { id: 'protocol', code: '09', label: 'PROTOCOL', value: `${activeProtocol.code} ${activeProtocol.label}` },
      { id: 'customFocus', code: '10', label: 'CUSTOM FOCUS', value: `${state.customFocusMin} MIN` },
      { id: 'customBreak', code: '11', label: 'CUSTOM BREAK', value: `${state.customBreakMin} MIN` },
      { id: 'radioPwr', code: '12', label: 'RADIO POWER', value: state.radioEnabled ? 'ON AIR' : 'OFF' },
      { id: 'station', code: '13', label: 'RADIO STATION', value: `${activeStation.code} ${activeStation.name}` },
      { id: 'radioVol', code: '14', label: 'RADIO VOLUME', value: renderMonoMeter(state.volumes.radio) },
      { id: 'tickPwr', code: '15', label: 'CLOCK TICKS', value: state.tickEnabled ? 'ACTIVE' : 'MUTED' },
      { id: 'tickProfile', code: '16', label: 'TICK PROFILE', value: `${activeTick.code} ${activeTick.name}` },
      { id: 'tickVol', code: '17', label: 'TICK VOLUME', value: renderMonoMeter(state.volumes.ticks) },
      { id: 'foleyVol', code: '18', label: 'FOLEY VOLUME', value: renderMonoMeter(state.volumes.foley) },
      { id: 'chime', code: '19', label: 'ALERT CHIME', value: `${activeChime.code} ${activeChime.name.toUpperCase()}` },
      { id: 'bootJingle', code: '20', label: 'BOOT JINGLE', value: state.bootJingleEnabled ? 'ON' : 'OFF' },
      { id: 'powerHum', code: '21', label: '60HZ POWER HUM', value: state.powerHumEnabled ? 'ON' : 'OFF' },
      { id: 'export', code: '22', label: 'EXPORT SAVE', value: '[PRESS OK: .JSON]' },
      { id: 'import', code: '23', label: 'IMPORT SAVE', value: '[PRESS OK: .JSON]' },
      {
        id: 'reset',
        code: '24',
        label: 'FACTORY RESET',
        value: confirmReset ? '[OK AGAIN: WIPE]' : '[PRESS OK]',
      },
    ],
    [
      activeTheme,
      activeClock,
      activeScreen,
      activeProtocol,
      activeStation,
      activeTick,
      activeChime,
      state.filters,
      state.customFocusMin,
      state.customBreakMin,
      state.radioEnabled,
      state.volumes,
      state.tickEnabled,
      state.bootJingleEnabled,
      state.powerHumEnabled,
      confirmReset,
    ]
  );

  useEffect(() => {
    const el = bodyRef.current?.querySelector(`[data-cursor-idx="${cursor}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  const stepValue = (rowId, dir) => {
    const setVol = (channel, delta) => {
      const nextVal = Math.min(1, Math.max(0, Math.round((state.volumes[channel] + delta) * 20) / 20));
      const next = { ...state.volumes, [channel]: nextVal };
      soundEngine.setVolumes(next);
      onUpdateState({ volumes: next });
    };

    switch (rowId) {
      case 'theme': {
        const idx = CHASSIS_THEMES.findIndex((t) => t.id === state.themeId);
        const next = CHASSIS_THEMES[(idx + dir + CHASSIS_THEMES.length) % CHASSIS_THEMES.length];
        onApplyFullTheme(next.id);
        break;
      }
      case 'clock': {
        const idx = CLOCK_STYLES.findIndex((c) => c.id === state.clockStyle);
        const next = CLOCK_STYLES[(idx + dir + CLOCK_STYLES.length) % CLOCK_STYLES.length];
        onUpdateState({ clockStyle: next.id });
        break;
      }
      case 'screen': {
        const idx = SCREEN_PALETTES.findIndex((s) => s.id === state.screenId);
        const next = SCREEN_PALETTES[(idx + dir + SCREEN_PALETTES.length) % SCREEN_PALETTES.length];
        onUpdateState({ screenId: next.id });
        break;
      }
      case 'chassis': {
        const idx = CHASSIS_THEMES.findIndex((t) => t.id === state.themeId);
        const next = CHASSIS_THEMES[(idx + dir + CHASSIS_THEMES.length) % CHASSIS_THEMES.length];
        // Chassis shell only (keeps active screen & clock style!)
        onUpdateState({ themeId: next.id });
        break;
      }
      case 'pixelGrid':
        onUpdateState({ filters: { ...state.filters, pixelGrid: !state.filters.pixelGrid } });
        break;
      case 'scanlines': {
        const order = ['off', 'subtle', 'heavy'];
        const next = order[(order.indexOf(state.filters.scanlines) + dir + order.length) % order.length];
        onUpdateState({ filters: { ...state.filters, scanlines: next } });
        break;
      }
      case 'paperGrain':
        onUpdateState({ filters: { ...state.filters, paperGrain: !state.filters.paperGrain } });
        break;
      case 'glassGlare':
        onUpdateState({ filters: { ...state.filters, glassGlare: !state.filters.glassGlare } });
        break;
      case 'protocol': {
        const idx = POMODORO_PROTOCOLS.findIndex((p) => p.id === state.protocolId);
        const next = POMODORO_PROTOCOLS[(idx + dir + POMODORO_PROTOCOLS.length) % POMODORO_PROTOCOLS.length];
        onSelectProtocol(next.id);
        break;
      }
      case 'customFocus':
        onUpdateState({ customFocusMin: Math.min(90, Math.max(5, state.customFocusMin + dir)) });
        break;
      case 'customBreak':
        onUpdateState({ customBreakMin: Math.min(60, Math.max(1, state.customBreakMin + dir)) });
        break;
      case 'radioPwr': {
        const next = !state.radioEnabled;
        soundEngine.playToggleSwitch(next);
        onUpdateState({ radioEnabled: next });
        break;
      }
      case 'station': {
        const nextIdx = (state.stationIndex + dir + AMBIENCE_STATIONS.length) % AMBIENCE_STATIONS.length;
        onUpdateState({ stationIndex: nextIdx, radioEnabled: true });
        break;
      }
      case 'radioVol':
        setVol('radio', dir * 0.05);
        break;
      case 'tickPwr': {
        const next = !state.tickEnabled;
        soundEngine.playToggleSwitch(next);
        onUpdateState({ tickEnabled: next });
        break;
      }
      case 'tickProfile': {
        const idx = TICK_PROFILES.findIndex((t) => t.id === state.tickProfile);
        const next = TICK_PROFILES[(idx + dir + TICK_PROFILES.length) % TICK_PROFILES.length];
        onUpdateState({ tickProfile: next.id, tickEnabled: next.id !== 'silent' });
        soundEngine.playTick(next.id, 0);
        break;
      }
      case 'tickVol':
        setVol('ticks', dir * 0.05);
        break;
      case 'foleyVol':
        setVol('foley', dir * 0.05);
        break;
      case 'chime': {
        const idx = CHIME_OPTIONS.findIndex((c) => c.id === state.chimeId);
        const next = CHIME_OPTIONS[(idx + dir + CHIME_OPTIONS.length) % CHIME_OPTIONS.length];
        onUpdateState({ chimeId: next.id });
        soundEngine.playCompletionChime(next.id);
        break;
      }
      case 'bootJingle': {
        const next = !state.bootJingleEnabled;
        onUpdateState({ bootJingleEnabled: next });
        if (next) soundEngine.playBootJingle();
        break;
      }
      case 'powerHum': {
        const next = !state.powerHumEnabled;
        soundEngine.playToggleSwitch(next);
        soundEngine.setPowerHum(next);
        onUpdateState({ powerHumEnabled: next });
        break;
      }
      default:
        break;
    }
  };

  useEffect(() => {
    return registerHardwareHandlers({
      onWheel: (dir) => {
        setConfirmReset(false);
        setCursor((prev) => (prev - dir + rows.length) % rows.length);
      },
      onStepLR: (dir) => {
        const row = rows[cursor];
        if (!row) return;
        stepValue(row.id, dir);
      },
      onOk: () => {
        const row = rows[cursor];
        if (!row) return;
        if (row.id === 'export') {
          soundEngine.playKeyPress(true);
          onExportSave();
        } else if (row.id === 'import') {
          soundEngine.playKeyPress(false);
          onTriggerImport();
        } else if (row.id === 'reset') {
          if (!confirmReset) {
            soundEngine.playKeyPress(false);
            setConfirmReset(true);
          } else {
            soundEngine.playMissionStamp();
            setConfirmReset(false);
            onFactoryReset();
          }
        } else if (row.id === 'chime') {
          soundEngine.playCompletionChime(state.chimeId);
        } else {
          stepValue(row.id, 1);
        }
      },
      onBack: () => {
        setConfirmReset(false);
        soundEngine.playKeyPress(false);
        onClose();
      },
    });
  });

  return (
    <div className="lcd-bios-menu" aria-label="Passive SYS Hardware Configuration LCD">
      <div className="lcd-bios-bar">
        <span className="lcd-inv-pill">SYS // HARDWARE BIOS</span>
        <span className="lcd-bios-counter">
          ITEM {String(cursor + 1).padStart(2, '0')}/{String(rows.length).padStart(2, '0')}
        </span>
      </div>

      <div className="lcd-bios-body" ref={bodyRef}>
        <div className="lcd-bios-list">
          {rows.map((row, idx) => {
            const isCursor = cursor === idx;
            return (
              <div
                key={row.id}
                data-cursor-idx={idx}
                className={`lcd-row lcd-row-sys ${isCursor ? 'is-cursor' : ''}`}
              >
                <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                <span className="lcd-row-code">{row.code}</span>
                <span className="lcd-row-label">{row.label}</span>
                <span className="lcd-row-val">
                  {isCursor ? `◀ ${row.value} ▶` : row.value}
                </span>
              </div>
            );
          })}
        </div>
        {importStatus && <div className="lcd-bios-notice">{importStatus}</div>}
      </div>

      <div className="lcd-hw-legend" aria-hidden="true">
        <span>WHEEL: MOVE</span>
        <span>•</span>
        <span>◀▶: TAB/VAL</span>
        <span>•</span>
        <span>OK: SELECT</span>
        <span>•</span>
        <span>BK: EXIT</span>
      </div>
    </div>
  );
}
