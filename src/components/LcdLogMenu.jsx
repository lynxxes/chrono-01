import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  computeDailyFocusStreak,
  getLast7DateKeys,
  getLocalDateKey,
} from '../data/storage';

const DAY_LETTERS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const LOG_TABS = [
  { id: 'missions', label: 'MISSIONS' },
  { id: 'habits', label: 'HABITS' },
  { id: 'stats', label: 'STATS' },
];

export default function LcdLogMenu({
  missions,
  activeMissionIndex,
  onSelectMission,
  onUpdateMissionTitle,
  onToggleMissionDone,
  onClearDoneMissions,
  habits,
  onToggleHabit,
  onUpdateHabitLabel,
  dailyStats,
  onClose,
  registerWheelHandler,
  registerSelectHandler,
}) {
  const [tab, setTab] = useState('missions');
  const [cursor, setCursor] = useState(activeMissionIndex);
  const [editingMissionIdx, setEditingMissionIdx] = useState(null);
  const [editingHabitIdx, setEditingHabitIdx] = useState(null);
  const listRef = useRef(null);

  const itemCount = tab === 'missions' ? missions.length : tab === 'habits' ? habits.length : 1;

  useEffect(() => {
    setCursor((c) => Math.min(Math.max(0, c), Math.max(0, itemCount - 1)));
  }, [tab, itemCount]);

  // Auto-scroll highlighted row into view when wheel moves cursor
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-cursor-idx="${cursor}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [cursor, tab]);

  // Register hardware wheel navigation
  useEffect(() => {
    return registerWheelHandler((dir) => {
      // dir +1 = wheel up (cursor -1), dir -1 = wheel down (cursor +1)
      if (tab === 'stats') {
        setTab(dir > 0 ? 'habits' : 'missions');
        return;
      }
      setCursor((prev) => (prev - dir + itemCount) % itemCount);
    });
  }, [registerWheelHandler, itemCount, tab]);

  // Register hardware hero button ("OK / SELECT")
  useEffect(() => {
    return registerSelectHandler(() => {
      if (tab === 'missions') {
        const m = missions[cursor];
        if (!m) return;
        if (activeMissionIndex !== cursor) {
          soundEngine.playKeyPress(false);
          onSelectMission(cursor);
        } else {
          if (!m.done) soundEngine.playMissionStamp();
          else soundEngine.playKeyPress(false);
          onToggleMissionDone(cursor);
        }
      } else if (tab === 'habits') {
        const h = habits[cursor];
        if (!h) return;
        soundEngine.playToggleSwitch(!h.checked);
        onToggleHabit(cursor);
      } else {
        soundEngine.playKeyPress(false);
        onClose();
      }
    });
  }, [
    registerSelectHandler,
    tab,
    cursor,
    missions,
    activeMissionIndex,
    habits,
    onSelectMission,
    onToggleMissionDone,
    onToggleHabit,
    onClose,
  ]);

  const todayKey = getLocalDateKey();
  const todayStats = dailyStats[todayKey] || { focusMinutes: 0, blocks: 0 };
  const dailyStreak = computeDailyFocusStreak(dailyStats);
  const last7Keys = getLast7DateKeys();
  const chartData = last7Keys.map((key) => {
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const entry = dailyStats[key] || { focusMinutes: 0, blocks: 0 };
    return {
      key,
      day: DAY_LETTERS[dt.getDay()],
      isToday: key === todayKey,
      minutes: entry.focusMinutes || 0,
      blocks: entry.blocks || 0,
    };
  });
  const maxMinutes = Math.max(25, ...chartData.map((d) => d.minutes));

  return (
    <div className="lcd-bios-menu" aria-label="LOG Menu inside LCD">
      {/* Top BIOS Header & Tabs */}
      <div className="lcd-bios-bar">
        <span className="lcd-bios-title">LOG // LEDGER</span>
        <div className="lcd-bios-tabs" role="tablist">
          {LOG_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`lcd-bios-tab ${tab === t.id ? 'is-active' : ''}`}
              onClick={() => {
                soundEngine.playKeyPress(false);
                setEditingMissionIdx(null);
                setEditingHabitIdx(null);
                setTab(t.id);
              }}
            >
              {t.label}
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

      {/* Scrollable LCD Body */}
      <div className="lcd-bios-body" ref={listRef}>
        {tab === 'missions' && (
          <div className="lcd-bios-list">
            {missions.map((m, idx) => {
              const isCursor = cursor === idx;
              const isActive = activeMissionIndex === idx;
              const isEditing = editingMissionIdx === idx;
              return (
                <div
                  key={m.id}
                  data-cursor-idx={idx}
                  className={`lcd-row ${isCursor ? 'is-cursor' : ''} ${m.done ? 'is-done' : ''}`}
                  onClick={() => {
                    setCursor(idx);
                    if (!isEditing) {
                      soundEngine.playKeyPress(false);
                      onSelectMission(idx);
                    }
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">
                    {isActive ? '●' : '○'} {String(idx + 1).padStart(2, '0')}
                  </span>

                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      className="lcd-inline-input"
                      value={m.title}
                      maxLength={36}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdateMissionTitle(idx, e.target.value.toUpperCase())}
                      onBlur={() => setEditingMissionIdx(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          setEditingMissionIdx(null);
                        }
                      }}
                    />
                  ) : (
                    <span className="lcd-row-main">{m.title}</span>
                  )}

                  <div className="lcd-row-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="lcd-act-btn"
                      onClick={() => {
                        soundEngine.playKeyPress(false);
                        setCursor(idx);
                        setEditingMissionIdx(isEditing ? null : idx);
                      }}
                    >
                      {isEditing ? 'OK' : 'EDIT'}
                    </button>
                    <button
                      type="button"
                      className={`lcd-act-btn ${m.done ? 'is-on' : ''}`}
                      onClick={() => {
                        setCursor(idx);
                        if (!m.done) soundEngine.playMissionStamp();
                        else soundEngine.playKeyPress(false);
                        onToggleMissionDone(idx);
                      }}
                    >
                      {m.done ? '[X]' : '[ ]'}
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="lcd-bios-foot-cmd">
              <span>WHEEL: MOVE • START: SELECT/STAMP</span>
              <button
                type="button"
                className="lcd-act-btn"
                onClick={() => {
                  soundEngine.playKeyPress(false);
                  onClearDoneMissions();
                }}
              >
                UNSTAMP ALL
              </button>
            </div>
          </div>
        )}

        {tab === 'habits' && (
          <div className="lcd-bios-list">
            {habits.map((h, idx) => {
              const isCursor = cursor === idx;
              const isEditing = editingHabitIdx === idx;
              return (
                <div
                  key={h.id}
                  data-cursor-idx={idx}
                  className={`lcd-row ${isCursor ? 'is-cursor' : ''}`}
                  onClick={() => {
                    setCursor(idx);
                    if (!isEditing) {
                      soundEngine.playToggleSwitch(!h.checked);
                      onToggleHabit(idx);
                    }
                  }}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{h.id}</span>

                  {isEditing ? (
                    <input
                      type="text"
                      autoFocus
                      className="lcd-inline-input lcd-inline-input--short"
                      value={h.label}
                      maxLength={4}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onUpdateHabitLabel(
                          idx,
                          e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 4)
                        )
                      }
                      onBlur={() => setEditingHabitIdx(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') setEditingHabitIdx(null);
                      }}
                    />
                  ) : (
                    <span className="lcd-row-main">{h.label}</span>
                  )}

                  <span className="lcd-row-meta">STK {h.streak}D</span>

                  <div className="lcd-row-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="lcd-act-btn"
                      onClick={() => {
                        soundEngine.playKeyPress(false);
                        setEditingHabitIdx(isEditing ? null : idx);
                      }}
                    >
                      {isEditing ? 'OK' : 'LBL'}
                    </button>
                    <button
                      type="button"
                      className={`lcd-act-btn ${h.checked ? 'is-on' : ''}`}
                      onClick={() => {
                        soundEngine.playToggleSwitch(!h.checked);
                        onToggleHabit(idx);
                      }}
                    >
                      {h.checked ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              );
            })}
            <div className="lcd-bios-foot-cmd">
              <span>DAILY HABITS AUTO-RESET AT 00:00 LOCAL</span>
              <span>START: TOGGLE</span>
            </div>
          </div>
        )}

        {tab === 'stats' && (
          <div className="lcd-stats-view">
            <div className="lcd-stats-kpis">
              <div className="lcd-kpi">
                <strong>{todayStats.blocks}</strong>
                <span>BLOCKS</span>
              </div>
              <div className="lcd-kpi">
                <strong>{todayStats.focusMinutes}</strong>
                <span>MINUTES</span>
              </div>
              <div className="lcd-kpi">
                <strong>{dailyStreak}D</strong>
                <span>STREAK</span>
              </div>
            </div>

            <div className="lcd-chart-box" aria-label="7-day retro pixel bar chart">
              <div className="lcd-chart-head">
                <span>7-DAY FOCUS OUTPUT</span>
                <span>PEAK {maxMinutes}M</span>
              </div>
              <div className="lcd-chart-cols">
                {chartData.map((col) => {
                  const bricks =
                    col.minutes > 0 ? Math.max(1, Math.round((col.minutes / maxMinutes) * 6)) : 0;
                  return (
                    <div
                      key={col.key}
                      className={`lcd-chart-col ${col.isToday ? 'is-today' : ''}`}
                      title={`${col.key}: ${col.minutes}m (${col.blocks} blk)`}
                    >
                      <span className="lcd-chart-val">{col.minutes || ''}</span>
                      <div className="lcd-chart-stack">
                        {Array.from({ length: 6 }, (_, i) => (
                          <span key={i} className={`lcd-brick ${6 - i <= bricks ? 'is-lit' : ''}`} />
                        ))}
                      </div>
                      <span className="lcd-chart-day">{col.day}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
