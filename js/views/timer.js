// Study timer: stopwatch and Pomodoro, saving real sessions to the store.
import { addSession, deleteSession, recentSessions, sessionsOn, store, todayMinutes, weekMinutes } from '../store.js';
import { escapeHtml, formatClock, formatMinutes, formatTime, nowTime, todayISO } from '../utils.js';
import { card, emptyState, icon, icons, segmented, toast } from '../ui.js';

const PHASES = {
  focus: { label: 'Focus', minutes: 25, hint: '25 minutes of deep work', color: 'var(--primary)' },
  short: { label: 'Short break', minutes: 5, hint: '5 minutes to reset', color: 'var(--success)' },
  long: { label: 'Long break', minutes: 15, hint: '15 minutes after 4 focus blocks', color: 'var(--info)' }
};

const timer = {
  mode: 'stopwatch',
  running: false,
  startedAt: 0,
  accumulated: 0,
  subjectId: '',
  chapterId: '',
  phase: 'focus',
  focusDone: 0,
  sessionStart: null
};

let host = null;
let ticker = null;
let completedGuard = false;

const elapsedMs = () => timer.accumulated + (timer.running ? Date.now() - timer.startedAt : 0);

function currentPhase() {
  return timer.mode === 'pomodoro' ? PHASES[timer.phase] : null;
}

