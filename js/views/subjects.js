// Subjects & chapters: create, edit, delete, completion and notes.
import { removeChapter, removeSubject, store, subjectProgress, toggleChapter } from '../store.js';
import { SUBJECT_COLORS, escapeHtml, formatMinutes, uid } from '../utils.js';
import {
  card, confirmDialog, emptyState, field, icon, icons, openDialog, progressBar, readValue, toast
} from '../ui.js';

const expanded = new Set();

export default function subjects(root) {
  root.addEventListener('click', onClick);

  function onClick(event) {
    const trigger = event.target.closest('[data-act]');
    if (!trigger || !root.contains(trigger)) return;
    const { act, id, chapter } = trigger.dataset;

    switch (act) {
      case 'new-subject':
        subjectDialog(null);
        break;
      case 'edit-subject':
        subjectDialog(store.state.subjects.find((item) => item.id === id) || null);
        break;
      case 'delete-subject':
        deleteSubject(id);
        break;
      case 'toggle-subject':
        if (expanded.has(id)) expanded.delete(id);
        else expanded.add(id);
        paint();
        break;
      case 'add-chapter':
        chapterDialog(id, null);
        break;
      case 'edit-chapter':
        chapterDialog(id, (store.state.subjects.find((item) => item.id === id)?.chapters || []).find((item) => item.id === chapter) || null);
        break;
      case 'delete-chapter':
        deleteChapter(id, chapter);
        break;
      case 'toggle-chapter':
        toggleChapter(id, chapter);
        paint();
        break;
      case 'chapter-notes':
        notesDialog(id, chapter);
        break;
      case 'expand-all':
        store.state.subjects.forEach((subject) => expanded.add(subject.id));
        paint();
        break;
      case 'collapse-all':
        expanded.clear();
        paint();
        break;
      default:
        break;
    }
  }

  function subjectDialog(subject) {
    const isEdit = Boolean(subject);
    const swatches = SUBJECT_COLORS.map(
      (color) =>
        `<label class="swatch" style="--swatch-color:${color}" title="${color}">
          <input type="radio" name="color" value="${color}" ${(subject?.color || SUBJECT_COLORS[0]) === color ? 'checked' : ''} />
        </label>`
    ).join('');

    openDialog({
      title: isEdit ? 'Edit subject' : 'New subject',
      subtitle: isEdit ? 'Rename the subject or change its colour.' : 'Subjects hold the chapters you track.',
      submitLabel: isEdit ? 'Save changes' : 'Create subject',
      bodyHTML: `${field({ label: 'Subject name', name: 'name', value: subject?.name || '', placeholder: 'e.g. Physics', required: true })}
        <div class="field"><span>Colour</span><div class="swatches">${swatches}</div></div>`,
      onSubmit: (dialog) => {
        const name = readValue(dialog, 'name');
        if (!name) return 'Give the subject a name.';
        const color = dialog.querySelector('[name="color"]:checked')?.value || SUBJECT_COLORS[0];
        if (isEdit) {
          store.update((draft) => {
            const target = draft.subjects.find((item) => item.id === subject.id);
            if (target) {
              target.name = name;
              target.color = color;
            }
          });
          toast('Subject updated');
        } else {
          const newSubject = { id: uid('sub'), name, color, chapters: [] };
          store.update((draft) => {
            draft.subjects.push(newSubject);
          });
          expanded.add(newSubject.id);
          toast('Subject created');
        }
        paint();
      }
    });
  }

  function chapterDialog(subjectId, chapter) {
    const isEdit = Boolean(chapter);
    openDialog({
      title: isEdit ? 'Edit chapter' : 'Add chapter',
      subtitle: isEdit ? 'Update the chapter name or notes.' : 'Break the subject into chapters you can tick off.',
      submitLabel: isEdit ? 'Save chapter' : 'Add chapter',
      bodyHTML: `${field({ label: 'Chapter name', name: 'name', value: chapter?.name || '', placeholder: 'e.g. Electric Charges', required: true })}
        ${field({ label: 'Notes', name: 'notes', type: 'textarea', value: chapter?.notes || '', placeholder: 'Formulas, page numbers, anything you want to remember…', optional: true })}`,
      onSubmit: (dialog) => {
        const name = readValue(dialog, 'name');
        if (!name) return 'Give the chapter a name.';
        const notes = readValue(dialog, 'notes');
        if (isEdit) {
          store.update((draft) => {
            const subject = draft.subjects.find((item) => item.id === subjectId);
            const target = subject?.chapters.find((item) => item.id === chapter.id);
            if (target) {
              target.name = name;
              target.notes = notes;
            }
          });
          toast('Chapter updated');
        } else {
          store.update((draft) => {
            const subject = draft.subjects.find((item) => item.id === subjectId);
            subject?.chapters.push({ id: uid('ch'), name, completed: false, notes });
          });
          expanded.add(subjectId);
          toast('Chapter added');
        }
        paint();
      }
    });
  }

  function notesDialog(subjectId, chapterId) {
    const subject = store.state.subjects.find((item) => item.id === subjectId);
    const chapter = subject?.chapters.find((item) => item.id === chapterId);
    if (!chapter) return;
    openDialog({
      title: `Notes · ${chapter.name}`,
      subtitle: subject?.name,
      submitLabel: 'Save notes',
      bodyHTML: field({
        label: 'Chapter notes',
        name: 'notes',
        type: 'textarea',
        value: chapter.notes,
        placeholder: 'Key ideas, formulas, questions to revisit…',
        rows: 6
      }),
      onSubmit: (dialog) => {
        const notes = readValue(dialog, 'notes');
        store.update((draft) => {
          const target = draft.subjects
            .find((item) => item.id === subjectId)
            ?.chapters.find((item) => item.id === chapterId);
          if (target) target.notes = notes;
        });
        toast(notes ? 'Notes saved' : 'Notes cleared');
        paint();
      }
    });
  }

  async function deleteSubject(subjectId) {
    const subject = store.state.subjects.find((item) => item.id === subjectId);
    if (!subject) return;
    const confirmed = await confirmDialog({
      title: `Delete “${subject.name}”?`,
      message: `This removes ${subject.chapters.length} ${
        subject.chapters.length === 1 ? 'chapter' : 'chapters'
      }, its timetable sessions and its exam syllabus entries. Study sessions are kept in your analytics.`,
      confirmLabel: 'Delete subject'
    });
    if (!confirmed) return;
    removeSubject(subjectId);
    expanded.delete(subjectId);
    toast('Subject deleted', 'info');
    paint();
  }

  async function deleteChapter(subjectId, chapterId) {
    const subject = store.state.subjects.find((item) => item.id === subjectId);
    const chapter = subject?.chapters.find((item) => item.id === chapterId);
    if (!chapter) return;
    const confirmed = await confirmDialog({
      title: `Delete “${chapter.name}”?`,
      message: 'This cannot be undone. Timetable slots and exam syllabus entries that use this chapter will be cleared.',
      confirmLabel: 'Delete chapter'
    });
    if (!confirmed) return;
    removeChapter(subjectId, chapterId);
    toast('Chapter deleted', 'info');
    paint();
  }

  function chapterRowHTML(subject, chapter) {
    return `<div class="chapter-row${chapter.completed ? ' is-done' : ''}">
      <button class="check${chapter.completed ? ' is-checked' : ''}" data-act="toggle-chapter" data-id="${subject.id}" data-chapter="${chapter.id}"
        aria-pressed="${chapter.completed}" aria-label="Mark ${escapeHtml(chapter.name)} as ${chapter.completed ? 'pending' : 'completed'}">${icon('check')}</button>
      <div class="chapter-row__body">
        <p class="chapter-row__name">${escapeHtml(chapter.name)}</p>
        ${chapter.notes ? `<p class="chapter-row__notes">${escapeHtml(chapter.notes)}</p>` : ''}
      </div>
      <div class="chapter-row__actions">
        <button class="icon-btn icon-btn--sm" data-act="chapter-notes" data-id="${subject.id}" data-chapter="${chapter.id}" title="Chapter notes" aria-label="Notes for ${escapeHtml(chapter.name)}">${icon('file-text')}</button>
        <button class="icon-btn icon-btn--sm" data-act="edit-chapter" data-id="${subject.id}" data-chapter="${chapter.id}" title="Edit chapter" aria-label="Edit ${escapeHtml(chapter.name)}">${icon('pencil')}</button>
        <button class="icon-btn icon-btn--sm is-danger" data-act="delete-chapter" data-id="${subject.id}" data-chapter="${chapter.id}" title="Delete chapter" aria-label="Delete ${escapeHtml(chapter.name)}">${icon('trash-2')}</button>
      </div>
    </div>`;
  }

  function subjectCard(subject) {
    const progress = subjectProgress(subject);
    const open = expanded.has(subject.id);
    const minutes = store.state.sessions
      .filter((session) => session.subjectId === subject.id)
      .reduce((total, session) => total + session.duration, 0);

    return `<article class="card subject-card">
      <header class="subject-card__head">
        <span class="dot" style="--dot-color:${subject.color};width:11px;height:11px"></span>
        <div class="subject-card__title">
          <h3>${escapeHtml(subject.name)}</h3>
          <p>${progress.done} of ${progress.total} chapters · ${formatMinutes(minutes)} studied</p>
        </div>
        <span class="subject-card__pct">${progress.pct}%</span>
        <div class="chapter-row__actions">
          <button class="icon-btn icon-btn--sm" data-act="edit-subject" data-id="${subject.id}" aria-label="Edit ${escapeHtml(subject.name)}">${icon('pencil')}</button>
          <button class="icon-btn icon-btn--sm is-danger" data-act="delete-subject" data-id="${subject.id}" aria-label="Delete ${escapeHtml(subject.name)}">${icon('trash-2')}</button>
        </div>
      </header>
      <div class="subject-card__bar">
        ${progressBar(progress.pct, progress.pct === 100 ? 'success' : '')}
        <small>${progress.total ? (progress.pct === 100 ? 'Syllabus complete' : `${progress.total - progress.done} chapters remaining`) : 'No chapters yet'}</small>
      </div>
      <button class="subject-card__toggle${open ? ' is-open' : ''}" data-act="toggle-subject" data-id="${subject.id}" aria-expanded="${open}">
        ${icon('book-open')} Chapters (${progress.total}) ${icon('chevron-down')}
      </button>
      ${
        open
          ? `<div class="chapter-list">${
              subject.chapters.length
                ? subject.chapters.map((chapter) => chapterRowHTML(subject, chapter)).join('')
                : `<p class="tiny faint" style="padding:6px 4px">No chapters yet — add the first one below.</p>`
            }</div>
            <div class="subject-card__foot">
              <button class="btn btn--ghost btn--sm btn--block" data-act="add-chapter" data-id="${subject.id}">${icon('plus')} Add chapter</button>
            </div>`
          : ''
      }
    </article>`;
  }

  function paint() {
    const state = store.state;
    const totalChapters = state.subjects.reduce((count, subject) => count + subject.chapters.length, 0);
    const doneChapters = state.subjects.reduce(
      (count, subject) => count + subject.chapters.filter((chapter) => chapter.completed).length,
      0
    );

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>${state.subjects.length} ${state.subjects.length === 1 ? 'subject' : 'subjects'}</h2>
          <p>${doneChapters}/${totalChapters} chapters complete${
            totalChapters ? ` · ${Math.round((doneChapters / totalChapters) * 100)}% of your syllabus` : ''
          }</p>
        </div>
        <div class="section-head__actions">
          ${
            state.subjects.length > 1
              ? `<button class="btn btn--ghost btn--sm" data-act="collapse-all">Collapse all</button>`
              : ''
          }
          <button class="btn btn--primary" data-act="new-subject">${icon('plus')} New subject</button>
        </div>
      </div>
      ${
        state.subjects.length
          ? `<div class="grid grid--subjects">${state.subjects.map(subjectCard).join('')}</div>`
          : card({
              body: emptyState({
                iconName: 'book-open',
                title: 'Start with a subject',
                text: 'Create subjects like Physics or Mathematics, then add the chapters inside them. Every progress number in the app builds on these chapters.',
                action: `<button class="btn btn--primary" data-act="new-subject">${icon('plus')} Create a subject</button>`
              })
            })
      }`;

    icons();
  }

  paint();
  return () => root.removeEventListener('click', onClick);
}
