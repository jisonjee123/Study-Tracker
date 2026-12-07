// Settings: appearance, daily goal and data management.
import { loadDemoData, store } from '../store.js';
import { dateISO, escapeHtml } from '../utils.js';
import { card, confirmDialog, field, icon, icons, segmented, toast } from '../ui.js';

const THEMES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' }
];

export default function settings(root) {
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('submit', onSubmit);

  function onClick(event) {
    const themeChoice = event.target.closest('[data-segmented="theme-choice"] button');
    if (themeChoice) {
      store.update((draft) => {
        draft.settings.theme = themeChoice.dataset.value;
      });
      window.dispatchEvent(new CustomEvent('study-theme-change'));
      return;
    }

    const trigger = event.target.closest('[data-act]');
    if (!trigger || !root.contains(trigger)) return;

    switch (trigger.dataset.act) {
      case 'export':
        exportData();
        break;
      case 'import':
        root.querySelector('#importFile')?.click();
        break;
      case 'demo':
        loadDemo();
        break;
      case 'reset':
        resetData();
        break;
      default:
        break;
    }
  }

  function onChange(event) {
    if (!event.target.matches('#importFile')) return;
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid file');
        store.replace(parsed);
        toast('Data imported');
        paint();
      } catch (error) {
        console.error(error);
        toast('That file could not be read as Study Tracker data', 'error');
      }
      event.target.value = '';
    };
    reader.onerror = () => toast('Could not read that file', 'error');
    reader.readAsText(file);
  }

  function onSubmit(event) {
    const form = event.target.closest('[data-goal-form]');
    if (!form) return;
    event.preventDefault();
    const value = Number(form.querySelector('[name="goal"]').value);
    if (!Number.isFinite(value) || value < 0 || value > 1440) {
      toast('Choose a daily goal between 0 and 1440 minutes', 'error');
      return;
    }
    store.update((draft) => {
      draft.settings.dailyGoal = Math.round(value);
    });
    toast('Daily goal updated');
    paint();
  }

  function exportData() {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-tracker-${dateISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Backup downloaded');
  }

  async function loadDemo() {
    const state = store.state;
    const hasData = state.subjects.length || state.tasks.length || state.sessions.length || state.exams.length;
    if (hasData) {
      const confirmed = await confirmDialog({
        title: 'Replace current data?',
        message: 'Loading sample data replaces your subjects, timetable, tasks, sessions and exams. Export a backup first if you want to keep them.',
        confirmLabel: 'Load sample data',
        variant: 'primary'
      });
      if (!confirmed) return;
    }
    loadDemoData();
    toast('Sample study data loaded');
    paint();
  }

  async function resetData() {
    const confirmed = await confirmDialog({
      title: 'Delete all Study Tracker data?',
      message: 'Subjects, chapters, timetable sessions, tasks, study sessions and exams are removed from this browser. This cannot be undone.',
      confirmLabel: 'Delete everything'
    });
    if (!confirmed) return;
    store.reset();
    toast('All data cleared', 'info');
    paint();
  }

  function paint() {
    const state = store.state;
    const goal = state.settings.dailyGoal || 0;
    const sizeKb = Math.max(1, Math.round(new Blob([store.exportJSON()]).size / 1024));

    root.innerHTML = `
      <div class="settings-grid">
        ${card({
          title: 'Appearance',
          iconName: 'moon',
          body: `
            <div class="setting-row">
              <div class="setting-row__body">
                <p class="setting-row__title">Colour theme</p>
                <p class="setting-row__desc">Dark keeps late sessions comfortable; light keeps daytime sessions crisp.</p>
              </div>
              <div class="setting-row__control">
                ${segmented('theme-choice', THEMES, state.settings.theme)}
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-row__body">
                <p class="setting-row__title">Daily study goal</p>
                <p class="setting-row__desc">Shown on the dashboard and in the sidebar. Set 0 to hide goal progress.</p>
              </div>
              <div class="setting-row__control">
                <form class="goal-input" data-goal-form>
                  <input class="input" type="number" name="goal" min="0" max="1440" step="15" value="${goal}" aria-label="Daily study goal in minutes" />
                  <span>min / day</span>
                  <button class="btn btn--subtle btn--sm" type="submit">Save</button>
                </form>
              </div>
            </div>`
        })}

        ${card({
          title: 'Your data',
          iconName: 'save',
          chipClass: 'icon-chip--info',
          body: `
            <div class="setting-row">
              <div class="setting-row__body">
                <p class="setting-row__title">Stored in this browser</p>
                <p class="setting-row__desc">${state.subjects.length} subjects · ${state.tasks.length} tasks · ${state.sessions.length} sessions · ${state.exams.length} exams · ${sizeKb} KB</p>
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-row__body">
                <p class="setting-row__title">Backup</p>
                <p class="setting-row__desc">Download a JSON snapshot or restore one. Nothing leaves your device.</p>
              </div>
              <div class="setting-row__control" style="display:flex;gap:8px;flex-wrap:wrap">
                <button class="btn btn--ghost btn--sm" data-act="export">${icon('download')} Export</button>
                <button class="btn btn--ghost btn--sm" data-act="import">${icon('upload')} Import</button>
                <input type="file" id="importFile" accept="application/json,.json" hidden />
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-row__body">
                <p class="setting-row__title">Sample data</p>
                <p class="setting-row__desc">Explore the app with three subjects, a timetable, tasks and two exams.</p>
              </div>
              <div class="setting-row__control">
                <button class="btn btn--ghost btn--sm" data-act="demo">${icon('sparkles')} Load sample data</button>
              </div>
            </div>
            <div class="setting-row">
              <div class="setting-row__body">
                <p class="setting-row__title">Clear everything</p>
                <p class="setting-row__desc">Removes all study data from this browser.</p>
              </div>
              <div class="setting-row__control">
                <button class="btn btn--danger btn--sm" data-act="reset">${icon('trash-2')} Reset data</button>
              </div>
            </div>`
        })}

        ${card({
          title: 'How progress is calculated',
          iconName: 'target',
          chipClass: 'icon-chip--success',
          body: `<div class="list">
            <div class="list-item"><span class="icon-chip icon-chip--success">${icon('check')}</span><div class="list-item__body"><p class="list-item__title">Subject progress</p><p class="tiny muted">Completed chapters ÷ total chapters for that subject.</p></div></div>
            <div class="list-item"><span class="icon-chip">${icon('book-open')}</span><div class="list-item__body"><p class="list-item__title">Overall progress</p><p class="tiny muted">Every chapter across every subject, weighted equally.</p></div></div>
            <div class="list-item"><span class="icon-chip icon-chip--warning">${icon('graduation-cap')}</span><div class="list-item__body"><p class="list-item__title">Exam preparation</p><p class="tiny muted">Separate from chapter completion — a chapter can be studied but still need revision.</p></div></div>
            <div class="list-item"><span class="icon-chip icon-chip--info">${icon('timer')}</span><div class="list-item__body"><p class="list-item__title">Study time</p><p class="tiny muted">Only saved timer sessions count. Minimum one minute per session.</p></div></div>
          </div>`
        })}
      </div>`;

    icons();
  }

  paint();
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
    root.removeEventListener('submit', onSubmit);
  };
}
