const STORAGE_KEYS = {
  theme: 'ritme.theme.v2',
  settings: 'ritme.settings',
  history: 'ritme.history',
};

const MODES = [
  { id: 'focus', label: 'Fokus', settingKey: 'focusMinutes' },
  { id: 'short', label: 'Jeda singkat', settingKey: 'shortMinutes' },
  { id: 'long', label: 'Jeda panjang', settingKey: 'longMinutes' },
];

const DEFAULT_SETTINGS = {
  focusMinutes: 25,
  shortMinutes: 5,
  longMinutes: 15,
  dailyGoal: 4,
};

const HISTORY_COLLAPSED_LIMIT = 7;

function readStorageJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function sanitizeSettings(raw) {
  const limits = {
    focusMinutes: [1, 120],
    shortMinutes: [1, 60],
    longMinutes: [1, 90],
    dailyGoal: [1, 16],
  };
  const next = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return next;
  for (const [key, [min, max]] of Object.entries(limits)) {
    const val = Number(raw[key]);
    if (Number.isInteger(val) && val >= min && val <= max) {
      next[key] = val;
    }
  }
  return next;
}

function sanitizeHistory(raw) {
  const clean = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [dateKey, entry] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
    const sessions = Number(entry?.sessions);
    const focusMinutes = Number(entry?.focusMinutes);
    if (Number.isFinite(sessions) && sessions > 0 && Number.isFinite(focusMinutes) && focusMinutes >= 0) {
      clean[dateKey] = {
        sessions: Math.floor(sessions),
        focusMinutes: Math.floor(focusMinutes),
      };
    }
  }
  return clean;
}

function getDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getDateKey(d);
}

function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatFullDate(dateKey) {
  const date = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatDayHeading(dateKey) {
  if (dateKey === getDateKey()) return 'Hari ini';
  if (dateKey === getYesterdayKey()) return 'Kemarin';
  const date = parseDateKey(dateKey);
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
  }).format(date);
}

function formatShortWeekday(date) {
  return new Intl.DateTimeFormat('id-ID', { weekday: 'short' }).format(date);
}

function formatFocusDuration(totalMinutes) {
  const safe = Math.max(0, Math.floor(totalMinutes));
  if (safe < 60) return `${safe} mnt`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${hours} j` : `${hours} j ${mins} mnt`;
}

function pad2(value) {
  return String(Math.max(0, Math.floor(value))).padStart(2, '0');
}

function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${pad2(mins)}:${pad2(secs)}`;
}

function readInitialTheme() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEYS.theme);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Ignore storage read errors.
  }
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

const initialSettings = sanitizeSettings(readStorageJson(STORAGE_KEYS.settings, DEFAULT_SETTINGS));

const state = {
  activeView: 'timer',
  theme: readInitialTheme(),
  settings: initialSettings,
  history: sanitizeHistory(readStorageJson(STORAGE_KEYS.history, {})),
  mode: 'focus',
  totalSeconds: initialSettings.focusMinutes * 60,
  remainingSeconds: initialSettings.focusMinutes * 60,
  running: false,
  showAllHistory: false,
  justCompletedFocus: false,
};

let tickId = null;

