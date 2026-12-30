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

const state = {
  settings: { ...DEFAULT_SETTINGS },
  mode: 'focus',
  // Starts matching the Figma reference frame (18:42 left of 25:00, session 02/04, 1 done).
  remainingSeconds: 18 * 60 + 42,
  totalSeconds: 25 * 60,
  running: true,
  completedToday: 1,
  minutesToday: 25,
  activeTaskId: 'task-1',
  nextTaskSeq: 4,
  tasks: [
    { id: 'task-1', name: 'Susun wireframe beranda', estimate: 2, done: false },
    { id: 'task-2', name: 'Tinjau referensi visual', estimate: 1, done: false },
    { id: 'task-3', name: 'Tulis tujuan proyek', estimate: 1, done: true },
  ],
};

let tickId = null;

const el = {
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
  focusTask: document.getElementById('focus-task'),
  tasks: document.getElementById('tasks'),
  tasksEmpty: document.getElementById('tasks-empty'),
  taskCount: document.getElementById('task-count'),
  goalLabel: document.getElementById('goal-label'),
  completed: document.getElementById('completed'),
  minutes: document.getElementById('minutes'),
  segments: document.getElementById('segments'),
  percentage: document.getElementById('percentage'),
  openSettings: document.getElementById('open-settings'),
  settingsDialog: document.getElementById('settings-dialog'),
  settingsForm: document.getElementById('settings-form'),
  settingsFields: document.getElementById('settings-fields'),
  settingsError: document.getElementById('settings-error'),
  openTask: document.getElementById('open-task'),
  emptyAddTask: document.getElementById('empty-add-task'),
  taskDialog: document.getElementById('task-dialog'),
  taskForm: document.getElementById('task-form'),
  taskName: document.getElementById('task-name'),
  taskEstimate: document.getElementById('task-estimate'),
  taskError: document.getElementById('task-error'),
};

function getModeConfig(modeId) {
  return MODES.find((m) => m.id === modeId) || MODES[0];
}

function getModeDurationSeconds(modeId) {
  const mode = getModeConfig(modeId);
  return state.settings[mode.settingKey] * 60;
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
  const rect = el.dialArt.getBoundingClientRect();
  const width = Math.max(260, Math.round(rect.width || 760));
  const height = Math.max(220, Math.round(rect.height || 302));
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.402;
  const tickInner = radius + 8;
  const tickCount = 48;
  const gridStep = width >= 500 ? 32 : 24;

  const fraction = state.totalSeconds > 0
    ? Math.min(1, Math.max(0, state.remainingSeconds / state.totalSeconds))
    : 0;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fraction);

  // Knob sits at the trailing end of the clockwise remaining-time arc.
  const angleRad = (-90 + fraction * 360) * (Math.PI / 180);
  const knobX = cx + radius * Math.cos(angleRad);
  const knobY = cy + radius * Math.sin(angleRad);

  const lines = [];
  for (let x = gridStep; x < width; x += gridStep) {
    lines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="#745e8a" stroke-opacity="0.14" stroke-width="1"/>`);
  }
  for (let y = gridStep; y < height; y += gridStep) {
    lines.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#745e8a" stroke-opacity="0.14" stroke-width="1"/>`);
  }

  const ticks = [];
  for (let i = 0; i < tickCount; i += 1) {
    const isCardinal = i % 12 === 0;
    const isMajor = i % 4 === 0;
    const len = isCardinal ? 6 : isMajor ? 4.5 : 3;
    const rad = ((i / tickCount) * 360 - 90) * (Math.PI / 180);
    const x1 = cx + tickInner * Math.cos(rad);
    const y1 = cy + tickInner * Math.sin(rad);
    const x2 = cx + (tickInner + len) * Math.cos(rad);
    const y2 = cy + (tickInner + len) * Math.sin(rad);
    ticks.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#c3b6cd" stroke-opacity="${isCardinal ? '0.52' : '0.26'}" stroke-width="1" stroke-linecap="round"/>`
    );
  }

  const pad = 16;
  const arm = 12;
  const corners = [
    `M ${pad} ${pad + arm} V ${pad} H ${pad + arm}`,
    `M ${width - pad - arm} ${pad} H ${width - pad} V ${pad + arm}`,
    `M ${pad} ${height - pad - arm} V ${height - pad} H ${pad + arm}`,
    `M ${width - pad - arm} ${height - pad} H ${width - pad} V ${height - pad - arm}`,
  ]
    .map((d) => `<path d="${d}" fill="none" stroke="#bdb0c9" stroke-opacity="0.35" stroke-width="1"/>`)
    .join('');

  el.dialArt.innerHTML = `
    <svg class="dial-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g>${lines.join('')}</g>
      <g>${corners}</g>
      <g>${ticks.join('')}</g>
      <circle cx="${cx}" cy="${cy}" r="${radius}" stroke="#392c46" stroke-width="5"/>
      <circle cx="${cx}" cy="${cy}" r="${radius}" stroke="#ff9ec7" stroke-width="5" stroke-linecap="round"
        stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"
        transform="rotate(-90 ${cx} ${cy})"/>
      ${fraction > 0 ? `
        <circle cx="${knobX.toFixed(1)}" cy="${knobY.toFixed(1)}" r="8" fill="#ff9ec7" fill-opacity="0.24"/>
        <circle cx="${knobX.toFixed(1)}" cy="${knobY.toFixed(1)}" r="4.5" fill="#faf4fe" stroke="#ff9ec7" stroke-width="2.5"/>
      ` : ''}
    </svg>
  `;
}

