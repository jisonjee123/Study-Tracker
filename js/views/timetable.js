// Timetable: weekly study sessions with day, time and subject.
import { store, timetableForDay } from '../store.js';
import {
  DAY_NAMES, DAY_ORDER, DAY_SHORT, addDays, dateISO, escapeHtml, formatMinutes, formatTime,
  overlapsNow, startOfWeek, timeToMinutes, uid
} from '../utils.js';
import {
  card, confirmDialog, emptyState, field, icon, icons, openDialog, readValue, segmented, toast
} from '../ui.js';

let mode = 'week';

export default function timetable(root) {
  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);

  function onKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const cardEl = event.target.closest('[data-act="edit-session"]');
    if (!cardEl || event.target.closest('button')) return;
    event.preventDefault();
    sessionDialog(store.state.timetable.find((entry) => entry.id === cardEl.dataset.id) || null);
  }

  function onClick(event) {
    const segment = event.target.closest('[data-segmented="timetable-view"] button');
    if (segment) {
      mode = segment.dataset.value === 'today' ? 'today' : 'week';
      paint();
      return;
    }

    const trigger = event.target.closest('[data-act]');
    if (!trigger || !root.contains(trigger)) return;
    const { act, id } = trigger.dataset;

    if (act === 'new-session') sessionDialog(null);
    else if (act === 'edit-session') sessionDialog(store.state.timetable.find((entry) => entry.id === id) || null);
    else if (act === 'delete-session') removeSession(id);
  }

  function removeSession(id) {
    const entry = store.state.timetable.find((item) => item.id === id);
    if (!entry) return;
    const subject = store.state.subjects.find((item) => item.id === entry.subjectId);
    confirmDialog({
      title: 'Delete this study session?',
      message: `${subject?.name || 'Subject'} · ${formatTime(entry.startTime)} – ${formatTime(entry.endTime)}`
    }).then((confirmed) => {
      if (!confirmed) return;
      store.update((draft) => {
        draft.timetable = draft.timetable.filter((item) => item.id !== id);
      });
      toast('Session removed', 'info');
      paint();
    });
  }

  function chapterOptions(subjectId, selected = '') {
    const subject = store.state.subjects.find((item) => item.id === subjectId);
    return [
      { value: '', label: 'General study (no chapter)' },
      ...(subject?.chapters || []).map((chapter) => ({
        value: chapter.id,
        label: chapter.name,
        selected: chapter.id === selected
      }))
    ];
  }

  function sessionDialog(entry) {
    const state = store.state;
    if (!state.subjects.length) {
      toast('Create a subject before planning a session', 'info');
      return;
    }

    const subjectId = entry?.subjectId || state.subjects[0].id;
    const selectedDays = entry?.days?.length ? entry.days : [new Date().getDay()];
    const dayChips = DAY_ORDER.map((dayIndex) => {
      const active = selectedDays.includes(dayIndex);
      return `<label class="choice${active ? ' is-selected' : ''}">
        <input type="checkbox" name="day" value="${dayIndex}" ${active ? 'checked' : ''} />${DAY_SHORT[dayIndex]}
      </label>`;
    }).join('');

    const dialog = openDialog({
      title: entry ? 'Edit study session' : 'New study session',
      subtitle: 'Pick the days and time block you want to protect for this subject.',
      submitLabel: entry ? 'Save session' : 'Add session',
      bodyHTML: `
        ${field({
          label: 'Subject',
          name: 'subjectId',
          type: 'select',
          value: subjectId,
          options: state.subjects.map((subject) => ({ value: subject.id, label: subject.name })),
          required: true
        })}
        ${field({
          label: 'Chapter',
          name: 'chapterId',
          type: 'select',
          value: entry?.chapterId || '',
          options: chapterOptions(subjectId, entry?.chapterId || '')
        })}
        <div class="field">
          <span>Days</span>
          <div class="choice-row" data-days>${dayChips}</div>
        </div>
        <div class="field-row">
          ${field({ label: 'Start time', name: 'startTime', type: 'time', value: entry?.startTime || '18:00', required: true })}
          ${field({ label: 'End time', name: 'endTime', type: 'time', value: entry?.endTime || '19:00', required: true })}
        </div>`,
      onSubmit: (form) => {
        const days = [...form.querySelectorAll('[name="day"]:checked')].map((input) => Number(input.value));
        const startTime = readValue(form, 'startTime');
        const endTime = readValue(form, 'endTime');
        if (!days.length) return 'Choose at least one day of the week.';
        if (!startTime || !endTime) return 'Set a start and end time.';
        if (timeToMinutes(endTime) <= timeToMinutes(startTime)) return 'The end time must be after the start time.';

        const payload = {
          subjectId: readValue(form, 'subjectId') || subjectId,
          chapterId: readValue(form, 'chapterId'),
          days: days.sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b)),
          startTime,
          endTime
        };

        if (entry) {
          store.update((draft) => {
            const target = draft.timetable.find((item) => item.id === entry.id);
            if (target) Object.assign(target, payload);
          });
          toast('Session updated');
        } else {
          store.update((draft) => {
            draft.timetable.push({ id: uid('slot'), ...payload });
          });
          toast('Session added to your timetable');
        }
        paint();
      }
    });

    dialog.querySelector('[name="subjectId"]').addEventListener('change', (event) => {
      const chapterSelect = dialog.querySelector('[name="chapterId"]');
      const options = chapterOptions(event.target.value, '');
      chapterSelect.innerHTML = options
        .map((option) => `<option value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</option>`)
        .join('');
    });

    dialog.querySelectorAll('[name="day"]').forEach((input) => {
      input.addEventListener('change', () => {
        input.closest('.choice')?.classList.toggle('is-selected', input.checked);
      });
    });
  }

  function durationOf(entry) {
    const minutes = timeToMinutes(entry.endTime) - timeToMinutes(entry.startTime);
    return minutes > 0 ? minutes : 0;
  }

  function sessionCard(entry, dates) {
    const subject = store.state.subjects.find((item) => item.id === entry.subjectId);
    const chapter = subject?.chapters.find((item) => item.id === entry.chapterId);
    const color = subject?.color || 'var(--primary)';

    return `<div class="session-card" role="button" tabindex="0" data-act="edit-session" data-id="${entry.id}"
        style="--session-color:${color}" aria-label="Edit ${escapeHtml(subject?.name || 'session')} at ${escapeHtml(formatTime(entry.startTime))}">
      <span class="session-card__time">${escapeHtml(formatTime(entry.startTime))} – ${escapeHtml(formatTime(entry.endTime))}</span>
      <span class="session-card__subject">${escapeHtml(subject?.name || 'Subject removed')}</span>
      <span class="session-card__chapter">${escapeHtml(chapter?.name || 'General study')}</span>
      <span class="session-card__duration">${durationOf(entry)} min</span>
    </div>`;
  }

  function paint() {
    const state = store.state;
    const today = new Date();
    const weekStart = startOfWeek(today);
    const dates = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
    const todayIndex = today.getDay();
    const scheduledToday = timetableForDay(todayIndex);
    const weekCount = state.timetable.reduce((count, entry) => count + entry.days.length, 0);
    const weekMinutes = state.timetable.reduce((total, entry) => total + durationOf(entry) * entry.days.length, 0);

    const weekBody = `<div class="week-scroll"><div class="week-grid">${DAY_ORDER.map((dayIndex, index) => {
      const date = dates[index];
      const isToday = dateISO(date) === dateISO(today);
      const slots = timetableForDay(dayIndex);
      return `<div class="day-col${isToday ? ' is-today' : ''}">
        <div class="day-col__head">
          <span class="day-col__name">${DAY_SHORT[dayIndex]}</span>
          <span class="day-col__date">${date.getDate()} ${date.toLocaleDateString(undefined, { month: 'short' })}</span>
        </div>
        ${slots.length ? slots.map((entry) => sessionCard(entry, dates)).join('') : '<p class="day-col__empty">Free</p>'}
      </div>`;
    }).join('')}</div></div>`;

    const todayBody = scheduledToday.length
      ? `<div class="list">${scheduledToday
          .map((entry) => {
            const subject = state.subjects.find((item) => item.id === entry.subjectId);
            const chapter = subject?.chapters.find((item) => item.id === entry.chapterId);
            const live = overlapsNow(entry.startTime, entry.endTime);
            return `<div class="session-line${live ? ' is-now' : ''}" style="--session-color:${subject?.color || 'var(--primary)'}">
              <span class="session-line__time">${escapeHtml(formatTime(entry.startTime))}<br /><span class="faint" style="font-size:10px">${escapeHtml(formatTime(entry.endTime))}</span></span>
              <div class="list-item__body">
                <p class="list-item__title">${escapeHtml(subject?.name || 'Subject removed')}</p>
                <div class="list-item__meta">
                  <span>${escapeHtml(chapter?.name || 'General study')}</span>
                  <span>·</span>
                  <span>${durationOf(entry)} min</span>
                  ${live ? '<span class="badge badge--success">Now</span>' : ''}
                </div>
              </div>
              <div class="list-item__aside">
                <button class="icon-btn icon-btn--sm" data-act="edit-session" data-id="${entry.id}" aria-label="Edit session">${icon('pencil')}</button>
                <button class="icon-btn icon-btn--sm is-danger" data-act="delete-session" data-id="${entry.id}" aria-label="Delete session">${icon('trash-2')}</button>
              </div>
            </div>`;
          })
          .join('')}</div>`
      : emptyState({
          iconName: 'calendar-days',
          title: `Nothing planned for ${DAY_NAMES[todayIndex]}`,
          text: 'A timetable turns intentions into a routine. Add a focus block for today.',
          action: `<button class="btn btn--primary btn--sm" data-act="new-session">${icon('plus')} Add a session</button>`
        });

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>${weekCount} ${weekCount === 1 ? 'session' : 'sessions'} this week</h2>
          <p>${formatMinutes(weekMinutes)} of scheduled study · ${state.subjects.length} ${state.subjects.length === 1 ? 'subject' : 'subjects'}</p>
        </div>
        <div class="section-head__actions">
          ${segmented('timetable-view', [{ value: 'week', label: 'Week' }, { value: 'today', label: 'Today' }], mode)}
          <button class="btn btn--primary" data-act="new-session">${icon('plus')} Add session</button>
        </div>
      </div>
      ${
        state.timetable.length
          ? card({ body: mode === 'week' ? weekBody : todayBody, className: 'card--flush' })
          : card({
              body: emptyState({
                iconName: 'calendar-days',
                title: 'Your week is wide open',
                text: 'Add study sessions with a subject, a time block and the days they repeat on. They show up on your dashboard every week.',
                action: `<button class="btn btn--primary" data-act="new-session">${icon('plus')} Plan your first session</button>`
              })
            })
      }`;

    if (mode === 'today' && scheduledToday.some((entry) => overlapsNow(entry.startTime, entry.endTime))) {
      // now marker is styled via .is-now
    }
    icons();
  }

  paint();
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('keydown', onKeydown);
  };
}