const el = {
  themeMeta: document.querySelector('meta[name="theme-color"]'),
  themeToggle: document.getElementById('theme-toggle'),
  themeLabel: document.getElementById('theme-label'),
  tabTimer: document.getElementById('tab-timer'),
  tabDashboard: document.getElementById('tab-dashboard'),
  panelTimer: document.getElementById('panel-timer'),
  panelDashboard: document.getElementById('panel-dashboard'),
  backToTimer: document.getElementById('back-to-timer'),
  modes: document.getElementById('modes'),
  statusPill: document.getElementById('status-pill'),
  status: document.getElementById('status'),
  dialArt: document.getElementById('dial-art'),
  session: document.getElementById('session'),
  clock: document.getElementById('clock'),
  duration: document.getElementById('duration'),
  reset: document.getElementById('reset'),
  toggle: document.getElementById('toggle'),
  pauseIcon: document.getElementById('pause-icon'),
  playIcon: document.getElementById('play-icon'),
  toggleLabel: document.getElementById('toggle-label'),
  skip: document.getElementById('skip'),
  timerHint: document.getElementById('timer-hint'),
  goalLabel: document.getElementById('goal-label'),
  completed: document.getElementById('completed'),
  minutes: document.getElementById('minutes'),
  segments: document.getElementById('segments'),
  percentage: document.getElementById('percentage'),
  totalDaysLabel: document.getElementById('total-days-label'),
  totalSessions: document.getElementById('total-sessions'),
  totalMinutes: document.getElementById('total-minutes'),
  chartSubtitle: document.getElementById('chart-subtitle'),
  weeklyChart: document.getElementById('weekly-chart'),
  historySummary: document.getElementById('history-summary'),
  historyList: document.getElementById('history-list'),
  historyToggle: document.getElementById('history-toggle'),
  historyEmpty: document.getElementById('history-empty'),
  clearTrigger: document.getElementById('clear-history-trigger'),
  clearConfirm: document.getElementById('clear-history-confirm'),
  clearCancel: document.getElementById('clear-history-cancel'),
  clearYes: document.getElementById('clear-history-yes'),
  openSettings: document.getElementById('open-settings'),
  settingsDialog: document.getElementById('settings-dialog'),
  settingsForm: document.getElementById('settings-form'),
  settingsFields: document.getElementById('settings-fields'),
  settingsError: document.getElementById('settings-error'),
};

function getModeConfig(modeId) {
  return MODES.find((m) => m.id === modeId) || MODES[0];
}

function getModeDurationSeconds(modeId) {
  const mode = getModeConfig(modeId);
  return state.settings[mode.settingKey] * 60;
}

function getTodayEntry() {
  return state.history[getDateKey()] || { sessions: 0, focusMinutes: 0 };
}

function getThemeColors() {
  const styles = window.getComputedStyle(document.documentElement);
  return {
    track: styles.getPropertyValue('--dial-track').trim() || '#d9e7f5',
    ring: styles.getPropertyValue('--dial-ring').trim() || '#2b7cc4',
    knobGlow: styles.getPropertyValue('--dial-knob-glow').trim() || 'rgba(124, 196, 250, 0.45)',
    knobCenter: styles.getPropertyValue('--dial-knob-center').trim() || '#ffffff',
  };
}

function applyTheme(theme, persist = false) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = state.theme;
  if (persist) {
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, state.theme);
    } catch {
      // Ignore storage write errors.
    }
  }

  const isDark = state.theme === 'dark';
  el.themeToggle.setAttribute('aria-pressed', String(isDark));
  el.themeToggle.setAttribute('aria-label', isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap');
  el.themeLabel.textContent = isDark ? 'Mode terang' : 'Mode gelap';
  if (el.themeMeta) {
    el.themeMeta.setAttribute('content', isDark ? '#131c28' : '#eef5fc');
  }

  renderDialArt();
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark', true);
}

function switchView(view, focusTab = false) {
  const next = view === 'dashboard' ? 'dashboard' : 'timer';
  state.activeView = next;

  const isTimer = next === 'timer';
  el.tabTimer.setAttribute('aria-selected', String(isTimer));
  el.tabTimer.setAttribute('tabindex', isTimer ? '0' : '-1');
  el.tabDashboard.setAttribute('aria-selected', String(!isTimer));
  el.tabDashboard.setAttribute('tabindex', !isTimer ? '0' : '-1');

  el.panelTimer.classList.toggle('hidden', !isTimer);
  el.panelDashboard.classList.toggle('hidden', isTimer);

  if (focusTab) {
    (isTimer ? el.tabTimer : el.tabDashboard).focus();
  }

  if (isTimer) {
    renderDialArt();
  } else {
    renderDashboard();
  }
}

function renderModes() {
  el.modes.innerHTML = '';
  for (const mode of MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mode-btn';
    btn.textContent = mode.label;
    btn.dataset.mode = mode.id;
    btn.setAttribute('aria-pressed', String(state.mode === mode.id));
    btn.addEventListener('click', () => switchMode(mode.id));
    el.modes.appendChild(btn);
  }
}