export default function timerView(root) {
  host = root;
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);

  startTicker();
  paint();

  return () => {
    host = null;
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    stopTicker();
  };

  /* ---------- events ---------- */

  function onClick(event) {
    const segment = event.target.closest('[data-segmented="timer-mode"] button');
    if (segment) {
      timer.mode = segment.dataset.value === 'pomodoro' ? 'pomodoro' : 'stopwatch';
      stopTimer();
      paint();
      return;
    }

    const trigger = event.target.closest('[data-act]');
    if (!trigger || !root.contains(trigger)) return;

    switch (trigger.dataset.act) {
      case 'start':
        startTimer();
        break;
      case 'pause':
        pauseTimer();
        break;
      case 'reset':
        stopTimer();
        toast('Timer reset', 'info');
        paint();
        break;
      case 'save':
        finishSession();
        break;
      case 'skip':
        stopTimer();
        timer.phase = nextPhase(true);
        paint();
        break;
      case 'phase':
        stopTimer();
        timer.phase = trigger.dataset.phase;
        paint();
        break;
      case 'delete-session': {
        const id = trigger.dataset.id;
        deleteSession(id);
        toast('Session deleted', 'info');
        paint();
        break;
      }
      case 'new-subject':
      default:
        break;
    }
  }

  function onChange(event) {
    if (event.target.matches('[name="timer-subject"]')) {
      timer.subjectId = event.target.value;
      timer.chapterId = '';
      paint();
    } else if (event.target.matches('[name="timer-chapter"]')) {
      timer.chapterId = event.target.value;
    }
  }

  /* ---------- timer controls ---------- */

  function startTicker() {
    stopTicker();
    ticker = setInterval(tick, 200);
  }

  function stopTicker() {
    if (ticker) clearInterval(ticker);
    ticker = null;
  }

  function startTimer() {
    if (timer.running) return;
    timer.running = true;
    timer.startedAt = Date.now();
    completedGuard = false;
    if (!timer.sessionStart) {
      timer.sessionStart = { date: todayISO(), startTime: nowTime() };
    }
    paint();
  }

  function pauseTimer() {
    if (!timer.running) return;
    timer.accumulated = elapsedMs();
    timer.running = false;
    paint();
  }

  function stopTimer() {
    timer.running = false;
    timer.accumulated = 0;
    timer.startedAt = 0;
    timer.sessionStart = null;
    completedGuard = false;
  }

  function nextPhase(skip = false) {
    if (!skip) return timer.phase === 'focus' ? 'short' : 'focus';
    if (timer.phase === 'focus') return 'short';
    return 'focus';
  }

  /** Persist the current run as a study session. Returns the minutes saved. */
  function persistSession(minutes, mode) {
    const start = timer.sessionStart || { date: todayISO(), startTime: nowTime() };
    addSession({
      subjectId: timer.subjectId,
      chapterId: timer.chapterId,
      date: start.date,
      startTime: start.startTime,
      endTime: nowTime(),
      duration: minutes,
      mode
    });
    return minutes;
  }

  function finishSession() {
    const minutes = Math.round(elapsedMs() / 60000);
    if (minutes < 1) {
      toast('Study for at least a minute before saving', 'error');
      return;
    }
    persistSession(minutes, timer.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch');
    stopTimer();
    toast(`Saved ${formatMinutes(minutes)} of study time`);
    paint();
  }

  function completePhase() {
    if (completedGuard) return;
    completedGuard = true;
    if (timer.phase === 'focus') {
      const minutes = Math.max(1, Math.round(elapsedMs() / 60000));
      timer.accumulated = elapsedMs();
      timer.running = false;
      persistSession(minutes, 'pomodoro');
      timer.focusDone += 1;
      timer.phase = timer.focusDone % 4 === 0 ? 'long' : 'short';
      stopTimer();
      toast(`Focus block saved (${minutes} min). ${PHASES[timer.phase].hint}.`);
    } else {
      timer.running = false;
      stopTimer();
      timer.phase = 'focus';
      toast('Break over — ready for the next focus block?', 'info');
    }
    paint();
  }

  /* ---------- rendering ---------- */

  function tick() {
    if (!host) return;
    if (!timer.running) {
      updateDisplay();
      return;
    }

    if (timer.mode === 'pomodoro') {
      const phase = currentPhase();
      if (elapsedMs() >= phase.minutes * 60000) {
        completePhase();
        return;
      }
    }
    updateDisplay();
  }

  function updateDisplay() {
    if (!host) return;
    const timeEl = host.querySelector('#timerTime');
    const ringEl = host.querySelector('#timerRing');
    const phaseEl = host.querySelector('#timerPhase');
    if (!timeEl || !ringEl) return;

    const ms = elapsedMs();
    if (timer.mode === 'stopwatch') {
      timeEl.textContent = formatClock(ms / 1000);
      ringEl.style.setProperty('--pct', ((ms % 60000) / 60000) * 100);
      if (phaseEl) phaseEl.textContent = timer.running ? 'Studying' : ms > 0 ? 'Paused' : 'Stopwatch';
    } else {
      const phase = currentPhase();
      const target = phase.minutes * 60000;
      const remaining = Math.max(0, target - ms);
      timeEl.textContent = formatClock(remaining / 1000);
      ringEl.style.setProperty('--pct', Math.min(100, (ms / target) * 100));
      if (phaseEl) phaseEl.textContent = timer.running ? phase.label : ms > 0 ? `${phase.label} paused` : phase.label;
    }
  }

  function chapterOptions() {
    const subject = store.state.subjects.find((item) => item.id === timer.subjectId);
    return [
      { value: '', label: 'No chapter' },
      ...(subject?.chapters || []).map((chapter) => ({
        value: chapter.id,
        label: chapter.completed ? `✓ ${chapter.name}` : chapter.name
      }))
    ];
  }

  function paint() {
    const state = store.state;
    if (!state.subjects.some((subject) => subject.id === timer.subjectId)) {
      timer.subjectId = state.subjects[0]?.id || '';
      timer.chapterId = '';
    }

    const subjectOptions = state.subjects.length
      ? state.subjects.map((subject) => ({ value: subject.id, label: subject.name }))
      : [{ value: '', label: 'No subjects yet' }];

    const selectedSubject = state.subjects.find((subject) => subject.id === timer.subjectId);
    if (timer.chapterId && !selectedSubject?.chapters.some((chapter) => chapter.id === timer.chapterId)) {
      timer.chapterId = '';
    }

    const ms = elapsedMs();
    const minutes = Math.round(ms / 60000);
    const phase = currentPhase();
    const target = phase ? phase.minutes * 60000 : 0;
    const displayMs = timer.mode === 'stopwatch' ? ms : Math.max(0, target - ms);
    const pct = timer.mode === 'stopwatch' ? (ms % 60000) / 60000 * 100 : Math.min(100, (ms / (target || 1)) * 100);
    const phaseLabel = timer.mode === 'stopwatch'
      ? timer.running ? 'Studying' : ms > 0 ? 'Paused' : 'Stopwatch'
      : timer.running ? phase.label : ms > 0 ? `${phase.label} paused` : phase.label;

    const sessionsToday = sessionsOn(todayISO());
    const dots = Array.from({ length: 4 }, (_, index) => `<span class="timer-dot${index < timer.focusDone % 4 ? ' is-on' : ''}"></span>`).join('');

    const recent = recentSessions(6);
    const recentBody = recent.length
      ? `<div class="list">${recent
          .map((session) => {
            const subject = state.subjects.find((item) => item.id === session.subjectId);
            const chapter = subject?.chapters.find((item) => item.id === session.chapterId);
            return `<div class="session-entry">
              <span class="dot" style="--dot-color:${subject?.color || 'var(--faint)'}"></span>
              <div class="list-item__body">
                <p class="session-entry__name">${escapeHtml(subject?.name || 'General study')}${chapter ? ` · ${escapeHtml(chapter.name)}` : ''}</p>
                <p class="session-entry__time">${escapeHtml(session.date)} · ${escapeHtml(formatTime(session.startTime))}${session.mode === 'pomodoro' ? ' · pomodoro' : ''}</p>
              </div>
              <span class="session-entry__minutes">${formatMinutes(session.duration)}</span>
              <button class="icon-btn icon-btn--sm is-danger" data-act="delete-session" data-id="${session.id}" aria-label="Delete session">${icon('trash-2')}</button>
            </div>`;
          })
          .join('')}</div>`
      : emptyState({
          iconName: 'timer',
          title: 'No sessions yet',
          text: 'Start the stopwatch or a Pomodoro block and your study time will appear here.'
        });

    root.innerHTML = `
      <div class="timer-layout">
        <section class="card timer-card">
          <div class="section-head" style="width:100%;margin-bottom:0">
            ${segmented('timer-mode', [{ value: 'stopwatch', label: 'Stopwatch' }, { value: 'pomodoro', label: 'Pomodoro' }], timer.mode)}
            <span class="badge badge--${timer.mode === 'pomodoro' ? 'primary' : 'info'}">${timer.mode === 'pomodoro' ? '25 / 5 / 15' : 'Free timing'}</span>
          </div>

          <div class="timer-scope">
            <label class="field">
              <span>Subject</span>
              <select class="select" name="timer-subject">
                ${subjectOptions
                  .map((option) => `<option value="${escapeHtml(option.value)}"${option.value === timer.subjectId ? ' selected' : ''}>${escapeHtml(option.label)}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="field">
              <span>Chapter <em>(optional)</em></span>
              <select class="select" name="timer-chapter" ${selectedSubject ? '' : 'disabled'}>
                ${chapterOptions()
                  .map((option) => `<option value="${escapeHtml(option.value)}"${option.value === timer.chapterId ? ' selected' : ''}>${escapeHtml(option.label)}</option>`)
                  .join('')}
              </select>
            </label>
          </div>

          <div class="timer-ring-wrap">
            <div class="timer-display" id="timerRing" style="--timer-color:${phase?.color || 'var(--primary)'};--pct:${pct}">
              <div class="timer-display__inner">
                <span class="timer-time" id="timerTime">${formatClock(displayMs / 1000)}</span>
                <span class="timer-phase" id="timerPhase">${escapeHtml(phaseLabel)}</span>
                ${timer.mode === 'pomodoro' ? `<div class="timer-dots">${dots}</div>` : ''}
              </div>
            </div>

            <div class="timer-controls">
              ${
                timer.running
                  ? `<button class="btn btn--primary" data-act="pause">${icon('pause')} Pause</button>`
                  : `<button class="btn btn--primary" data-act="start">${icon('play')} ${ms > 0 ? 'Resume' : 'Start'}</button>`
              }
              <button class="btn btn--ghost" data-act="reset" ${ms === 0 && !timer.running ? 'disabled' : ''}>${icon('rotate-ccw')} Reset</button>
              ${
                timer.mode === 'stopwatch'
                  ? `<button class="btn btn--ghost" data-act="save" ${minutes < 1 ? 'disabled' : ''}>${icon('save')} Save session</button>`
                  : `<button class="btn btn--ghost" data-act="skip">${icon('skip-forward')} Skip phase</button>`
              }
            </div>
          </div>

          <div class="timer-stats">
            <div class="timer-stat"><strong>${formatMinutes(todayMinutes())}</strong><span>Today</span></div>
            <div class="timer-stat"><strong>${formatMinutes(weekMinutes())}</strong><span>This week</span></div>
            <div class="timer-stat"><strong>${sessionsToday.length}</strong><span>Sessions</span></div>
          </div>

          ${
            timer.mode === 'pomodoro'
              ? `<div class="choice-row" style="justify-content:center">
                  ${Object.entries(PHASES)
                    .map(
                      ([key, value]) =>
                        `<button class="choice${timer.phase === key ? ' is-selected' : ''}" data-act="phase" data-phase="${key}">${escapeHtml(value.label)} · ${value.minutes}m</button>`
                    )
                    .join('')}
                </div>
                <p class="tiny faint">${escapeHtml(phase.hint)}. Completed focus blocks are saved automatically.</p>`
              : `<p class="tiny faint">${selectedSubject ? `Studying ${escapeHtml(selectedSubject.name)} — pause whenever you take a break.` : 'Add a subject to tag your study time.'}</p>`
          }
        </section>

        <div class="grid" style="gap:16px">
          ${card({
            title: 'Recent sessions',
            iconName: 'clock',
            action: `<a class="card__action" href="#/analytics">Analytics ${icon('arrow-right')}</a>`,
            body: recentBody
          })}
          ${card({
            title: 'How the timer works',
            iconName: 'zap',
            chipClass: 'icon-chip--info',
            body: `<div class="list">
              <div class="list-item"><span class="icon-chip icon-chip--info">${icon('play')}</span><div class="list-item__body"><p class="list-item__title">Pick a subject first</p><p class="tiny muted">Sessions are tagged with the subject and chapter you select.</p></div></div>
              <div class="list-item"><span class="icon-chip icon-chip--success">${icon('save')}</span><div class="list-item__body"><p class="list-item__title">Save when you finish</p><p class="tiny muted">Stopwatch sessions save on demand; Pomodoro focus blocks save themselves.</p></div></div>
              <div class="list-item"><span class="icon-chip icon-chip--warning">${icon('flame')}</span><div class="list-item__body"><p class="list-item__title">Streaks build from sessions</p><p class="tiny muted">Any saved session counts toward your daily streak.</p></div></div>
            </div>`
          })}
        </div>
      </div>`;

    icons();
    updateDisplay();
  }

  // Keep the display fresh even after a re-render while paused.
  updateDisplay();
}

export { elapsedMs };
