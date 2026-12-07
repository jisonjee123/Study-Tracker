// Analytics: study time trends, subject split, completion and productivity.
import {
  minutesBySubject, minutesOn, overallProgress, store, streak, subjectProgress,
  totalMinutes, weekMinutes
} from '../store.js';
import { dateISO, formatMinutes, lastDays, escapeHtml } from '../utils.js';
import { barChart, destroyCharts, doughnutChart } from '../charts.js';
import { card, emptyState, icon, icons, progressBar } from '../ui.js';

export default function analytics(root) {
  root.addEventListener('click', onClick);
  paint();
  return () => {
    root.removeEventListener('click', onClick);
    destroyCharts();
  };

  function onClick(event) {
    if (event.target.closest('[data-act="new-subject"]')) location.hash = '#/subjects';
  }

  function statCard({ label, value, note, iconName, chip }) {
    return `<article class="card stat">
      <div class="stat__top">
        <span class="stat__label">${escapeHtml(label)}</span>
        <span class="icon-chip ${chip || ''}">${icon(iconName)}</span>
      </div>
      <p class="stat__value">${value}</p>
      <p class="stat__note">${note}</p>
    </article>`;
  }

  function paint() {
    destroyCharts();
    const state = store.state;
    const days = lastDays(7);
    const values = days.map((day) => minutesOn(dateISO(day)));
    const lastWeekTotal = values.reduce((total, value) => total + value, 0);
    const activeDays = values.filter((value) => value > 0).length;
    const average = activeDays ? Math.round(lastWeekTotal / activeDays) : 0;
    const bestIndex = values.indexOf(Math.max(...values));
    const bestDay = lastWeekTotal > 0 ? days[bestIndex] : null;
    const overall = overallProgress();
    const bySubject = minutesBySubject();
    const totalTracked = totalMinutes();
    const pomodoros = state.sessions.filter((session) => session.mode === 'pomodoro').length;
    const completedTasks = state.tasks.filter((task) => task.completed).length;
    const pendingTaskCount = state.tasks.length - completedTasks;

    const stats = `<div class="grid grid--stats">
      ${statCard({
        label: 'Total study time',
        value: formatMinutes(totalTracked),
        note: `${state.sessions.length} saved ${state.sessions.length === 1 ? 'session' : 'sessions'}`,
        iconName: 'clock'
      })}
      ${statCard({
        label: 'This week',
        value: formatMinutes(weekMinutes()),
        note: `${formatMinutes(lastWeekTotal)} in the last 7 days`,
        iconName: 'trending-up',
        chip: 'icon-chip--info'
      })}
      ${statCard({
        label: 'Study streak',
        value: `${streak()} ${streak() === 1 ? 'day' : 'days'}`,
        note: streak() ? 'Consecutive days with a session' : 'Save a session to start a streak',
        iconName: 'flame',
        chip: 'icon-chip--warning'
      })}
      ${statCard({
        label: 'Daily average',
        value: formatMinutes(average),
        note: activeDays ? `Across ${activeDays} active ${activeDays === 1 ? 'day' : 'days'}` : 'No sessions in the last 7 days',
        iconName: 'target',
        chip: 'icon-chip--success'
      })}
    </div>`;

    const trendCard = card({
      title: 'Study time — last 7 days',
      iconName: 'chart-column',
      body: `<div class="chart-box"><canvas id="trendChart" aria-label="Study minutes over the last 7 days" role="img"></canvas></div>
        <div class="chart-legend">
          <span class="chart-legend__item"><span class="chart-legend__dot" style="background:var(--primary)"></span>Minutes studied</span>
          <span class="chart-legend__item">${lastWeekTotal ? `${formatMinutes(lastWeekTotal)} total · ${formatMinutes(average)} per active day` : 'No sessions logged yet'}</span>
        </div>`
    });

    const subjectCard = card({
      title: 'Time by subject',
      iconName: 'book-open',
      chipClass: 'icon-chip--info',
      body: bySubject.length
        ? `<div class="chart-box"><canvas id="subjectChart" aria-label="Study time share by subject" role="img"></canvas></div>
          <div class="chart-legend">
            ${bySubject
              .map(
                (entry) =>
                  `<span class="chart-legend__item"><span class="chart-legend__dot" style="background:${entry.subject.color}"></span>${escapeHtml(entry.subject.name)} · ${formatMinutes(entry.minutes)}</span>`
              )
              .join('')}
          </div>`
        : emptyState({
            iconName: 'pie-chart',
            title: 'No subject data yet',
            text: 'Tag your study sessions with a subject to see where your hours go.'
          })
    });

    const completionBody = state.subjects.length
      ? `<div>${state.subjects
          .map((subject) => {
            const progress = subjectProgress(subject);
            return `<div class="completion-row">
              <span class="completion-row__name"><span class="dot" style="--dot-color:${subject.color};display:inline-block;margin-right:7px"></span>${escapeHtml(subject.name)}</span>
              <span class="completion-row__bar">${progressBar(progress.pct, progress.pct === 100 ? 'success' : '')}</span>
              <span class="completion-row__value">${progress.done}/${progress.total}</span>
            </div>`;
          })
          .join('')}</div>`
      : emptyState({ iconName: 'book-open', title: 'Nothing to measure yet', text: 'Add subjects and chapters to see completion statistics.' });

    const productivityBody = `<div class="list">
      <div class="list-item">
        <span class="icon-chip icon-chip--success">${icon('check-circle')}</span>
        <div class="list-item__body"><p class="list-item__title">${completedTasks} tasks completed</p><p class="tiny muted">${pendingTaskCount} still pending</p></div>
      </div>
      <div class="list-item">
        <span class="icon-chip icon-chip--info">${icon('timer')}</span>
        <div class="list-item__body"><p class="list-item__title">${pomodoros} Pomodoro ${pomodoros === 1 ? 'block' : 'blocks'}</p><p class="tiny muted">${state.sessions.length - pomodoros} stopwatch sessions</p></div>
      </div>
      <div class="list-item">
        <span class="icon-chip icon-chip--warning">${icon('zap')}</span>
        <div class="list-item__body"><p class="list-item__title">${bestDay ? `Best day: ${bestDay.toLocaleDateString(undefined, { weekday: 'long' })}` : 'No best day yet'}</p><p class="tiny muted">${bestDay ? formatMinutes(values[bestIndex]) : 'Start a session to set a benchmark'}</p></div>
      </div>
      <div class="list-item">
        <span class="icon-chip">${icon('book-open')}</span>
        <div class="list-item__body"><p class="list-item__title">${overall.done}/${overall.total || 0} chapters complete</p><p class="tiny muted">${overall.pct}% of your syllabus</p></div>
      </div>
    </div>`;

    root.innerHTML = `
      ${stats}
      <div class="grid grid--split" style="margin-top:16px">
        ${trendCard}
        ${subjectCard}
      </div>
      <div class="grid grid--2" style="margin-top:16px">
        ${card({ title: 'Chapter completion by subject', iconName: 'check-circle', chipClass: 'icon-chip--success', body: completionBody })}
        ${card({ title: 'Productivity overview', iconName: 'zap', chipClass: 'icon-chip--warning', body: productivityBody })}
      </div>`;

    icons();

    const trendCanvas = root.querySelector('#trendChart');
    if (trendCanvas) {
      barChart(trendCanvas, {
        labels: days.map((day) => day.toLocaleDateString(undefined, { weekday: 'short' })),
        values,
        label: 'Minutes studied'
      });
    }

    const subjectCanvas = root.querySelector('#subjectChart');
    if (subjectCanvas && bySubject.length) {
      doughnutChart(
        subjectCanvas,
        bySubject.map((entry) => ({
          label: entry.subject.name,
          value: entry.minutes,
          color: entry.subject.color
        }))
      );
    }
  }
}