function renderDialArt() {
  const size = 260;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 112;
  const palette = getThemeColors();

  const fraction = state.totalSeconds > 0
    ? Math.min(1, Math.max(0, state.remainingSeconds / state.totalSeconds))
    : 0;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fraction);

  const angleRad = (-90 + fraction * 360) * (Math.PI / 180);
  const knobX = cx + radius * Math.cos(angleRad);
  const knobY = cy + radius * Math.sin(angleRad);

  el.dialArt.innerHTML = `
    <svg class="dial-svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${cx}" cy="${cy}" r="${radius}" stroke="${palette.track}" stroke-width="8"/>
      <circle cx="${cx}" cy="${cy}" r="${radius}" stroke="${palette.ring}" stroke-width="8" stroke-linecap="round"
        stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"/>
      ${fraction > 0 ? `
        <circle cx="${knobX.toFixed(1)}" cy="${knobY.toFixed(1)}" r="10" fill="${palette.knobGlow}"/>
        <circle cx="${knobX.toFixed(1)}" cy="${knobY.toFixed(1)}" r="5" fill="${palette.knobCenter}" stroke="${palette.ring}" stroke-width="2.5"/>
      ` : ''}
    </svg>
  `;
}

function renderTimer() {
  const mode = getModeConfig(state.mode);
  const today = getTodayEntry();
  const goal = state.settings.dailyGoal;
  const currentSession = Math.min(today.sessions + 1, goal);

  el.session.textContent = mode.id === 'focus'
    ? `SESI ${pad2(currentSession)} / ${pad2(goal)}`
    : mode.label.toUpperCase();

  el.clock.textContent = formatClock(state.remainingSeconds);
  el.clock.setAttribute('datetime', `PT${Math.max(0, Math.ceil(state.remainingSeconds))}S`);
  el.duration.textContent = `dari ${state.settings[mode.settingKey]} menit`;

  const isDone = state.remainingSeconds === 0;
  el.statusPill.classList.toggle('is-paused', !state.running && !isDone);
  el.statusPill.classList.toggle('is-done', isDone);

  if (isDone) {
    el.status.textContent = mode.id === 'focus' && state.justCompletedFocus
      ? 'Sesi tercatat'
      : 'Selesai';
  } else if (state.running) {
    el.status.textContent = 'Sedang berjalan';
  } else if (state.remainingSeconds === state.totalSeconds) {
    el.status.textContent = 'Siap dimulai';
  } else {
    el.status.textContent = 'Dijeda';
  }

  el.toggle.setAttribute('aria-pressed', String(state.running));
  el.toggleLabel.textContent = state.running ? 'Jeda timer' : isDone ? 'Mulai ulang' : 'Mulai timer';
  el.pauseIcon.classList.toggle('hidden', !state.running);
  el.playIcon.classList.toggle('hidden', state.running);

  if (isDone && mode.id === 'focus' && state.justCompletedFocus) {
    el.timerHint.textContent = `Sesi fokus ${state.settings.focusMinutes} menit sudah dicatat di Dashboard.`;
  } else if (mode.id === 'focus') {
    el.timerHint.textContent = 'Sesi fokus yang selesai tercatat otomatis di Dashboard.';
  } else {
    el.timerHint.textContent = 'Waktu istirahat tidak dihitung sebagai sesi atau waktu fokus.';
  }

  renderDialArt();
}

function renderProgress() {
  const goal = state.settings.dailyGoal;
  const today = getTodayEntry();
  const percent = goal > 0 ? Math.min(100, Math.round((today.sessions / goal) * 100)) : 0;

  el.goalLabel.textContent = `Target: ${goal} sesi fokus`;
  el.completed.textContent = pad2(today.sessions);
  el.minutes.textContent = formatFocusDuration(today.focusMinutes);
  el.percentage.textContent = `${percent}%`;

  el.segments.setAttribute('aria-valuemax', String(goal));
  el.segments.setAttribute('aria-valuenow', String(Math.min(today.sessions, goal)));
  el.segments.innerHTML = '';

  const segCount = Math.min(goal, 12);
  const filledCount = goal <= 12
    ? Math.min(today.sessions, goal)
    : Math.round((Math.min(today.sessions, goal) / goal) * segCount);

  for (let i = 0; i < segCount; i += 1) {
    const seg = document.createElement('span');
    seg.className = i < filledCount ? 'segment is-filled' : 'segment';
    el.segments.appendChild(seg);
  }
}

function renderSummaryTotals() {
  const entries = Object.values(state.history);
  const totalDays = entries.length;
  let totalSessions = 0;
  let totalMinutes = 0;
  for (const item of entries) {
    totalSessions += item.sessions;
    totalMinutes += item.focusMinutes;
  }

  el.totalDaysLabel.textContent = `${totalDays} hari aktif tercatat`;
  el.totalSessions.textContent = pad2(totalSessions);
  el.totalMinutes.textContent = formatFocusDuration(totalMinutes);
}