function renderTimer() {
  const mode = getModeConfig(state.mode);
  const currentSession = Math.min(state.completedToday + 1, state.settings.dailyGoal);
  const goal = state.settings.dailyGoal;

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
    el.status.textContent = 'Selesai';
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

  const activeTask = state.tasks.find((t) => t.id === state.activeTaskId && !t.done);
  el.focusTask.textContent = activeTask
    ? `Fokus: ${activeTask.name}`
    : state.tasks.length === 0
      ? 'Belum ada tugas aktif'
      : 'Semua tugas selesai';

  renderDialArt();
}

function renderTasks() {
  el.tasks.innerHTML = '';
  const total = state.tasks.length;
  const doneCount = state.tasks.filter((t) => t.done).length;
  el.taskCount.textContent = total === 0 ? 'Belum ada tugas' : `${doneCount} dari ${total} selesai`;

  el.tasksEmpty.classList.toggle('hidden', total > 0);
  el.tasks.classList.toggle('hidden', total === 0);

  for (const task of state.tasks) {
    const isActive = task.id === state.activeTaskId && !task.done;
    const li = document.createElement('li');
    li.className = 'task-item';
    if (isActive) li.classList.add('is-active');
    if (task.done) li.classList.add('is-done');

    const checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'task-check-btn';
    checkBtn.setAttribute(
      'aria-label',
      task.done ? `Tandai belum selesai: ${task.name}` : `Tandai selesai: ${task.name}`
    );
    checkBtn.setAttribute('aria-pressed', String(task.done));

    const box = document.createElement('span');
    box.className = 'task-checkbox';
    box.setAttribute('aria-hidden', 'true');
    if (task.done) {
      const icon = document.createElement('img');
      icon.src = './assets/735e664f8531746d.svg';
      icon.width = 10;
      icon.height = 8;
      icon.alt = '';
      box.appendChild(icon);
    } else if (isActive) {
      const icon = document.createElement('img');
      icon.src = './assets/a5f22f95da7346ae.svg';
      icon.width = 5;
      icon.height = 8;
      icon.alt = '';
      box.appendChild(icon);
    }
    checkBtn.appendChild(box);
    checkBtn.addEventListener('click', () => toggleTaskDone(task.id));

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'task-select-btn';
    selectBtn.setAttribute('aria-pressed', String(isActive));

    const title = document.createElement('span');
    title.className = 'task-name';
    title.textContent = task.name;

    const meta = document.createElement('span');
    meta.className = 'task-meta';
    const statusLabel = task.done ? 'Selesai' : isActive ? 'Sedang fokus' : 'Berikutnya';
    meta.textContent = `${statusLabel} · ${task.estimate} sesi`;

    selectBtn.append(title, meta);
    selectBtn.addEventListener('click', () => selectActiveTask(task.id));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'task-delete-btn';
    deleteBtn.setAttribute('aria-label', `Hapus tugas: ${task.name}`);
    deleteBtn.innerHTML = '<span aria-hidden="true">×</span>';
    deleteBtn.addEventListener('click', () => deleteTask(task.id));

    li.append(checkBtn, selectBtn, deleteBtn);
    el.tasks.appendChild(li);
  }
}

function renderProgress() {
  const goal = state.settings.dailyGoal;
  const completed = state.completedToday;
  const percent = goal > 0 ? Math.min(100, Math.round((completed / goal) * 100)) : 0;

  el.goalLabel.textContent = `Target: ${goal} sesi fokus`;
  el.completed.textContent = pad2(completed);
  el.minutes.textContent = String(state.minutesToday);
  el.percentage.textContent = `${percent}%`;

  el.segments.setAttribute('aria-valuemax', String(goal));
  el.segments.setAttribute('aria-valuenow', String(Math.min(completed, goal)));
  el.segments.innerHTML = '';

  const segCount = Math.min(goal, 12);
  const filledCount = goal <= 12
    ? Math.min(completed, goal)
    : Math.round((Math.min(completed, goal) / goal) * segCount);

  for (let i = 0; i < segCount; i += 1) {
    const seg = document.createElement('span');
    seg.className = i < filledCount ? 'segment is-filled' : 'segment';
    el.segments.appendChild(seg);
  }
}

