import { CHASSIS_THEMES, THEME_MAP } from './themes';
import { DEFAULT_VISUAL_FILTERS } from './screens';

export const STORAGE_KEY = 'chrono01_save_v2';

export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() - 1);
  return getLocalDateKey(dt);
}

export function getLast7DateKeys() {
  const keys = [];
  const now = new Date();
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    keys.push(getLocalDateKey(dt));
  }
  return keys;
}

export function createDefaultState() {
  const today = getLocalDateKey();
  const initialTheme = CHASSIS_THEMES[0];
  return {
    version: 2,
    themeId: initialTheme.id,
    screenId: initialTheme.defaultScreenId,
    clockStyle: initialTheme.defaultClockStyle,
    filters: { ...DEFAULT_VISUAL_FILTERS, ...initialTheme.defaultFilters },
    protocolId: 'classic',
    customFocusMin: 25,
    customBreakMin: 5,
    stationIndex: 0,
    radioEnabled: false,
    tickProfile: 'mechanical-escapement',
    tickEnabled: true,
    chimeId: 'vintage-desk-bell',
    bootJingleEnabled: true,
    powerHumEnabled: false,
    volumes: {
      foley: 0.72,
      ticks: 0.45,
      radio: 0.55,
    },
    activeMissionIndex: 0,
    missions: [
      { id: 1, title: 'DRAFT CHAPTER 4', done: false, stampedAt: null },
      { id: 2, title: 'CLEAR ARCHITECTURE NOTES', done: false, stampedAt: null },
      { id: 3, title: 'REVIEW CORE PROTOTYPE', done: false, stampedAt: null },
      { id: 4, title: 'PREPARE FIELD BRIEFING', done: false, stampedAt: null },
      { id: 5, title: 'ARCHIVE DAILY LEDGER', done: false, stampedAt: null },
    ],
    habitsDate: today,
    habits: [
      { id: 'H1', label: 'READ', checked: false, streak: 0, lastCompletedDate: null },
      { id: 'H2', label: 'WALK', checked: false, streak: 0, lastCompletedDate: null },
      { id: 'H3', label: 'PRAY', checked: false, streak: 0, lastCompletedDate: null },
      { id: 'H4', label: 'CODE', checked: false, streak: 0, lastCompletedDate: null },
    ],
    dailyStats: {
      [today]: { focusMinutes: 0, blocks: 0 },
    },
  };
}

export function reconcileMidnightHabits(state) {
  const today = getLocalDateKey();
  if (state.habitsDate === today) {
    return state;
  }
  const yesterday = getPreviousDateKey(today);
  const updatedHabits = (state.habits || []).map((habit) => {
    const keptStreak =
      habit.lastCompletedDate === today || habit.lastCompletedDate === yesterday
        ? habit.streak || 0
        : 0;
    return {
      ...habit,
      checked: false,
      streak: keptStreak,
    };
  });
  return {
    ...state,
    habitsDate: today,
    habits: updatedHabits,
  };
}

export function computeDailyFocusStreak(dailyStats) {
  if (!dailyStats || typeof dailyStats !== 'object') return 0;
  const today = getLocalDateKey();
  let cursor = today;
  const todayBlocks = dailyStats[today]?.blocks || 0;
  if (todayBlocks <= 0) {
    cursor = getPreviousDateKey(today);
  }
  let streak = 0;
  for (let i = 0; i < 365; i += 1) {
    const entry = dailyStats[cursor];
    if (entry && (entry.blocks > 0 || entry.focusMinutes > 0)) {
      streak += 1;
      cursor = getPreviousDateKey(cursor);
    } else {
      break;
    }
  }
  return streak;
}

export function loadState() {
  const fallback = createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return sanitizeImportedState(parsed);
  } catch {
    return fallback;
  }
}

export function saveState(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeImportedState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;

  const validTheme = THEME_MAP[raw.themeId] ? raw.themeId : base.themeId;

  const missions = Array.isArray(raw.missions)
    ? base.missions.map((def, idx) => {
        const m = raw.missions[idx];
        if (!m || typeof m !== 'object') return def;
        return {
          id: idx + 1,
          title: String(m.title ?? def.title).slice(0, 40).toUpperCase() || def.title,
          done: Boolean(m.done),
          stampedAt: m.stampedAt || null,
        };
      })
    : base.missions;

  const habits = Array.isArray(raw.habits)
    ? base.habits.map((def, idx) => {
        const h = raw.habits[idx];
        if (!h || typeof h !== 'object') return def;
        const cleanLabel = String(h.label ?? def.label)
          .toUpperCase()
          .replace(/[^A-Z0-9-]/g, '')
          .slice(0, 4);
        return {
          id: def.id,
          label: cleanLabel || def.label,
          checked: Boolean(h.checked),
          streak: Number.isFinite(Number(h.streak)) ? Math.max(0, Math.floor(Number(h.streak))) : 0,
          lastCompletedDate: typeof h.lastCompletedDate === 'string' ? h.lastCompletedDate : null,
        };
      })
    : base.habits;

  const dailyStats =
    raw.dailyStats && typeof raw.dailyStats === 'object' ? { ...raw.dailyStats } : base.dailyStats;

  const rawClock = typeof raw.clockStyle === 'string' ? raw.clockStyle : base.clockStyle;
  const normalizedClock = rawClock === 'nixie-tube' ? 'nixie-wireframe' : rawClock;

  const merged = {
    ...base,
    themeId: validTheme,
    screenId: typeof raw.screenId === 'string' ? raw.screenId : base.screenId,
    clockStyle: normalizedClock,
    filters: {
      ...base.filters,
      ...(raw.filters && typeof raw.filters === 'object' ? raw.filters : {}),
    },
    protocolId: typeof raw.protocolId === 'string' ? raw.protocolId : base.protocolId,
    customFocusMin: Math.min(90, Math.max(5, Number(raw.customFocusMin) || base.customFocusMin)),
    customBreakMin: Math.min(60, Math.max(1, Number(raw.customBreakMin) || base.customBreakMin)),
    stationIndex: Math.min(11, Math.max(0, Number(raw.stationIndex) || 0)),
    radioEnabled: Boolean(raw.radioEnabled),
    tickProfile: typeof raw.tickProfile === 'string' ? raw.tickProfile : base.tickProfile,
    tickEnabled: raw.tickEnabled !== undefined ? Boolean(raw.tickEnabled) : base.tickEnabled,
    chimeId: typeof raw.chimeId === 'string' ? raw.chimeId : base.chimeId,
    bootJingleEnabled:
      raw.bootJingleEnabled !== undefined ? Boolean(raw.bootJingleEnabled) : base.bootJingleEnabled,
    powerHumEnabled:
      raw.powerHumEnabled !== undefined ? Boolean(raw.powerHumEnabled) : base.powerHumEnabled,
    volumes: {
      foley: Math.min(1, Math.max(0, Number(raw.volumes?.foley ?? base.volumes.foley))),
      ticks: Math.min(1, Math.max(0, Number(raw.volumes?.ticks ?? base.volumes.ticks))),
      radio: Math.min(1, Math.max(0, Number(raw.volumes?.radio ?? base.volumes.radio))),
    },
    activeMissionIndex: Math.min(4, Math.max(0, Number(raw.activeMissionIndex) || 0)),
    missions,
    habitsDate: typeof raw.habitsDate === 'string' ? raw.habitsDate : base.habitsDate,
    habits,
    dailyStats,
  };

  return reconcileMidnightHabits(merged);
}
