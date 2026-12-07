// To-do list: tasks with deadlines, priorities and subject links.
import { pendingTasks, store } from '../store.js';
import { escapeHtml, relativeDay, todayISO, uid } from '../utils.js';
import {
  card, confirmDialog, emptyState, field, icon, icons, openDialog, readValue, segmented, toast
} from '../ui.js';

let filter = 'pending';
let subjectFilter = 'all';

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' }
];

const PRIORITY_META = {
  low: { label: 'Low priority', variant: 'info', color: 'var(--info)' },
  medium: { label: 'Medium priority', variant: 'warning', color: 'var(--warning)' },
  high: { label: 'High priority', variant: 'danger', color: 'var(--danger)' }
};

export default function tasks(root) {
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);

  function onChange(event) {
    if (event.target.matches('[data-subject-filter]')) {
      subjectFilter = event.target.value;
      paint();
    }
  }

  function onClick(event) {
    const segment = event.target.closest('[data-segmented="task-filter"] button');
    if (segment) {
      filter = segment.dataset.value;
      paint();
      return;
    }

    const trigger = event.target.closest('[data-act]');
    if (!trigger || !root.contains(trigger)) return;
    const { act, id } = trigger.dataset;

    if (act === 'new-task') taskDialog(null);
    else if (act === 'edit-task') taskDialog(store.state.tasks.find((item) => item.id === id) || null);
    else if (act === 'delete-task') deleteTask(id);
    else if (act === 'toggle-task') {
      store.update((draft) => {
        const task = draft.tasks.find((item) => item.id === id);
        if (task) task.completed = !task.completed;
      });
      const task = store.state.tasks.find((item) => item.id === id);
      if (task?.completed) toast('Task completed — nice work');
      paint();
    }
  }

  function deleteTask(id) {
    const task = store.state.tasks.find((item) => item.id === id);
    if (!task) return;
    confirmDialog({
      title: 'Delete this task?',
      message: `“${task.title}” will be removed from your to-do list.`
    }).then((confirmed) => {
      if (!confirmed) return;
      store.update((draft) => {
        draft.tasks = draft.tasks.filter((item) => item.id !== id);
      });
      toast('Task deleted', 'info');
      paint();
    });
  }

  function taskDialog(task) {
    const state = store.state;
    openDialog({
      title: task ? 'Edit task' : 'New task',
      subtitle: 'Small, specific tasks are easier to finish.',
      submitLabel: task ? 'Save task' : 'Add task',
      bodyHTML: `
        ${field({ label: 'Task', name: 'title', value: task?.title || '', placeholder: 'e.g. Revise integration formulas', required: true })}
        <div class="field-row">
          ${field({ label: 'Due date', name: 'deadline', type: 'date', value: task?.deadline || '', optional: true })}
          ${field({
            label: 'Priority',
            name: 'priority',
            type: 'select',
            value: task?.priority || 'medium',
            options: PRIORITIES
          })}
        </div>
        ${field({
          label: 'Subject',
          name: 'subjectId',
          type: 'select',
          value: task?.subjectId || '',
          options: [{ value: '', label: 'No subject' }, ...state.subjects.map((subject) => ({ value: subject.id, label: subject.name }))],
          optional: true
        })}`,
      onSubmit: (dialog) => {
        const title = readValue(dialog, 'title');
        if (!title) return 'Describe the task in a few words.';
        const payload = {
          title,
          deadline: readValue(dialog, 'deadline'),
          priority: readValue(dialog, 'priority') || 'medium',
          subjectId: readValue(dialog, 'subjectId')
        };

        if (task) {
          store.update((draft) => {
            const target = draft.tasks.find((item) => item.id === task.id);
            if (target) Object.assign(target, payload);
          });
          toast('Task updated');
        } else {
          store.update((draft) => {
            draft.tasks.push({ id: uid('task'), completed: false, createdAt: new Date().toISOString(), ...payload });
          });
          toast('Task added');
        }
        paint();
      }
    });
  }

  function visibleTasks() {
    const all = store.state.tasks;
    const bySubject = subjectFilter === 'all' ? all : all.filter((task) => task.subjectId === subjectFilter);
    if (filter === 'completed') {
      return bySubject
        .filter((task) => task.completed)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    if (filter === 'all') {
      const pending = pendingTasks().filter((task) => bySubject.includes(task));
      const done = bySubject
        .filter((task) => task.completed)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return [...pending, ...done];
    }
    return pendingTasks().filter((task) => bySubject.includes(task));
  }

  function taskRow(task) {
    const state = store.state;
    const subject = state.subjects.find((item) => item.id === task.subjectId);
    const priority = PRIORITY_META[task.priority] || PRIORITY_META.medium;
    const overdue = !task.completed && task.deadline && task.deadline < todayISO();
    const dueToday = !task.completed && task.deadline === todayISO();

    return `<div class="task-row${overdue ? ' is-overdue' : ''}${task.completed ? ' is-done' : ''}">
      <span class="priority-bar" style="--priority-color:${priority.color}" title="${escapeHtml(priority.label)}"></span>
      <button class="check${task.completed ? ' is-checked' : ''}" data-act="toggle-task" data-id="${task.id}"
        aria-pressed="${task.completed}" aria-label="Mark ${escapeHtml(task.title)} as ${task.completed ? 'pending' : 'complete'}">${icon('check')}</button>
      <div class="task-row__body">
        <p class="task-row__title">${escapeHtml(task.title)}</p>
        <div class="task-row__meta">
          ${subject ? `<span class="chip"><span class="chip__dot" style="--chip-color:${subject.color}"></span>${escapeHtml(subject.name)}</span>` : '<span>Personal</span>'}
          ${
            task.deadline
              ? `<span style="color:${overdue ? 'var(--danger)' : dueToday ? 'var(--warning)' : 'inherit'};font-weight:${overdue || dueToday ? '700' : '600'}">${escapeHtml(relativeDay(task.deadline))}</span>`
              : '<span>No deadline</span>'
          }
          <span class="badge badge--${priority.variant}">${escapeHtml(priority.label.split(' ')[0])}</span>
          ${overdue ? '<span class="badge badge--danger">Overdue</span>' : ''}
        </div>
      </div>
      <div class="task-row__aside">
        <button class="icon-btn icon-btn--sm" data-act="edit-task" data-id="${task.id}" aria-label="Edit ${escapeHtml(task.title)}">${icon('pencil')}</button>
        <button class="icon-btn icon-btn--sm is-danger" data-act="delete-task" data-id="${task.id}" aria-label="Delete ${escapeHtml(task.title)}">${icon('trash-2')}</button>
      </div>
    </div>`;
  }

  function paint() {
    const state = store.state;
    const items = visibleTasks();
    const allPending = pendingTasks();
    const completed = state.tasks.filter((task) => task.completed).length;
    const overdueCount = allPending.filter((task) => task.deadline && task.deadline < todayISO()).length;

    const filters = segmented(
      'task-filter',
      [
        { value: 'pending', label: `Pending${allPending.length ? ` (${allPending.length})` : ''}` },
        { value: 'completed', label: `Completed${completed ? ` (${completed})` : ''}` },
        { value: 'all', label: 'All' }
      ],
      filter
    );

    const subjectFilterControl = state.subjects.length
      ? `<select class="select" data-subject-filter aria-label="Filter tasks by subject" style="width:auto;min-width:150px">
          <option value="all"${subjectFilter === 'all' ? ' selected' : ''}>All subjects</option>
          ${state.subjects
            .map((subject) => `<option value="${subject.id}"${subjectFilter === subject.id ? ' selected' : ''}>${escapeHtml(subject.name)}</option>`)
            .join('')}
        </select>`
      : '';

    const emptyCopy = {
      pending: {
        title: 'No pending tasks',
        text: allPending.length ? 'Nothing matches this filter.' : 'Your list is clear. Add the next thing you need to study.'
      },
      completed: { title: 'Nothing completed yet', text: 'Tick a task off and it will be archived here.' },
      all: { title: 'No tasks yet', text: 'Plan the small steps that move your subjects forward.' }
    }[filter];

    root.innerHTML = `
      <div class="section-head">
        <div>
          <h2>${allPending.length} pending ${allPending.length === 1 ? 'task' : 'tasks'}${overdueCount ? ` · ${overdueCount} overdue` : ''}</h2>
          <p>${completed} completed · ${state.tasks.length} total</p>
        </div>
        <div class="section-head__actions">
          ${filters}
          ${subjectFilterControl}
          <button class="btn btn--primary" data-act="new-task">${icon('plus')} New task</button>
        </div>
      </div>
      ${card({
        body: items.length
          ? `<div class="list">${items.map(taskRow).join('')}</div>`
          : emptyState({
              iconName: 'list-todo',
              title: emptyCopy.title,
              text: emptyCopy.text,
              action:
                filter === 'completed'
                  ? ''
                  : `<button class="btn btn--primary btn--sm" data-act="new-task">${icon('plus')} Add a task</button>`
            })
      })}`;

    icons();
  }

  paint();
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('change', onChange);
  };
}