function renderAll() {
  renderModes();
  renderTasks();
  renderProgress();
  renderTimer();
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
    state.completedToday += 1;
    state.minutesToday += state.settings.focusMinutes;
  }

  renderProgress();
  renderTimer();
}

function toggleRunning() {
  if (state.remainingSeconds === 0) {
    state.totalSeconds = getModeDurationSeconds(state.mode);
    state.remainingSeconds = state.totalSeconds;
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
  stopInterval();
  state.totalSeconds = getModeDurationSeconds(state.mode);
  state.remainingSeconds = state.totalSeconds;
  renderTimer();
}

function switchMode(modeId) {
  if (state.mode === modeId) return;
  state.mode = modeId;
  state.running = false;
  stopInterval();
  state.totalSeconds = getModeDurationSeconds(modeId);
  state.remainingSeconds = state.totalSeconds;
  renderModes();
  renderTimer();
}

function skipSession() {
  stopInterval();
  state.running = false;

  if (state.mode === 'focus') {
    state.completedToday += 1;
    state.minutesToday += state.settings.focusMinutes;
    const isLongBreak = state.completedToday % state.settings.dailyGoal === 0;
    state.mode = isLongBreak ? 'long' : 'short';
  } else {
    state.mode = 'focus';
  }

  state.totalSeconds = getModeDurationSeconds(state.mode);
  state.remainingSeconds = state.totalSeconds;
  renderAll();
}

function ensureActiveTask() {
  const stillValid = state.tasks.some((t) => t.id === state.activeTaskId && !t.done);
  if (!stillValid) {
    const next = state.tasks.find((t) => !t.done);
    state.activeTaskId = next ? next.id : null;
  }
}

function toggleTaskDone(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  task.done = !task.done;
  if (!task.done && !state.activeTaskId) {
    state.activeTaskId = task.id;
  }
  ensureActiveTask();
  renderTasks();
  renderTimer();
}

function selectActiveTask(taskId) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return;
  if (task.done) task.done = false;
  state.activeTaskId = task.id;
  renderTasks();
  renderTimer();
}

function deleteTask(taskId) {
  state.tasks = state.tasks.filter((t) => t.id !== taskId);
  ensureActiveTask();
  renderTasks();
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

  if (durationChanged) {
    state.running = false;
    stopInterval();
    state.totalSeconds = getModeDurationSeconds(state.mode);
    state.remainingSeconds = state.totalSeconds;
  }

  el.settingsDialog.close();
  renderAll();
}

function openTaskDialog() {
  el.taskForm.reset();
  el.taskEstimate.value = '1';
  el.taskError.classList.add('hidden');
  el.taskError.textContent = '';
  el.taskDialog.showModal();
  el.taskName.focus();
}

function handleTaskSubmit(event) {
  event.preventDefault();
  const name = el.taskName.value.trim();
  const estimate = Number(el.taskEstimate.value);

  if (!name) {
    el.taskError.textContent = 'Nama tugas wajib diisi.';
    el.taskError.classList.remove('hidden');
    el.taskName.focus();
    return;
  }

  if (!Number.isInteger(estimate) || estimate < 1 || estimate > 24) {
    el.taskError.textContent = 'Perkiraan jumlah sesi harus antara 1 dan 24.';
    el.taskError.classList.remove('hidden');
    el.taskEstimate.focus();
    return;
  }

  const newTask = {
    id: `task-${state.nextTaskSeq++}`,
    name,
    estimate,
    done: false,
  };
  state.tasks.unshift(newTask);
  if (!state.activeTaskId) {
    state.activeTaskId = newTask.id;
  }

  el.taskDialog.close();
  renderTasks();
  renderTimer();
}

function wireDialogClose(dialog) {
  dialog.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => dialog.close());
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

el.toggle.addEventListener('click', toggleRunning);
el.reset.addEventListener('click', resetTimer);
el.skip.addEventListener('click', skipSession);
el.openSettings.addEventListener('click', openSettingsDialog);
el.settingsForm.addEventListener('submit', handleSettingsSubmit);
el.openTask.addEventListener('click', openTaskDialog);
el.emptyAddTask.addEventListener('click', openTaskDialog);
el.taskForm.addEventListener('submit', handleTaskSubmit);

wireDialogClose(el.settingsDialog);
wireDialogClose(el.taskDialog);

document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space') return;
  if (el.settingsDialog.open || el.taskDialog.open) return;
  const tag = event.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a') {
    return;
  }
  event.preventDefault();
  toggleRunning();
});

const dialResizeObserver = new ResizeObserver(() => renderDialArt());
dialResizeObserver.observe(el.dialArt);

renderAll();
if (state.running) {
  startInterval();
}
