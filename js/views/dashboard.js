// Dashboard: the cross-module overview.
import {
  examProgress, overallProgress, pendingTasks, store, streak, subjectProgress,
  tasksForToday, timetableForDay, upcomingExams, weekMinutes, todayMinutes
} from '../store.js';
import {
  DAY_SHORT, daysUntil, escapeHtml, formatDateRange, formatLongDate, formatMinutes,
  formatTime, relativeDay, todayISO, clamp
} from '../utils.js';
import { card, emptyState, icon, icons, progressBar } from '../ui.js';

export default function dashboard(root) {
  root.addEventListener('click', onClick);
  paint();
  return () => root.removeEventListener('click', onClick);

  function onClick(event) {
    const toggle = event.target.closest('[data-act="toggle-task"]');
    if (toggle) {
      const id = toggle.dataset.id;
      store.update((draft) => {
        const task = draft.tasks.find((item) => item.id === id);
        if (task) task.completed = !task.completed;
      });
      paint();
    }
  }

  function statCard({ label, value, unit = '', note, iconName, chip = '' }) {
    return `<article class="card stat">
      <div class="stat__top">
        <span class="stat__label">${escapeHtml(label)}</span>
        <span class="icon-chip ${chip}">${icon(iconName)}</span>
      </div>
      <p class="stat__value">${value}${unit ? `<small>${escapeHtml(unit)}</small>` : ''}</p>
      <p class="stat__note">${note}</p>
    </article>`;
  }

  function paint() {
    const state = store.state;
    const overall = overallProgress();
    const minutesToday = todayMinutes();
    const goal = state.settings.dailyGoal || 0;
    const goalPct = goal ? clamp(Math.round((minutesToday / goal) * 100), 0, 100) : 0;
    const streakDays = streak();
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

    const todayTasks = tasksForToday();
    const allPending = pendingTasks();
    const nextExams = upcomingExams(3);
    const todaySlots = timetableForDay(new Date().getDay());
    const pendingChapters = overall.total - overall.done;

    const hero = `<section class="hero">
      <div class="hero__copy">
        <p class="hero__eyebrow">${escapeHtml(formatLongDate())}</p>
        <h2>${greeting} — let's make today count</h2>
        <p>${
          overall.total
            ? `${overall.done} of ${overall.total} chapters complete across ${state.subjects.length} ${
                state.subjects.length === 1 ? 'subject' : 'subjects'
              }. ${pendingChapters} ${pendingChapters === 1 ? 'chapter' : 'chapters'} still to go.`
            : 'Add your first subject to start tracking chapters, study sessions and exams.'
        }</p>
        <div class="hero__actions">
          <a class="btn btn--primary" href="${overall.total ? '#/timer' : '#/subjects'}">${icon(
      overall.total ? 'play' : 'plus'
    )} ${overall.total ? 'Start a study session' : 'Add a subject'}</a>
          <a class="btn btn--ghost" href="#/tasks">${icon('list-checks')} Review tasks</a>
        </div>
      </div>
      <div class="hero__ring">
        <div class="ring" style="--pct:${overall.pct}"><span class="ring__label">${overall.pct}%</span></div>
        <div>
          <p class="tiny faint">Overall progress</p>
          <p class="strong">${overall.done} / ${overall.total || 0} chapters</p>
        </div>
      </div>
    </section>`;

    const stats = `<div class="grid grid--stats">
      ${statCard({
        label: 'Subjects',
        value: state.subjects.length,
        note: `${overall.total} ${overall.total === 1 ? 'chapter' : 'chapters'} tracked`,
        iconName: 'book-open'
      })}
      ${statCard({
        label: 'Chapters complete',
        value: overall.done,
        unit: `/ ${overall.total}`,
        note: overall.total ? `${overall.pct}% of the syllabus` : 'Add chapters to track progress',
        iconName: 'check-circle',
        chip: 'icon-chip--success'
      })}
      ${statCard({
        label: 'Studied today',
        value: formatMinutes(minutesToday),
        note: goal ? `${goalPct}% of a ${formatMinutes(goal)} goal` : `${formatMinutes(weekMinutes())} in the last 7 days`,
        iconName: 'clock',
        chip: 'icon-chip--info'
      })}
      ${statCard({
        label: 'Study streak',
        value: streakDays,
        unit: streakDays === 1 ? 'day' : 'days',
        note: streakDays > 1 ? 'Keep the momentum going' : 'One session starts a streak',
        iconName: 'flame',
        chip: 'icon-chip--warning'
      })}
    </div>`;

    const subjectRows = state.subjects.length
      ? `<div>${state.subjects
          .map((subject) => {
            const progressInfo = subjectProgress(subject);
            return `<div class="subject-line">
              <div class="subject-line__head">
                <span class="dot" style="--dot-color:${subject.color}"></span>
                <span class="subject-line__name">${escapeHtml(subject.name)}</span>
                <span class="subject-line__pct">${progressInfo.done}/${progressInfo.total}</span>
              </div>
              ${progressBar(progressInfo.pct, progressInfo.pct === 100 ? 'success' : '')}
            </div>`;
          })
          .join('')}</div>`
      : emptyState({
          iconName: 'book-open',
          title: 'No subjects yet',
          text: 'Create a subject and add its chapters to unlock progress tracking.',
          action: `<a class="btn btn--primary btn--sm" href="#/subjects">${icon('plus')} Add your first subject</a>`
        });

    const taskBody = todayTasks.length
      ? `<div class="list">${todayTasks
          .slice(0, 5)
          .map((task) => {
            const subject = state.subjects.find((item) => item.id === task.subjectId);
            const overdue = task.deadline && task.deadline < todayISO();
            return `<div class="list-item">
              <button class="check" data-act="toggle-task" data-id="${task.id}" aria-label="Complete ${escapeHtml(task.title)}">${icon('check')}</button>
              <div class="list-item__body">
                <p class="list-item__title">${escapeHtml(task.title)}</p>
                <div class="list-item__meta">
                  ${subject ? `<span class="chip"><span class="chip__dot" style="--chip-color:${subject.color}"></span>${escapeHtml(subject.name)}</span>` : ''}
                  ${task.deadline ? `<span class="${overdue ? 'strong' : ''}" style="color:${overdue ? 'var(--danger)' : 'inherit'}">${escapeHtml(relativeDay(task.deadline))}</span>` : '<span>No deadline</span>'}
                </div>
              </div>
            </div>`;
          })
          .join('')}</div>
        ${
          todayTasks.length > 5
            ? `<p class="tiny faint" style="margin-top:10px">+ ${todayTasks.length - 5} more due</p>`
            : ''
        }`
      : emptyState({
          iconName: 'list-todo',
          title: 'Nothing due today',
          text: allPending.length ? `You still have ${allPending.length} upcoming ${allPending.length === 1 ? 'task' : 'tasks'}.` : 'Your task list is clear.',
          action: `<a class="btn btn--ghost btn--sm" href="#/tasks">${icon('plus')} Add a task</a>`
        });

    const examBody = nextExams.length
      ? `<div class="list">${nextExams
          .map((exam) => {
            const info = examProgress(exam);
            const days = daysUntil(exam.startDate);
            const tone = days <= 3 ? 'danger' : days <= 7 ? 'warning' : 'info';
            return `<a class="list-item" href="#/exams">
              <span class="icon-chip icon-chip--warning">${icon('graduation-cap')}</span>
              <div class="list-item__body">
                <p class="list-item__title">${escapeHtml(exam.name)}</p>
                <div class="list-item__meta"><span>${escapeHtml(formatDateRange(exam.startDate, exam.endDate))}${exam.time ? ` · ${escapeHtml(formatTime(exam.time))}` : ''}</span><span>·</span><span>${info.done}/${info.total} prepared</span></div>
                <div style="margin-top:6px">${progressBar(info.pct, info.pct >= 70 ? 'success' : info.pct >= 40 ? 'warning' : 'danger')}</div>
              </div>
              <span class="badge badge--${tone}">${days < 0 ? 'Ongoing' : days === 0 ? 'Today' : days === 1 ? '1 day' : `${days} days`}</span>
            </a>`;
          })
          .join('')}</div>`
      : emptyState({
          iconName: 'graduation-cap',
          title: 'No exams scheduled',
          text: 'Add an exam to track a separate preparation checklist.',
          action: `<a class="btn btn--ghost btn--sm" href="#/exams">${icon('plus')} Plan an exam</a>`
        });

    const scheduleBody = todaySlots.length
      ? `<div class="list">${todaySlots
          .map((slot) => {
            const subject = state.subjects.find((item) => item.id === slot.subjectId);
            const chapter = subject?.chapters.find((item) => item.id === slot.chapterId);
            return `<div class="session-line" style="--session-color:${subject?.color || 'var(--primary)'}">
              <span class="session-line__time">${escapeHtml(formatTime(slot.startTime))}</span>
              <div class="list-item__body">
                <p class="list-item__title">${escapeHtml(subject?.name || 'Subject removed')}</p>
                <div class="list-item__meta"><span>${escapeHtml(chapter?.name || 'General study')}</span><span>·</span><span>until ${escapeHtml(formatTime(slot.endTime))}</span></div>
              </div>
            </div>`;
          })
          .join('')}</div>`
      : emptyState({
          iconName: 'calendar-days',
          title: `Nothing planned for ${DAY_SHORT[new Date().getDay()]}`,
          text: 'Block out study time in your timetable so it actually happens.',
          action: `<a class="btn btn--ghost btn--sm" href="#/timetable">${icon('plus')} Plan a session</a>`
        });

    root.innerHTML = `
      ${hero}
      ${stats}
      <div class="grid grid--split" style="margin-top:16px">
        <div class="grid" style="gap:16px">
          ${card({
            title: 'Subject progress',
            iconName: 'book-open',
            action: `<a class="card__action" href="#/subjects">Manage ${icon('arrow-right')}</a>`,
            body: subjectRows
          })}
          ${card({
            title: `Today's schedule`,
            iconName: 'calendar-days',
            action: `<a class="card__action" href="#/timetable">Timetable ${icon('arrow-right')}</a>`,
            body: scheduleBody
          })}
        </div>
        <div class="grid" style="gap:16px">
          ${card({
            title: `Today's tasks`,
            iconName: 'list-checks',
            action: `<a class="card__action" href="#/tasks">View all ${icon('arrow-right')}</a>`,
            body: taskBody
          })}
          ${card({
            title: 'Upcoming exams',
            iconName: 'graduation-cap',
            chipClass: 'icon-chip--warning',
            action: `<a class="card__action" href="#/exams">Planner ${icon('arrow-right')}</a>`,
            body: examBody
          })}
        </div>
      </div>`;

    icons();
  }
}