function renderWeeklyChart() {
  const todayKey = getDateKey();
  const days = [];
  let maxMinutes = 0;
  let weekTotalMinutes = 0;

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = getDateKey(d);
    const entry = state.history[key];
    const minutes = entry ? entry.focusMinutes : 0;
    weekTotalMinutes += minutes;
    if (minutes > maxMinutes) maxMinutes = minutes;
    days.push({
      key,
      label: key === todayKey ? 'Hari ini' : formatShortWeekday(d),
      minutes,
      isToday: key === todayKey,
    });
  }

  el.chartSubtitle.textContent = weekTotalMinutes === 0
    ? 'Belum ada sesi fokus tercatat dalam 7 hari terakhir.'
    : `Total 7 hari terakhir: ${formatFocusDuration(weekTotalMinutes)}.`;
  el.weeklyChart.setAttribute(
    'aria-label',
    weekTotalMinutes === 0
      ? 'Grafik menit fokus 7 hari terakhir, belum ada data'
      : `Grafik menit fokus 7 hari terakhir, total ${formatFocusDuration(weekTotalMinutes)}`
  );

  el.weeklyChart.innerHTML = '';
  for (const day of days) {
    const col = document.createElement('div');
    col.className = day.isToday ? 'chart-col is-today' : 'chart-col';

    const val = document.createElement('span');
    val.className = 'chart-val';
    val.textContent = day.minutes > 0 ? `${day.minutes}m` : '0';

    const track = document.createElement('div');
    track.className = 'chart-bar-track';

    const fill = document.createElement('div');
    fill.className = 'chart-bar-fill';
    const pct = maxMinutes > 0 && day.minutes > 0
      ? Math.max(8, Math.round((day.minutes / maxMinutes) * 100))
      : 0;
    fill.style.height = `${pct}%`;
    track.appendChild(fill);

    const lbl = document.createElement('span');
    lbl.className = 'chart-label';
    lbl.textContent = day.isToday ? 'Ini' : day.label;

    col.append(val, track, lbl);
    el.weeklyChart.appendChild(col);
  }
}

function renderHistory() {
  const entries = Object.entries(state.history).sort(([a], [b]) => b.localeCompare(a));
  const totalDays = entries.length;
  const todayKey = getDateKey();
  const goal = state.settings.dailyGoal;

  el.historySummary.textContent = totalDays === 0
    ? '0 hari tercatat'
    : `${totalDays} hari tercatat`;

  el.clearTrigger.classList.toggle('hidden', totalDays === 0);
  el.historyEmpty.classList.toggle('hidden', totalDays > 0);
  el.historyList.classList.toggle('hidden', totalDays === 0);

  if (totalDays === 0) {
    closeClearConfirm();
    el.historyToggle.classList.add('hidden');
    el.historyList.innerHTML = '';
    return;
  }

  const visibleEntries = state.showAllHistory
    ? entries
    : entries.slice(0, HISTORY_COLLAPSED_LIMIT);

  el.historyList.innerHTML = '';
  for (const [dateKey, data] of visibleEntries) {
    const li = document.createElement('li');
    li.className = dateKey === todayKey ? 'history-item is-today' : 'history-item';

    const top = document.createElement('div');
    top.className = 'history-row-top';

    const dateGroup = document.createElement('div');
    dateGroup.className = 'history-date-group';

    const heading = document.createElement('span');
    heading.className = 'history-date-label';
    heading.textContent = formatDayHeading(dateKey);

    const sub = document.createElement('span');
    sub.className = 'history-date-sub';
    sub.textContent = formatFullDate(dateKey);

    dateGroup.append(heading, sub);

    const metrics = document.createElement('div');
    metrics.className = 'history-metrics';

    const duration = document.createElement('span');
    duration.className = 'history-duration';
    duration.textContent = formatFocusDuration(data.focusMinutes);

    const sessions = document.createElement('span');
    sessions.className = 'history-sessions';
    sessions.textContent = `${data.sessions} sesi`;

    metrics.append(duration, sessions);
    top.append(dateGroup, metrics);

    const track = document.createElement('div');
    track.className = 'history-track';
    track.setAttribute('aria-hidden', 'true');

    const fill = document.createElement('div');
    fill.className = 'history-fill';
    const pct = goal > 0 ? Math.min(100, Math.round((data.sessions / goal) * 100)) : 0;
    fill.style.width = `${pct}%`;
    track.appendChild(fill);

    li.append(top, track);
    el.historyList.appendChild(li);
  }

  const hasOverflow = totalDays > HISTORY_COLLAPSED_LIMIT;
  el.historyToggle.classList.toggle('hidden', !hasOverflow);
  el.historyToggle.setAttribute('aria-expanded', String(state.showAllHistory));
  el.historyToggle.textContent = state.showAllHistory
    ? 'Tampilkan 7 hari terakhir'
    : `Lihat semua (${totalDays} hari)`;
}

