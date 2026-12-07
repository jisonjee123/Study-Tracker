// Exam planner: exams with subject-wise syllabuses and separate preparation state.
import { examProgress, getSubject, store } from '../store.js';
import { addDays, dateISO, daysUntil, escapeHtml, formatDateRange, formatTime, uid } from '../utils.js';
import {
  card, confirmDialog, emptyState, field, icon, icons, openDialog, progressBar, readValue, toast
} from '../ui.js';

const openSubjects = new Set();

export default function exams(root) {
  root.addEventListener('click', onClick);

  function onClick(event) {
    const trigger = event.target.closest('[data-act]');
    if (!trigger || !root.contains(trigger)) return;
    const { act, id, exam: examId, subject: subjectId, chapter } = trigger.dataset;

    switch (act) {
      case 'new-exam':
        examDialog(null);
        break;
      case 'edit-exam':
        examDialog(store.state.exams.find((item) => item.id === id) || null);
        break;
      case 'delete-exam':
        deleteExam(id);
        break;
      case 'toggle-subject': {
        const key = `${examId}:${subjectId}`;
        if (openSubjects.has(key)) openSubjects.delete(key);
        else openSubjects.add(key);
        paint();
        break;
      }
      case 'toggle-prep':
        store.update((draft) => {
          const exam = draft.exams.find((item) => item.id === examId);
          const entry = exam?.subjects.find((item) => item.subjectId === subjectId);
          const target = entry?.chapters.find((item) => item.chapterId === chapter);
          if (target) target.prepared = !target.prepared;
        });
        paint();
        break;
      default:
        break;
    }
  }

  function deleteExam(id) {
    const exam = store.state.exams.find((item) => item.id === id);
    if (!exam) return;
    confirmDialog({
      title: `Delete “${exam.name}”?`,
      message: 'The exam and its preparation checklist will be removed. Subject chapters stay untouched.'
    }).then((confirmed) => {
      if (!confirmed) return;
      store.update((draft) => {
        draft.exams = draft.exams.filter((item) => item.id !== id);
      });
      toast('Exam deleted', 'info');
      paint();
    });
  }

  function examDialog(exam) {
    const state = store.state;
    if (!state.subjects.length) {
      toast('Create a subject with chapters first', 'info');
      return;
    }
    if (!state.subjects.some((subject) => subject.chapters.length)) {
      toast('Add chapters to a subject first', 'info');
      return;
    }

    const picker = state.subjects
      .map((subject) => {
        const existing = exam?.subjects.find((entry) => entry.subjectId === subject.id);
        const active = Boolean(existing);
        const chapterRows = subject.chapters
          .map((chapter) => {
            const included = existing ? existing.chapters.some((item) => item.chapterId === chapter.id) : true;
            return `<label class="exam-picker__chapter">
              <input type="checkbox" data-chapter-check="${subject.id}" value="${chapter.id}" ${included ? 'checked' : ''} />
              ${escapeHtml(chapter.name)}
            </label>`;
          })
          .join('');

        return `<div class="exam-picker__subject${active ? ' is-active' : ''}">
          <label class="exam-picker__row">
            <input type="checkbox" data-subject-check="${subject.id}" ${active ? 'checked' : ''} />
            <span class="dot" style="--dot-color:${subject.color}"></span>
            <span class="exam-picker__name">${escapeHtml(subject.name)}</span>
            <span class="exam-picker__count">${subject.chapters.length} ${subject.chapters.length === 1 ? 'chapter' : 'chapters'}</span>
          </label>
          <div class="exam-picker__chapters">${chapterRows || '<span class="tiny faint">No chapters in this subject yet.</span>'}</div>
        </div>`;
      })
      .join('');

    const dialog = openDialog({
      title: exam ? 'Edit exam' : 'New exam',
      subtitle: 'Tick the subjects in this exam, then untick anything not on the syllabus.',
      submitLabel: exam ? 'Save exam' : 'Create exam',
      wide: true,
      bodyHTML: `
        ${field({ label: 'Exam name', name: 'name', value: exam?.name || '', placeholder: 'e.g. First Term Examination', required: true })}
        <div class="field-row">
          ${field({ label: 'Start date', name: 'startDate', type: 'date', value: exam?.startDate || dateISO(addDays(new Date(), 7)), required: true })}
          ${field({ label: 'End date', name: 'endDate', type: 'date', value: exam?.endDate || dateISO(addDays(new Date(), 7)), required: true })}
        </div>
        <div class="field-row">
          ${field({ label: 'Start time', name: 'time', type: 'time', value: exam?.time || '09:00', optional: true })}
        </div>
        <div class="field">
          <span>Syllabus</span>
          <div class="exam-picker">${picker}</div>
          <small class="field-hint">Exam preparation is tracked separately from general chapter completion.</small>
        </div>`,
      onSubmit: (form) => {
        const name = readValue(form, 'name');
        const startDate = readValue(form, 'startDate');
        const endDate = readValue(form, 'endDate');
        if (!name) return 'Give the exam a name.';
        if (!startDate) return 'Choose the exam start date.';
        if (!endDate) return 'Choose the exam end date.';
        if (endDate < startDate) return 'The end date cannot be before the start date.';
        const time = readValue(form, 'time');

        const previous = new Map();
        exam?.subjects.forEach((entry) => {
          entry.chapters.forEach((chapter) => previous.set(`${entry.subjectId}:${chapter.chapterId}`, chapter.prepared));
        });

        const selected = [];
        form.querySelectorAll('[data-subject-check]').forEach((box) => {
          if (!box.checked) return;
          const subjectId = box.dataset.subjectCheck;
          const chapters = [...form.querySelectorAll('[data-chapter-check]')]
            .filter((input) => input.dataset.chapterCheck === subjectId && input.checked)
            .map((input) => ({
              chapterId: input.value,
              prepared: Boolean(previous.get(`${subjectId}:${input.value}`))
            }));
          if (chapters.length) selected.push({ subjectId, chapters });
        });

        if (!selected.length) return 'Select at least one subject with at least one chapter.';

        if (exam) {
          store.update((draft) => {
            const target = draft.exams.find((item) => item.id === exam.id);
            if (target) {
              target.name = name;
              target.startDate = startDate;
              target.endDate = endDate;
              target.time = time;
              target.subjects = selected;
            }
          });
          toast('Exam updated');
        } else {
          store.update((draft) => {
            draft.exams.push({ id: uid('exam'), name, startDate, endDate, time, subjects: selected });
          });
          toast('Exam added to the planner');
        }
        paint();
      }
    });

    dialog.querySelectorAll('[data-subject-check]').forEach((box) => {
      box.addEventListener('change', () => {
        const subjectId = box.dataset.subjectCheck;
        box.closest('.exam-picker__subject')?.classList.toggle('is-active', box.checked);
        if (!box.checked) return;
        dialog.querySelectorAll('[data-chapter-check]').forEach((input) => {
          if (input.dataset.chapterCheck === subjectId) input.checked = true;
        });
      });
    });
  }

  function subjectRow(exam, entry) {
    const subject = getSubject(entry.subjectId);
    if (!subject) return '';
    const total = entry.chapters.length;
    const done = entry.chapters.filter((item) => item.prepared).length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const key = `${exam.id}:${entry.subjectId}`;
    const isOpen = openSubjects.has(key);

    const chapters = entry.chapters
      .map((item) => {
        const chapter = subject.chapters.find((candidate) => candidate.id === item.chapterId);
        if (!chapter) return '';
        const generalDone = chapter.completed;
        return `<div class="exam-prep-row${item.prepared ? ' is-prepared' : ''}">
          <button class="check${item.prepared ? ' is-checked' : ''}" data-act="toggle-prep" data-exam="${exam.id}" data-subject="${subject.id}" data-chapter="${chapter.id}"
            aria-pressed="${item.prepared}" aria-label="Mark ${escapeHtml(chapter.name)} as ${item.prepared ? 'not prepared' : 'prepared'}">${icon('check')}</button>
          <span class="exam-prep-row__name">${escapeHtml(chapter.name)}</span>
          ${generalDone ? `<span class="badge badge--success">Studied</span>` : ''}
        </div>`;
      })
      .join('');

    return `<div class="exam-subject">
      <button class="exam-subject__head${isOpen ? ' is-open' : ''}" data-act="toggle-subject" data-exam="${exam.id}" data-subject="${subject.id}" aria-expanded="${isOpen}">
        <span class="dot" style="--dot-color:${subject.color}"></span>
        <span class="exam-subject__name">${escapeHtml(subject.name)}</span>
        <span class="exam-subject__count">${done} / ${total}</span>
        ${icon('chevron-down')}
      </button>
      <div class="exam-subject__progress">
        ${progressBar(pct, pct >= 70 ? 'success' : pct >= 40 ? 'warning' : 'danger')}
      </div>
      ${isOpen ? `<div class="exam-subject__chapters">${chapters}</div>` : ''}
    </div>`;
  }

  function examCard(exam) {
    const info = examProgress(exam);
    const daysToStart = daysUntil(exam.startDate);
    const daysToEnd = daysUntil(exam.endDate);
    const past = daysToEnd < 0;
    const ongoing = !past && daysToStart < 0;
    const tone = past ? '' : daysToStart <= 3 ? 'danger' : daysToStart <= 7 ? 'warning' : 'info';
    const pending = exam.subjects.reduce((count, entry) => count + entry.chapters.filter((item) => !item.prepared).length, 0);

    return `<article class="card exam-card">
      <header class="exam-card__head">
        <div class="exam-card__title">
          <h3>${escapeHtml(exam.name)}</h3>
          <p>
            ${icon('calendar')}
            <span>${escapeHtml(formatDateRange(exam.startDate, exam.endDate, { year: 'numeric' }))}${exam.time ? ` · ${escapeHtml(formatTime(exam.time))}` : ''}</span>
            ${past ? '<span class="badge">Past</span>' : `<span class="badge badge--${tone}">${pending} pending</span>`}
          </p>
        </div>
        <div class="exam-card__countdown">
          <strong>${past ? '—' : ongoing ? 'Ongoing' : daysToStart === 0 ? 'Today' : daysToStart}</strong>
          <span>${past ? 'finished' : ongoing ? 'exam period' : daysToStart === 0 ? '' : daysToStart === 1 ? 'day left' : 'days left'}</span>
        </div>
      </header>
      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
          <span class="tiny faint">Prepared ${info.done} of ${info.total} chapters</span>
          <span class="tiny strong">${info.pct}%</span>
        </div>
        ${progressBar(info.pct, info.pct >= 70 ? 'success' : info.pct >= 40 ? 'warning' : 'danger')}
      </div>
      <div class="list">
        ${exam.subjects.length ? exam.subjects.map((entry) => subjectRow(exam, entry)).join('') : '<p class="tiny faint">No subjects on this exam yet. Edit it to add some.</p>'}
      </div>
      <div style="display:flex;gap:8px;border-top:1px solid var(--border);padding-top:13px">
        <button class="btn btn--ghost btn--sm" data-act="edit-exam" data-id="${exam.id}">${icon('pencil')} Edit syllabus</button>
        <button class="btn btn--ghost btn--sm is-danger" data-act="delete-exam" data-id="${exam.id}">${icon('trash-2')} Delete</button>
      </div>
    </article>`;
  }

  function paint() {
    const state = store.state;
    const today = dateISO(new Date());
    const upcoming = state.exams.filter((exam) => exam.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
    const past = state.exams.filter((exam) => exam.endDate < today).sort((a, b) => b.startDate.localeCompare(a.startDate));
    const ordered = [...upcoming, ...past];

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>${upcoming.length} upcoming ${upcoming.length === 1 ? 'exam' : 'exams'}</h2>
          <p>${state.exams.length} total · exam preparation is tracked separately from chapter completion</p>
        </div>
        <div class="section-head__actions">
          <button class="btn btn--primary" data-act="new-exam">${icon('plus')} New exam</button>
        </div>
      </div>
      ${
        ordered.length
          ? `<div class="grid grid--2">${ordered.map(examCard).join('')}</div>`
          : card({
              body: emptyState({
                iconName: 'graduation-cap',
                title: 'No exams planned',
                text: 'Add an exam, pick the subjects and chapters on its syllabus, then tick chapters off as you revise them.',
                action: `<button class="btn btn--primary" data-act="new-exam">${icon('plus')} Plan an exam</button>`
              })
            })
      }`;

    icons();
  }

  paint();
  return () => root.removeEventListener('click', onClick);
}
