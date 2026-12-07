// Application shell: navigation, routing, theme and sidebar summary.
import { pendingTasks, store, todayMinutes, upcomingExams } from './store.js';
import { DAY_NAMES, formatLongDate, formatMinutes, clamp } from './utils.js';
import { icon, icons, progressBar } from './ui.js';
import { destroyCharts } from './charts.js';

import dashboard from './views/dashboard.js';
import subjects from './views/subjects.js';
import timetable from './views/timetable.js';
import tasks from './views/tasks.js';
import timer from './views/timer.js';
import exams from './views/exams.js';
import analytics from './views/analytics.js';
import settings from './views/settings.js';

const ROUTES = {
  dashboard: { title: 'Dashboard', subtitle: 'Your study progress at a glance', iconName: 'layout-dashboard', view: dashboard },
  subjects: { title: 'My Subjects', subtitle: 'Subjects, chapters and completion', iconName: 'book-open', view: subjects },
  timetable: { title: 'Timetable', subtitle: 'Your weekly study schedule', iconName: 'calendar-days', view: timetable },
  tasks: { title: 'To-Do List', subtitle: 'Tasks, deadlines and priorities', iconName: 'list-checks', view: tasks },
  timer: { title: 'Study Timer', subtitle: 'Stopwatch and Pomodoro sessions', iconName: 'timer', view: timer },
  exams: { title: 'Exam Planner', subtitle: 'Exams, syllabuses and preparation', iconName: 'graduation-cap', view: exams },
  analytics: { title: 'Study Analytics', subtitle: 'How your study time adds up', iconName: 'chart-column', view: analytics },
  settings: { title: 'Settings', subtitle: 'Preferences and your data', iconName: 'settings', view: settings }
};

const NAV_GROUPS = [
  { label: 'Overview', items: ['dashboard'] },
  { label: 'Organise', items: ['subjects', 'timetable', 'tasks'] },
  { label: 'Focus', items: ['timer', 'exams', 'analytics'] },
  { label: 'System', items: ['settings'] }
];

const nav = document.getElementById('nav');
const view = document.getElementById('view');
const pageTitle = document.getElementById('pageTitle');
const pageSubtitle = document.getElementById('pageSubtitle');
const todayPill = document.getElementById('todayPill');
const sidebar = document.getElementById('sidebar');
const scrim = document.getElementById('scrim');
const menuBtn = document.getElementById('menuBtn');
const themeBtn = document.getElementById('themeBtn');
const focusCard = document.getElementById('focusCard');

let cleanup = null;
let currentRoute = null;

/* ---------- navigation ---------- */

function navCount(key) {
  if (key === 'tasks') return pendingTasks().length || '';
  if (key === 'exams') return upcomingExams(50).length || '';
  if (key === 'subjects') return store.state.subjects.length || '';
  return '';
}

function renderNav() {
  nav.innerHTML = NAV_GROUPS.map(
    (group) => `
      <p class="nav__label">${group.label}</p>
      ${group.items
        .map((key) => {
          const route = ROUTES[key];
          const count = navCount(key);
          return `<a class="nav-item${key === currentRoute ? ' is-active' : ''}" href="#/${key}" data-nav="${key}">
            ${icon(route.iconName)}
            <span>${route.title}</span>
            ${count ? `<span class="nav-item__count">${count}</span>` : ''}
          </a>`;
        })
        .join('')}
    `
  ).join('');
  icons();
}

function closeSidebar() {
  sidebar.classList.remove('is-open');
  scrim.hidden = true;
  menuBtn.setAttribute('aria-expanded', 'false');
}

function toggleSidebar() {
  const open = sidebar.classList.toggle('is-open');
  scrim.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
}

menuBtn.addEventListener('click', toggleSidebar);
scrim.addEventListener('click', closeSidebar);
nav.addEventListener('click', (event) => {
  if (event.target.closest('[data-nav]')) closeSidebar();
});

/* ---------- theme ---------- */

const lightMedia = window.matchMedia('(prefers-color-scheme: light)');

function resolvedTheme() {
  const preference = store.state.settings.theme;
  if (preference === 'system') return lightMedia.matches ? 'light' : 'dark';
  return preference === 'light' ? 'light' : 'dark';
}

function applyTheme() {
  const theme = resolvedTheme();
  document.documentElement.dataset.theme = theme;
  themeBtn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
  icons();
}

themeBtn.addEventListener('click', () => {
  const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
  store.update((draft) => {
    draft.settings.theme = next;
  });
  applyTheme();
  rerender();
});

lightMedia.addEventListener('change', () => {
  if (store.state.settings.theme !== 'system') return;
  applyTheme();
  rerender();
});

// Settings view requests a repaint when the stored theme changes.
window.addEventListener('study-theme-change', () => {
  applyTheme();
  rerender();
});

/* ---------- sidebar summary ---------- */

function renderFocusCard() {
  const goal = store.state.settings.dailyGoal || 0;
  const minutes = todayMinutes();
  const pct = goal ? clamp(Math.round((minutes / goal) * 100), 0, 100) : 0;
  focusCard.innerHTML = `
    <p class="focus-card__head">${icon('timer')} Today</p>
    <p class="focus-card__value">${formatMinutes(minutes)}<span>${goal ? ` / ${formatMinutes(goal)}` : ''}</span></p>
    ${progressBar(pct, pct >= 100 ? 'success' : '')}
    <p class="focus-card__note">${goal ? `${pct}% of your daily goal` : 'Set a daily goal in Settings'}</p>`;
  icons();
}

/* ---------- routing ---------- */

function currentKey() {
  const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0].trim();
  return Object.prototype.hasOwnProperty.call(ROUTES, raw) ? raw : 'dashboard';
}

function rerender() {
  const key = currentKey();
  if (key !== currentRoute) {
    renderRoute();
    return;
  }
  destroyCharts();
  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch (error) {
      console.warn('[study-tracker] View cleanup failed', error);
    }
  }
  cleanup = null;
  view.innerHTML = '';
  cleanup = ROUTES[key].view(view) || null;
  icons();
}

function renderRoute() {
  const key = currentKey();
  currentRoute = key;
  const route = ROUTES[key];

  destroyCharts();
  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch (error) {
      console.warn('[study-tracker] View cleanup failed', error);
    }
  }
  cleanup = null;

  pageTitle.textContent = route.title;
  pageSubtitle.textContent = route.subtitle;
  document.title = `${route.title} · Study Tracker`;
  todayPill.textContent = formatLongDate();

  view.innerHTML = '';
  cleanup = route.view(view) || null;
  renderNav();
  icons();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', renderRoute);

if (!location.hash) {
  location.replace('#/dashboard');
}

/* ---------- boot ---------- */

applyTheme();
store.subscribe(renderFocusCard);
renderFocusCard();
renderRoute();