function renderDashboard() {
  renderProgress();
  renderSummaryTotals();
  renderWeeklyChart();
  renderHistory();
}

function renderAll() {
  renderModes();
  renderTimer();
  renderDashboard();
}

function recordFocusCompletion(minutes) {
  const todayKey = getDateKey();
  const current = state.history[todayKey] || { sessions: 0, focusMinutes: 0 };
  state.history[todayKey] = {
    sessions: current.sessions + 1,
    focusMinutes: current.focusMinutes + minutes,
  };
  writeStorageJson(STORAGE_KEYS.history, state.history);
}

function startInterval() {
  stopInterval();
  tickId = window.setInterval(() => {
    if (!state.running) return;
    if (state.remainingSeconds <= 1) {
      state.remainingSeconds = 0;
      handleSessionComplete();
      return;
    }
    state.remainingSeconds -= 1;
    renderTimer();
  }, 1000);
}

function stopInterval() {
  if (tickId !== null) {
    window.clearInterval(tickId);
    tickId = null;
  }
}

function handleSessionComplete() {
  state.running = false;
  stopInterval();

  if (state.mode === 'focus') {
    recordFocusCompletion(state.settings.focusMinutes);
    state.justCompletedFocus = true;
  }

  renderDashboard();
  renderTimer();
}

function toggleRunning() {
  if (state.remainingSeconds === 0) {
    state.totalSeconds = getModeDurationSeconds(state.mode);
    state.remainingSeconds = state.totalSeconds;
    state.justCompletedFocus = false;
  }
  state.running = !state.running;
  if (state.running) {
    startInterval();
  } else {
    stopInterval();
  }
  renderTimer();
}

function resetTimer() {
  state.running = false;
  state.justCompletedFocus = false;
  stopInterval();
  state.totalSeconds = getModeDurationSeconds(state.mode);
  state.remainingSeconds = state.totalSeconds;
  renderTimer();
}

function switchMode(modeId) {
  if (state.mode === modeId) return;
  state.mode = modeId;
  state.running = false;
  state.justCompletedFocus = false;
  stopInterval();
  state.totalSeconds = getModeDurationSeconds(modeId);
  state.remainingSeconds = state.totalSeconds;
  renderModes();
  renderTimer();
}

function skipSession() {
  stopInterval();
  state.running = false;
  state.justCompletedFocus = false;

  if (state.mode === 'focus') {
    const today = getTodayEntry();
    const isLongBreak = today.sessions > 0 && today.sessions % state.settings.dailyGoal === 0;
    state.mode = isLongBreak ? 'long' : 'short';
  } else {
    state.mode = 'focus';
  }

  state.totalSeconds = getModeDurationSeconds(state.mode);
  state.remainingSeconds = state.totalSeconds;
  renderModes();
  renderTimer();
}

function openClearConfirm() {
  el.clearConfirm.classList.remove('hidden');
  el.clearTrigger.setAttribute('aria-expanded', 'true');
  el.clearCancel.focus();
}

function closeClearConfirm() {
  el.clearConfirm.classList.add('hidden');
  el.clearTrigger.setAttribute('aria-expanded', 'false');
}

function clearAllHistory() {
  state.history = {};
  state.showAllHistory = false;
  writeStorageJson(STORAGE_KEYS.history, state.history);
  closeClearConfirm();
  renderDashboard();
  renderTimer();
}

