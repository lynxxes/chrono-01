import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../audio/soundEngine';
import {
  computeDailyFocusStreak,
  getLast7DateKeys,
  getLocalDateKey,
} from '../data/storage';

const DAY_LETTERS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const LOG_TABS = ['MISSIONS', 'HABITS', 'STATS'];

export default function LcdLogMenu({
  missions,
  activeMissionIndex,
  onSelectMission,
  onToggleMissionDone,
  onClearDoneMissions,
  onRequestRenameMission,
  habits,
  onToggleHabit,
  onRequestRenameHabit,
  dailyStats,
  onClose,
  registerHardwareHandlers,
}) {
  const [tabIdx, setTabIdx] = useState(0); // 0: MISSIONS, 1: HABITS, 2: STATS
  const [cursor, setCursor] = useState(activeMissionIndex);
  const bodyRef = useRef(null);

  // MISSIONS rows: 0..4 = missions, 5 = STAMP ACTIVE, 6 = UNSTAMP ALL
  // HABITS rows: 0..3 = toggle H1..H4, 4 = RENAME SELECTED HABIT
  const itemCount = tabIdx === 0 ? missions.length + 2 : tabIdx === 1 ? habits.length + 1 : 1;

  useEffect(() => {
    setCursor((c) => Math.min(Math.max(0, c), Math.max(0, itemCount - 1)));
  }, [tabIdx, itemCount]);

  useEffect(() => {
    const el = bodyRef.current?.querySelector(`[data-cursor-idx="${cursor}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [cursor, tabIdx]);

  useEffect(() => {
    return registerHardwareHandlers({
      onWheel: (dir) => {
        if (tabIdx === 2) return;
        setCursor((prev) => {
          const next = (prev - dir + itemCount) % itemCount;
          if (tabIdx === 0 && next < missions.length) {
            onSelectMission(next);
          }
          return next;
        });
      },
      onStepLR: (dir) => {
        setTabIdx((prev) => (prev + dir + LOG_TABS.length) % LOG_TABS.length);
      },
      onOk: () => {
        if (tabIdx === 0) {
          if (cursor < missions.length) {
            soundEngine.playKeyPress(false);
            onSelectMission(cursor);
            onRequestRenameMission(cursor);
          } else if (cursor === missions.length) {
            const cur = missions[activeMissionIndex];
            if (cur && !cur.done) soundEngine.playMissionStamp();
            else soundEngine.playKeyPress(false);
            onToggleMissionDone(activeMissionIndex);
          } else {
            soundEngine.playKeyPress(false);
            onClearDoneMissions();
          }
        } else if (tabIdx === 1) {
          if (cursor < habits.length) {
            const h = habits[cursor];
            soundEngine.playToggleSwitch(!h.checked);
            onToggleHabit(cursor);
          } else {
            soundEngine.playKeyPress(false);
            onRequestRenameHabit(0);
          }
        } else {
          soundEngine.playKeyPress(false);
          onClose();
        }
      },
      onBack: () => {
        soundEngine.playKeyPress(false);
        onClose();
      },
    });
  }, [
    registerHardwareHandlers,
    tabIdx,
    cursor,
    itemCount,
    missions,
    activeMissionIndex,
    habits,
    onSelectMission,
    onToggleMissionDone,
    onClearDoneMissions,
    onRequestRenameMission,
    onToggleHabit,
    onRequestRenameHabit,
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
    <div className="lcd-bios-menu" aria-label="Passive LOG LCD Menu">
      {/* Monochrome Inverted Header & Passive Tab Strip */}
      <div className="lcd-bios-bar">
        <span className="lcd-inv-pill">LOG // LEDGER</span>
        <div className="lcd-bios-tabs" aria-hidden="true">
          {LOG_TABS.map((label, idx) => (
            <span key={label} className={`lcd-bios-tab ${tabIdx === idx ? 'is-active' : ''}`}>
              {label}
            </span>
          ))}
        </div>
      </div>

      {/* Passive Scrollable LCD Body */}
      <div className="lcd-bios-body" ref={bodyRef}>
        {tabIdx === 0 && (
          <div className="lcd-bios-list">
            {missions.map((m, idx) => {
              const isCursor = cursor === idx;
              const isActive = activeMissionIndex === idx;
              return (
                <div
                  key={m.id}
                  data-cursor-idx={idx}
                  className={`lcd-row ${isCursor ? 'is-cursor' : ''} ${m.done ? 'is-done' : ''}`}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">
                    {isActive ? '■' : '□'} {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="lcd-row-main">{m.title}</span>
                  <span className="lcd-row-tag">{m.done ? 'DONE' : 'OPEN'}</span>
                </div>
              );
            })}

            <div
              data-cursor-idx={missions.length}
              className={`lcd-row lcd-row-cmd ${cursor === missions.length ? 'is-cursor' : ''}`}
            >
              <span className="lcd-row-arrow">{cursor === missions.length ? '▸' : ' '}</span>
              <span className="lcd-row-code">CMD</span>
              <span className="lcd-row-main">
                STAMP / TOGGLE OBJ {String(activeMissionIndex + 1).padStart(2, '0')}
              </span>
              <span className="lcd-row-tag">OK</span>
            </div>

            <div
              data-cursor-idx={missions.length + 1}
              className={`lcd-row lcd-row-cmd ${cursor === missions.length + 1 ? 'is-cursor' : ''}`}
            >
              <span className="lcd-row-arrow">{cursor === missions.length + 1 ? '▸' : ' '}</span>
              <span className="lcd-row-code">CLR</span>
              <span className="lcd-row-main">UNSTAMP ALL MISSIONS</span>
              <span className="lcd-row-tag">OK</span>
            </div>
          </div>
        )}

        {tabIdx === 1 && (
          <div className="lcd-bios-list">
            {habits.map((h, idx) => {
              const isCursor = cursor === idx;
              return (
                <div
                  key={h.id}
                  data-cursor-idx={idx}
                  className={`lcd-row ${isCursor ? 'is-cursor' : ''}`}
                >
                  <span className="lcd-row-arrow">{isCursor ? '▸' : ' '}</span>
                  <span className="lcd-row-code">{h.id}</span>
                  <span className="lcd-row-main">{h.label}</span>
                  <span className="lcd-row-meta">STK {h.streak}D</span>
                  <span className="lcd-row-tag">{h.checked ? '[X]' : '[ ]'}</span>
                </div>
              );
            })}

            <div
              data-cursor-idx={habits.length}
              className={`lcd-row lcd-row-cmd ${cursor === habits.length ? 'is-cursor' : ''}`}
            >
              <span className="lcd-row-arrow">{cursor === habits.length ? '▸' : ' '}</span>
              <span className="lcd-row-code">LBL</span>
              <span className="lcd-row-main">RENAME HABIT LABELS (H1–H4)</span>
              <span className="lcd-row-tag">OK</span>
            </div>
          </div>
        )}

        {tabIdx === 2 && (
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

            <div className="lcd-chart-box">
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

      {/* Passive Hardware Legend Bar */}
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
