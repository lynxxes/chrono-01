import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CHASSIS_THEMES } from '../data/themes';
import { SCREEN_PALETTES } from '../data/screens';
import {
  CHIME_OPTIONS,
  CLOCK_STYLES,
  POMODORO_PROTOCOLS,
  TICK_PROFILES,
} from '../data/protocols';
import { AMBIENCE_STATIONS } from '../audio/ambienceStations';
import { soundEngine } from '../audio/soundEngine';

const SYS_SECTIONS = [
  { id: 'theme', label: 'THEME' },
  { id: 'mix', label: 'MIX' },
  { id: 'protocol', label: 'PROTO' },
  { id: 'radio', label: 'RADIO' },
  { id: 'audio', label: 'AUDIO' },
  { id: 'data', label: 'DATA' },
];

export default function LcdSysMenu({
  state,
  onApplyFullTheme,
  onUpdateState,
  onSelectProtocol,
  onExportSave,
  onImportSave,
  onFactoryReset,
  onClose,
  registerWheelHandler,
  registerSelectHandler,
}) {
  const [section, setSection] = useState('theme');
  const [cursor, setCursor] = useState(() =>
    Math.max(0, CHASSIS_THEMES.findIndex((t) => t.id === state.themeId))
  );
  const [importMsg, setImportMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef(null);
  const bodyRef = useRef(null);

  // Build unified selectable list for each section so the vertical wheel + OK button control everything seamlessly
  const mixItems = useMemo(
    () => [
      ...CLOCK_STYLES.map((cs) => ({ kind: 'clock', id: cs.id, code: `CLK ${cs.code}`, label: cs.name })),
      ...SCREEN_PALETTES.map((sp) => ({ kind: 'screen', id: sp.id, code: `SCR ${sp.code}`, label: sp.name })),
      { kind: 'filter', key: 'scanlines', code: 'FLT 01', label: `SCANLINES: ${state.filters.scanlines.toUpperCase()}` },
      { kind: 'filter', key: 'pixelGrid', code: 'FLT 02', label: `PIXEL MATRIX GRID: ${state.filters.pixelGrid ? 'ON' : 'OFF'}` },
      { kind: 'filter', key: 'paperGrain', code: 'FLT 03', label: `PAPER / GRAIN: ${state.filters.paperGrain ? 'ON' : 'OFF'}` },
      { kind: 'filter', key: 'glassGlare', code: 'FLT 04', label: `GLASS GLARE: ${state.filters.glassGlare ? 'ON' : 'OFF'}` },
    ],
    [state.filters]
  );

  const audioItems = useMemo(
    () => [
      { kind: 'tickToggle', code: 'TIC', label: `CLOCK TICKS: ${state.tickEnabled ? 'ON' : 'MUTED'}` },
      ...TICK_PROFILES.map((tp) => ({ kind: 'tick', id: tp.id, code: `T-${tp.code}`, label: tp.name })),
      ...CHIME_OPTIONS.map((ch) => ({ kind: 'chime', id: ch.id, code: `C-${ch.code}`, label: `CHIME: ${ch.name}` })),
      { kind: 'boot', code: 'OPT', label: `BOOT JINGLE: ${state.bootJingleEnabled ? 'ON' : 'OFF'}` },
      { kind: 'hum', code: 'OPT', label: `POWER HUM 60HZ: ${state.powerHumEnabled ? 'ON' : 'OFF'}` },
    ],
    [state.tickEnabled, state.bootJingleEnabled, state.powerHumEnabled]
  );

  const itemCount =
    section === 'theme'
      ? CHASSIS_THEMES.length
      : section === 'mix'
        ? mixItems.length
        : section === 'protocol'
          ? POMODORO_PROTOCOLS.length
          : section === 'radio'
            ? AMBIENCE_STATIONS.length + 1
            : section === 'audio'
              ? audioItems.length
              : 3;

  useEffect(() => {
    if (section === 'theme') {
      setCursor(Math.max(0, CHASSIS_THEMES.findIndex((t) => t.id === state.themeId)));
    } else if (section === 'protocol') {
      setCursor(Math.max(0, POMODORO_PROTOCOLS.findIndex((p) => p.id === state.protocolId)));
    } else if (section === 'radio') {
      setCursor(state.stationIndex + 1);
    } else {
      setCursor(0);
    }
  }, [section]);

  useEffect(() => {
    const el = bodyRef.current?.querySelector(`[data-cursor-idx="${cursor}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [cursor, section]);

  const executeItem = (idx) => {
    if (section === 'theme') {
      const t = CHASSIS_THEMES[idx];
      if (t) {
        soundEngine.playKeyPress(false);
        onApplyFullTheme(t.id);
      }
      return;
    }

    if (section === 'mix') {
      const item = mixItems[idx];
      if (!item) return;
      soundEngine.playKeyPress(false);
      if (item.kind === 'clock') {
        onUpdateState({ clockStyle: item.id });
      } else if (item.kind === 'screen') {
        onUpdateState({ screenId: item.id });
      } else if (item.kind === 'filter') {
        if (item.key === 'scanlines') {
          const order = ['off', 'subtle', 'heavy'];
          const next = order[(order.indexOf(state.filters.scanlines) + 1) % order.length];
          onUpdateState({ filters: { ...state.filters, scanlines: next } });
        } else {
          onUpdateState({ filters: { ...state.filters, [item.key]: !state.filters[item.key] } });
        }
      }
      return;
    }

    if (section === 'protocol') {
      const p = POMODORO_PROTOCOLS[idx];
      if (p) {
        soundEngine.playKeyPress(false);
        onSelectProtocol(p.id);
      }
      return;
    }

    if (section === 'radio') {
      if (idx === 0) {
        const next = !state.radioEnabled;
        soundEngine.playToggleSwitch(next);
        onUpdateState({ radioEnabled: next });
      } else {
        const stnIdx = idx - 1;
        soundEngine.playRollerDetent(1.2);
        onUpdateState({ stationIndex: stnIdx, radioEnabled: true });
      }
      return;
    }

    if (section === 'audio') {
      const item = audioItems[idx];
      if (!item) return;
      if (item.kind === 'tickToggle') {
        const next = !state.tickEnabled;
        soundEngine.playToggleSwitch(next);
        onUpdateState({ tickEnabled: next });
      } else if (item.kind === 'tick') {
        onUpdateState({ tickProfile: item.id, tickEnabled: item.id !== 'silent' });
        soundEngine.playTick(item.id, 0);
      } else if (item.kind === 'chime') {
        onUpdateState({ chimeId: item.id });
        soundEngine.playCompletionChime(item.id);
      } else if (item.kind === 'boot') {
        const next = !state.bootJingleEnabled;
        onUpdateState({ bootJingleEnabled: next });
        if (next) soundEngine.playBootJingle();
      } else if (item.kind === 'hum') {
        const next = !state.powerHumEnabled;
        soundEngine.playToggleSwitch(next);
        soundEngine.setPowerHum(next);
        onUpdateState({ powerHumEnabled: next });
      }
      return;
    }

    if (section === 'data') {
      if (idx === 0) {
        soundEngine.playKeyPress(true);
        onExportSave();
      } else if (idx === 1) {
        soundEngine.playKeyPress(false);
        fileInputRef.current?.click();
      } else if (idx === 2) {
        if (!confirmReset) {
          soundEngine.playKeyPress(false);
          setConfirmReset(true);
        } else {
          soundEngine.playMissionStamp();
          setConfirmReset(false);
          onFactoryReset();
        }
      }
    }
  };

  // Connect physical vertical knurled wheel to cursor (with instant live theme preview!)
  useEffect(() => {
    return registerWheelHandler((dir) => {
      setCursor((prev) => {
        const next = (prev - dir + itemCount) % itemCount;
        if (section === 'theme' && CHASSIS_THEMES[next]) {
          onApplyFullTheme(CHASSIS_THEMES[next].id);
        }
        return next;
      });
    });
  }, [registerWheelHandler, itemCount, section, onApplyFullTheme]);

  // Connect physical hero button ("OK / SELECT")
  useEffect(() => {
    return registerSelectHandler(() => {
      executeItem(cursor);
    });
  });

  const setVolume = (ch, val) => {
    const next = { ...state.volumes, [ch]: val };
    soundEngine.setVolumes(next);
    onUpdateState({ volumes: next });
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      onImportSave(parsed);
      soundEngine.playMissionStamp();
      setImportMsg('SAVE IMPORTED OK');
    } catch {
      setImportMsg('INVALID JSON FILE');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="lcd-bios-menu" aria-label="SYS Hardware Configuration Menu inside LCD">
      <div className="lcd-bios-bar">
        <span className="lcd-bios-title">SYS // BIOS</span>
        <div className="lcd-bios-tabs" role="tablist">
          {SYS_SECTIONS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={section === s.id}
              className={`lcd-bios-tab ${section === s.id ? 'is-active' : ''}`}
              onClick={() => {
                soundEngine.playKeyPress(false);
                setSection(s.id);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="lcd-bios-exit"
          onClick={() => {
            soundEngine.playKeyPress(false);
            onClose();
          }}
        >
          ESC
        </button>
      </div>

      <div className="lcd-bios-body" ref={bodyRef}>
        {/* 1. 32 COMPLETE DEVICE THEMES */}
        {section === 'theme' && (
          <div className="lcd-bios-list">
            {CHASSIS_THEMES.map((t, idx) => {
              const isCursor = cursor === idx;
              const isActive = state.themeId === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  data-cursor-idx={idx}
                  className={`lcd-row lcd-row-btn ${isCursor ? 'is-cursor' : ''} ${
                    isActive ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setCursor(idx);
                    executeItem(idx);
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{t.code}</span>
                  <span className="lcd-row-main">{t.name}</span>
                  <span className="lcd-row-meta">{t.subtitle}</span>
                  {isActive && <span className="lcd-row-tag">ACT</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 2. MIX & MATCH (CLOCK, SCREEN, FILTERS) */}
        {section === 'mix' && (
          <div className="lcd-bios-list">
            {mixItems.map((item, idx) => {
              const isCursor = cursor === idx;
              const isActive =
                (item.kind === 'clock' && state.clockStyle === item.id) ||
                (item.kind === 'screen' && state.screenId === item.id);
              return (
                <button
                  key={`${item.kind}-${item.id || item.key}`}
                  type="button"
                  data-cursor-idx={idx}
                  className={`lcd-row lcd-row-btn ${isCursor ? 'is-cursor' : ''} ${
                    isActive ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setCursor(idx);
                    executeItem(idx);
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{item.code}</span>
                  <span className="lcd-row-main">{item.label}</span>
                  {isActive && <span className="lcd-row-tag">ACT</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 3. 8 POMODORO PROTOCOLS */}
        {section === 'protocol' && (
          <div className="lcd-bios-list">
            {POMODORO_PROTOCOLS.map((p, idx) => {
              const isCursor = cursor === idx;
              const isActive = state.protocolId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-cursor-idx={idx}
                  className={`lcd-row lcd-row-btn ${isCursor ? 'is-cursor' : ''} ${
                    isActive ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setCursor(idx);
                    executeItem(idx);
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{p.code}</span>
                  <span className="lcd-row-main">{p.name}</span>
                  <span className="lcd-row-meta">{p.label}</span>
                  {isActive && <span className="lcd-row-tag">ACT</span>}
                </button>
              );
            })}

            <div className="lcd-custom-row">
              <span>CUSTOM DIAL:</span>
              <div className="lcd-stepper">
                <span>FOC</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playRollerDetent(1);
                    onUpdateState({ customFocusMin: Math.max(5, state.customFocusMin - 1) });
                  }}
                >
                  -
                </button>
                <strong>{state.customFocusMin}M</strong>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playRollerDetent(1);
                    onUpdateState({ customFocusMin: Math.min(90, state.customFocusMin + 1) });
                  }}
                >
                  +
                </button>
              </div>
              <div className="lcd-stepper">
                <span>BRK</span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playRollerDetent(1);
                    onUpdateState({ customBreakMin: Math.max(1, state.customBreakMin - 1) });
                  }}
                >
                  -
                </button>
                <strong>{state.customBreakMin}M</strong>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playRollerDetent(1);
                    onUpdateState({ customBreakMin: Math.min(60, state.customBreakMin + 1) });
                  }}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4. 12 PROCEDURAL 16-BIT AMBIENCE RADIO STATIONS */}
        {section === 'radio' && (
          <div className="lcd-bios-list">
            <div className="lcd-vol-strip">
              <span>RADIO VOL {Math.round(state.volumes.radio * 100)}%</span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(state.volumes.radio * 100)}
                onChange={(e) => setVolume('radio', Number(e.target.value) / 100)}
                className="lcd-range"
              />
            </div>

            <button
              type="button"
              data-cursor-idx={0}
              className={`lcd-row lcd-row-btn ${cursor === 0 ? 'is-cursor' : ''}`}
              onClick={() => {
                setCursor(0);
                executeItem(0);
              }}
            >
              <span className="lcd-row-arrow">{cursor === 0 ? '▸' : ' '}</span>
              <span className="lcd-row-code">PWR</span>
              <span className="lcd-row-main">AMBIENCE RADIO POWER</span>
              <span className="lcd-row-tag">{state.radioEnabled ? 'ON' : 'OFF'}</span>
            </button>

            {AMBIENCE_STATIONS.map((stn, idx) => {
              const rowIdx = idx + 1;
              const isCursor = cursor === rowIdx;
              const isActive = state.stationIndex === idx && state.radioEnabled;
              return (
                <button
                  key={stn.id}
                  type="button"
                  data-cursor-idx={rowIdx}
                  className={`lcd-row lcd-row-btn ${isCursor ? 'is-cursor' : ''} ${
                    isActive ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setCursor(rowIdx);
                    executeItem(rowIdx);
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{stn.freq}</span>
                  <span className="lcd-row-main">
                    {stn.code} // {stn.name}
                  </span>
                  {isActive && <span className="lcd-row-tag">AIR</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 5. TICKS, FOLEY & COMPLETION CHIMES */}
        {section === 'audio' && (
          <div className="lcd-bios-list">
            <div className="lcd-vol-grid">
              <label className="lcd-vol-strip">
                <span>FOLEY {Math.round(state.volumes.foley * 100)}%</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(state.volumes.foley * 100)}
                  onChange={(e) => setVolume('foley', Number(e.target.value) / 100)}
                  className="lcd-range"
                />
              </label>
              <label className="lcd-vol-strip">
                <span>TICKS {Math.round(state.volumes.ticks * 100)}%</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(state.volumes.ticks * 100)}
                  onChange={(e) => setVolume('ticks', Number(e.target.value) / 100)}
                  className="lcd-range"
                />
              </label>
            </div>

            {audioItems.map((item, idx) => {
              const isCursor = cursor === idx;
              const isActive =
                (item.kind === 'tick' && state.tickProfile === item.id) ||
                (item.kind === 'chime' && state.chimeId === item.id);
              return (
                <button
                  key={`${item.kind}-${item.id || idx}`}
                  type="button"
                  data-cursor-idx={idx}
                  className={`lcd-row lcd-row-btn ${isCursor ? 'is-cursor' : ''} ${
                    isActive ? 'is-selected' : ''
                  }`}
                  onClick={() => {
                    setCursor(idx);
                    executeItem(idx);
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{item.code}</span>
                  <span className="lcd-row-main">{item.label}</span>
                  {isActive && <span className="lcd-row-tag">ACT</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* 6. DATA PERSISTENCE & JSON BACKUP */}
        {section === 'data' && (
          <div className="lcd-bios-list">
            <button
              type="button"
              data-cursor-idx={0}
              className={`lcd-row lcd-row-btn ${cursor === 0 ? 'is-cursor' : ''}`}
              onClick={() => {
                setCursor(0);
                executeItem(0);
              }}
            >
              <span className="lcd-row-arrow">{cursor === 0 ? '▸' : ' '}</span>
              <span className="lcd-row-code">EXP</span>
              <span className="lcd-row-main">EXPORT SAVE (.JSON)</span>
            </button>

            <button
              type="button"
              data-cursor-idx={1}
              className={`lcd-row lcd-row-btn ${cursor === 1 ? 'is-cursor' : ''}`}
              onClick={() => {
                setCursor(1);
                executeItem(1);
              }}
            >
              <span className="lcd-row-arrow">{cursor === 1 ? '▸' : ' '}</span>
              <span className="lcd-row-code">IMP</span>
              <span className="lcd-row-main">IMPORT SAVE (.JSON)</span>
            </button>

            <button
              type="button"
              data-cursor-idx={2}
              className={`lcd-row lcd-row-btn ${cursor === 2 ? 'is-cursor' : ''}`}
              onClick={() => {
                setCursor(2);
                executeItem(2);
              }}
            >
              <span className="lcd-row-arrow">{cursor === 2 ? '▸' : ' '}</span>
              <span className="lcd-row-code">RST</span>
              <span className="lcd-row-main">
                {confirmReset ? 'CONFIRM: RESTORE FACTORY DEFAULTS' : 'FACTORY RESET UNIT'}
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleImportFile}
            />

            {importMsg && <div className="lcd-bios-notice">{importMsg}</div>}
            <div className="lcd-bios-foot-cmd">
              <span>LOCAL STORAGE AUTO-SAVE ENABLED</span>
              <span>OFFLINE PWA</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