function openSettingsDialog() {
  const fields = [
    { key: 'focusMinutes', label: 'Fokus (menit)', min: 1, max: 120 },
    { key: 'shortMinutes', label: 'Jeda singkat (menit)', min: 1, max: 60 },
    { key: 'longMinutes', label: 'Jeda panjang (menit)', min: 1, max: 90 },
    { key: 'dailyGoal', label: 'Target sesi harian', min: 1, max: 16 },
  ];

  el.settingsFields.innerHTML = '';
  for (const field of fields) {
    const wrap = document.createElement('label');
    wrap.className = 'field-group';
    wrap.htmlFor = `setting-${field.key}`;

    const label = document.createElement('span');
    label.className = 'field-label';
    label.textContent = field.label;

    const input = document.createElement('input');
    input.id = `setting-${field.key}`;
    input.name = field.key;
    input.className = 'field-input';
    input.type = 'number';
    input.required = true;
    input.min = String(field.min);
    input.max = String(field.max);
    input.value = String(state.settings[field.key]);

    wrap.append(label, input);
    el.settingsFields.appendChild(wrap);
  }

  el.settingsError.classList.add('hidden');
  el.settingsError.textContent = '';
  el.settingsDialog.showModal();
}

function handleSettingsSubmit(event) {
  event.preventDefault();
  const limits = {
    focusMinutes: { label: 'Fokus', min: 1, max: 120 },
    shortMinutes: { label: 'Jeda singkat', min: 1, max: 60 },
    longMinutes: { label: 'Jeda panjang', min: 1, max: 90 },
    dailyGoal: { label: 'Target sesi harian', min: 1, max: 16 },
  };

  const nextSettings = {};
  for (const [key, rule] of Object.entries(limits)) {
    const input = el.settingsForm.elements.namedItem(key);
    const val = Number(input?.value);
    if (!Number.isInteger(val) || val < rule.min || val > rule.max) {
      el.settingsError.textContent = `${rule.label} harus berupa angka bulat antara ${rule.min} dan ${rule.max}.`;
      el.settingsError.classList.remove('hidden');
      input?.focus();
      return;
    }
    nextSettings[key] = val;
  }

  const activeKey = getModeConfig(state.mode).settingKey;
  const durationChanged = state.settings[activeKey] !== nextSettings[activeKey];
  state.settings = nextSettings;
  writeStorageJson(STORAGE_KEYS.settings, state.settings);

  if (durationChanged) {
    state.running = false;
    state.justCompletedFocus = false;
    stopInterval();
    state.totalSeconds = getModeDurationSeconds(state.mode);
    state.remainingSeconds = state.totalSeconds;
  }

  el.settingsDialog.close();
  renderAll();
}

// Events
el.themeToggle.addEventListener('click', toggleTheme);
el.tabTimer.addEventListener('click', () => switchView('timer'));
el.tabDashboard.addEventListener('click', () => switchView('dashboard'));
el.backToTimer.addEventListener('click', () => switchView('timer', true));

[el.tabTimer, el.tabDashboard].forEach((tab) => {
  tab.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      switchView(state.activeView === 'timer' ? 'dashboard' : 'timer', true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      switchView('timer', true);
    } else if (event.key === 'End') {
      event.preventDefault();
      switchView('dashboard', true);
    }
  });
});

el.toggle.addEventListener('click', toggleRunning);
el.reset.addEventListener('click', resetTimer);
el.skip.addEventListener('click', skipSession);
el.openSettings.addEventListener('click', openSettingsDialog);
el.settingsForm.addEventListener('submit', handleSettingsSubmit);

el.clearTrigger.addEventListener('click', () => {
  if (el.clearConfirm.classList.contains('hidden')) {
    openClearConfirm();
  } else {
    closeClearConfirm();
  }
});
el.clearCancel.addEventListener('click', () => {
  closeClearConfirm();
  el.clearTrigger.focus();
});
el.clearYes.addEventListener('click', clearAllHistory);

el.historyToggle.addEventListener('click', () => {
  state.showAllHistory = !state.showAllHistory;
  renderHistory();
});

el.settingsDialog.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => el.settingsDialog.close());
});
el.settingsDialog.addEventListener('click', (event) => {
  if (event.target === el.settingsDialog) el.settingsDialog.close();
});

document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space') return;
  if (state.activeView !== 'timer' || el.settingsDialog.open) return;
  const tag = event.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
    return;
  }
  event.preventDefault();
  toggleRunning();
});

applyTheme(state.theme, false);
renderAll();
