// Data layer: state shape, LocalStorage persistence and derived selectors.
import {
  addDays, clamp, dateISO, parseDate, startOfDay, startOfWeek, sum, todayISO, uid
} from './utils.js';

const STORAGE_KEY = 'study-tracker:v1';
const listeners = new Set();

function defaults() {
  return {
    version: 1,
    subjects: [],
    timetable: [],
    tasks: [],
    sessions: [],
    exams: [],
    settings: { theme: 'dark', dailyGoal: 120 }
  };
}

const str = (value, fallback = '') => (typeof value === 'string' ? value : fallback);
const bool = (value) => value === true;
const list = (value) => (Array.isArray(value) ? value : []);
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const isTime = (value) => typeof value === 'string' && /^\d{2}:\d{2}$/.test(value);
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Coerce anything read from storage/import into a valid state object. */
function normalize(raw) {
  const base = defaults();
  if (!raw || typeof raw !== 'object') return base;

  const subjects = list(raw.subjects)
    .filter((subject) => subject && typeof subject === 'object')
    .map((subject) => ({
      id: str(subject.id) || uid('sub'),
      name: str(subject.name, 'Untitled subject'),
      color: str(subject.color, '#8b7cf8'),
      chapters: list(subject.chapters)
        .filter((chapter) => chapter && typeof chapter === 'object')
        .map((chapter) => ({
          id: str(chapter.id) || uid('ch'),
          name: str(chapter.name, 'Untitled chapter'),
          completed: bool(chapter.completed),
          notes: str(chapter.notes)
        }))
    }));

  const subjectIds = new Set(subjects.map((subject) => subject.id));
  const chapterIds = new Set(subjects.flatMap((subject) => subject.chapters.map((chapter) => chapter.id)));

  const timetable = list(raw.timetable)
    .filter((entry) => entry && typeof entry === 'object' && subjectIds.has(entry.subjectId))
    .map((entry) => ({
      id: str(entry.id) || uid('slot'),
      subjectId: entry.subjectId,
      chapterId: chapterIds.has(entry.chapterId) ? entry.chapterId : '',
      days: list(entry.days).map(Number).filter((day) => day >= 0 && day <= 6),
      startTime: isTime(entry.startTime) ? entry.startTime : '18:00',
      endTime: isTime(entry.endTime) ? entry.endTime : '19:00'
    }))
    .filter((entry) => entry.days.length > 0);

  const tasks = list(raw.tasks)
    .filter((task) => task && typeof task === 'object')
    .map((task) => ({
      id: str(task.id) || uid('task'),
      title: str(task.title, 'Untitled task'),
      subjectId: subjectIds.has(task.subjectId) ? task.subjectId : '',
      deadline: /^\d{4}-\d{2}-\d{2}$/.test(str(task.deadline)) ? task.deadline : '',
      priority: ['low', 'medium', 'high'].includes(task.priority) ? task.priority : 'medium',
      completed: bool(task.completed),
      createdAt: str(task.createdAt) || new Date().toISOString()
    }));

  const sessions = list(raw.sessions)
    .filter((session) => session && typeof session === 'object')
    .map((session) => ({
      id: str(session.id) || uid('ses'),
      subjectId: subjectIds.has(session.subjectId) ? session.subjectId : '',
      chapterId: chapterIds.has(session.chapterId) ? session.chapterId : '',
      date: /^\d{4}-\d{2}-\d{2}$/.test(str(session.date)) ? session.date : todayISO(),
      startTime: isTime(session.startTime) ? session.startTime : '00:00',
      endTime: isTime(session.endTime) ? session.endTime : '00:00',
      duration: clamp(num(session.duration, 0), 0, 1440),
      mode: session.mode === 'pomodoro' ? 'pomodoro' : 'stopwatch'
    }))
    .filter((session) => session.duration > 0);

  const exams = list(raw.exams)
    .filter((exam) => exam && typeof exam === 'object')
    .map((exam) => {
      // Older saves stored a single `date`; treat that as a one-day exam.
      const startDate = isDate(exam.startDate) ? exam.startDate : isDate(exam.date) ? exam.date : todayISO();
      const endDate = isDate(exam.endDate) && exam.endDate >= startDate ? exam.endDate : startDate;
      return {
        id: str(exam.id) || uid('exam'),
        name: str(exam.name, 'Untitled exam'),
        startDate,
        endDate,
        time: isTime(exam.time) ? exam.time : '',
        subjects: list(exam.subjects)
          .filter((entry) => entry && subjectIds.has(entry.subjectId))
          .map((entry) => ({
            subjectId: entry.subjectId,
            chapters: list(entry.chapters)
              .filter((chapter) => chapter && chapterIds.has(chapter.chapterId))
              .map((chapter) => ({ chapterId: chapter.chapterId, prepared: bool(chapter.prepared) }))
          }))
      };
    });

  const theme = ['light', 'dark', 'system'].includes(raw.settings?.theme) ? raw.settings.theme : 'dark';

  return {
    version: 1,
    subjects,
    timetable,
    tasks,
    sessions,
    exams,
    settings: { theme, dailyGoal: clamp(num(raw.settings?.dailyGoal, 120), 0, 1440) }
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults();
    return normalize(JSON.parse(raw));
  } catch (error) {
    console.warn('[study-tracker] Could not read saved data, starting fresh.', error);
    return defaults();
  }
}

let state = load();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('[study-tracker] Could not save data.', error);
  }
}

function emit() {
  listeners.forEach((listener) => {
    try {
      listener(state);
    } catch (error) {
      console.error('[study-tracker] Listener failed', error);
    }
  });
}

export const store = {
  get state() {
    return state;
  },
  update(mutator) {
    mutator(state);
    persist();
    emit();
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  replace(next) {
    state = normalize(next);
    persist();
    emit();
  },
  reset() {
    state = defaults();
    persist();
    emit();
  },
  exportJSON() {
    return JSON.stringify(state, null, 2);
  }
};

/* ------------------------------------------------------------------------- */
/* Selectors — everything derived, nothing duplicated in storage             */
/* ------------------------------------------------------------------------- */

export const getSubject = (id) => state.subjects.find((subject) => subject.id === id) || null;

export function subjectProgress(subject) {
  const total = subject.chapters.length;
  const done = subject.chapters.filter((chapter) => chapter.completed).length;
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function overallProgress() {
  const total = state.subjects.reduce((count, subject) => count + subject.chapters.length, 0);
  const done = state.subjects.reduce(
    (count, subject) => count + subject.chapters.filter((chapter) => chapter.completed).length,
    0
  );
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function minutesOn(iso) {
  return sum(state.sessions.filter((session) => session.date === iso), (session) => session.duration);
}

export function todayMinutes() {
  return minutesOn(todayISO());
}

export function weekMinutes(reference = new Date()) {
  const start = startOfWeek(reference);
  const end = addDays(start, 7);
  return sum(
    state.sessions.filter((session) => {
      const date = parseDate(session.date);
      return date >= start && date < end;
    }),
    (session) => session.duration
  );
}

export function totalMinutes() {
  return sum(state.sessions, (session) => session.duration);
}

export function sessionsOn(iso) {
  return state.sessions
    .filter((session) => session.date === iso)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function recentSessions(limit = 6) {
  return [...state.sessions]
    .sort((a, b) => `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`))
    .slice(0, limit);
}

/** Study streak: consecutive days with at least one session, counting today or yesterday. */
export function streak() {
  const dates = new Set(state.sessions.map((session) => session.date));
  if (dates.size === 0) return 0;
  let cursor = startOfDay(new Date());
  if (!dates.has(dateISO(cursor))) {
    cursor = addDays(cursor, -1);
    if (!dates.has(dateISO(cursor))) return 0;
  }
  let count = 0;
  while (dates.has(dateISO(cursor))) {
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function minutesBySubject() {
  const totals = new Map();
  state.sessions.forEach((session) => {
    const key = session.subjectId || 'none';
    totals.set(key, (totals.get(key) || 0) + session.duration);
  });
  return state.subjects
    .map((subject) => ({ subject, minutes: totals.get(subject.id) || 0 }))
    .filter((entry) => entry.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes);
}

export function timetableForDay(dayIndex) {
  return state.timetable
    .filter((entry) => entry.days.includes(dayIndex))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function upcomingExams(limit = 3) {
  const today = startOfDay(new Date());
  return [...state.exams]
    .filter((exam) => {
      const endDate = parseDate(exam.endDate);
      return !Number.isNaN(endDate.getTime()) && endDate >= today;
    })
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, limit);
}

export function examProgress(exam) {
  let total = 0;
  let done = 0;
  exam.subjects.forEach((entry) => {
    total += entry.chapters.length;
    done += entry.chapters.filter((chapter) => chapter.prepared).length;
  });
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function pendingTasks() {
  const priorityWeight = { high: 0, medium: 1, low: 2 };
  return state.tasks
    .filter((task) => !task.completed)
    .sort((a, b) => {
      if (a.deadline && b.deadline && a.deadline !== b.deadline) return a.deadline.localeCompare(b.deadline);
      if (a.deadline && !b.deadline) return -1;
      if (!a.deadline && b.deadline) return 1;
      return priorityWeight[a.priority] - priorityWeight[b.priority];
    });
}

export function tasksForToday() {
  return pendingTasks().filter((task) => !task.deadline || task.deadline <= todayISO());
}

export function subjectMinutesTotal(subjectId) {
  return sum(state.sessions.filter((session) => session.subjectId === subjectId), (session) => session.duration);
}

/* ------------------------------------------------------------------------- */
/* Mutations with cascades                                                   */
/* ------------------------------------------------------------------------- */

export function removeSubject(subjectId) {
  store.update((draft) => {
    draft.subjects = draft.subjects.filter((subject) => subject.id !== subjectId);
    draft.timetable = draft.timetable.filter((entry) => entry.subjectId !== subjectId);
    draft.tasks.forEach((task) => {
      if (task.subjectId === subjectId) task.subjectId = '';
    });
    draft.exams.forEach((exam) => {
      exam.subjects = exam.subjects.filter((entry) => entry.subjectId !== subjectId);
    });
  });
}

export function removeChapter(subjectId, chapterId) {
  store.update((draft) => {
    const subject = draft.subjects.find((item) => item.id === subjectId);
    if (subject) subject.chapters = subject.chapters.filter((chapter) => chapter.id !== chapterId);
    draft.timetable.forEach((entry) => {
      if (entry.chapterId === chapterId) entry.chapterId = '';
    });
    draft.exams.forEach((exam) => {
      exam.subjects.forEach((entry) => {
        entry.chapters = entry.chapters.filter((chapter) => chapter.chapterId !== chapterId);
      });
    });
  });
}

export function toggleChapter(subjectId, chapterId) {
  store.update((draft) => {
    const subject = draft.subjects.find((item) => item.id === subjectId);
    const chapter = subject?.chapters.find((item) => item.id === chapterId);
    if (chapter) chapter.completed = !chapter.completed;
  });
}

export function addSession(session) {
  store.update((draft) => {
    draft.sessions.push({ id: uid('ses'), mode: 'stopwatch', ...session });
  });
}

export function deleteSession(sessionId) {
  store.update((draft) => {
    draft.sessions = draft.sessions.filter((session) => session.id !== sessionId);
  });
}

/* ------------------------------------------------------------------------- */
/* Demo data                                                                 */
/* ------------------------------------------------------------------------- */

export function loadDemoData() {
  const today = startOfDay(new Date());
  const iso = (offset) => dateISO(addDays(today, offset));
  const sub = (id, name, color, chapters) => ({
    id,
    name,
    color,
    chapters: chapters.map(([chapterName, completed], index) => ({
      id: `${id}_c${index + 1}`,
      name: chapterName,
      completed,
      notes: ''
    }))
  });

  const physics = sub('demo_physics', 'Physics', '#8b7cf8', [
    ['Electric Charges', true], ['Electric Field', true], ['Electric Potential', true],
    ['Current Electricity', false], ['Magnetism', false], ['Optics', false]
  ]);
  const maths = sub('demo_maths', 'Mathematics', '#5aa9fb', [
    ['Relations & Functions', true], ['Matrices', true], ['Continuity', false],
    ['Differentiation', false], ['Integration', false], ['Probability', true]
  ]);
  const chemistry = sub('demo_chemistry', 'Chemistry', '#3ddc97', [
    ['Solutions', true], ['Electrochemistry', false], ['Chemical Kinetics', false],
    ['Organic Halogens', true], ['Aldehydes & Ketones', false]
  ]);

  const seedSubjects = [physics, maths, chemistry];

  const seedTimetable = [
    { id: 'demo_t1', subjectId: maths.id, chapterId: maths.chapters[2].id, days: [1, 3, 5], startTime: '17:00', endTime: '18:30' },
    { id: 'demo_t2', subjectId: physics.id, chapterId: physics.chapters[3].id, days: [2, 4], startTime: '19:00', endTime: '20:00' },
    { id: 'demo_t3', subjectId: chemistry.id, chapterId: chemistry.chapters[1].id, days: [1, 2, 3, 4, 5], startTime: '07:30', endTime: '08:15' },
    { id: 'demo_t4', subjectId: physics.id, chapterId: '', days: [6], startTime: '10:00', endTime: '12:00' }
  ];

  const seedTasks = [
    { id: 'demo_k1', title: 'Revise integration formulas', subjectId: maths.id, deadline: iso(0), priority: 'high', completed: false, createdAt: new Date().toISOString() },
    { id: 'demo_k2', title: 'Solve 20 electrostatics problems', subjectId: physics.id, deadline: iso(1), priority: 'medium', completed: false, createdAt: new Date().toISOString() },
    { id: 'demo_k3', title: 'Read chapter 3: Chemical Kinetics', subjectId: chemistry.id, deadline: iso(3), priority: 'low', completed: false, createdAt: new Date().toISOString() },
    { id: 'demo_k4', title: 'Build a formulas cheat sheet', subjectId: '', deadline: '', priority: 'medium', completed: true, createdAt: new Date().toISOString() }
  ];

  const seedSessions = [
    { id: 'demo_s1', subjectId: maths.id, chapterId: maths.chapters[2].id, date: iso(0), startTime: '08:10', endTime: '09:00', duration: 50, mode: 'stopwatch' },
    { id: 'demo_s2', subjectId: physics.id, chapterId: physics.chapters[3].id, date: iso(0), startTime: '07:00', endTime: '07:25', duration: 25, mode: 'pomodoro' },
    { id: 'demo_s3', subjectId: chemistry.id, chapterId: chemistry.chapters[0].id, date: iso(-1), startTime: '18:00', endTime: '19:15', duration: 75, mode: 'stopwatch' },
    { id: 'demo_s4', subjectId: maths.id, chapterId: maths.chapters[1].id, date: iso(-1), startTime: '09:00', endTime: '09:25', duration: 25, mode: 'pomodoro' },
    { id: 'demo_s5', subjectId: physics.id, chapterId: physics.chapters[2].id, date: iso(-2), startTime: '16:30', endTime: '17:40', duration: 70, mode: 'stopwatch' },
    { id: 'demo_s6', subjectId: chemistry.id, chapterId: '', date: iso(-3), startTime: '19:30', endTime: '20:20', duration: 50, mode: 'stopwatch' },
    { id: 'demo_s7', subjectId: maths.id, chapterId: maths.chapters[0].id, date: iso(-4), startTime: '07:00', endTime: '08:00', duration: 60, mode: 'stopwatch' },
    { id: 'demo_s8', subjectId: physics.id, chapterId: '', date: iso(-5), startTime: '18:00', endTime: '18:45', duration: 45, mode: 'stopwatch' }
  ];

  const seedExams = [
    {
      id: 'demo_e1',
      name: 'First Term Examination',
      startDate: iso(12),
      endDate: iso(16),
      time: '09:00',
      subjects: [
        {
          subjectId: maths.id,
          chapters: maths.chapters.map((chapter, index) => ({ chapterId: chapter.id, prepared: index < 4 }))
        },
        {
          subjectId: physics.id,
          chapters: physics.chapters.map((chapter, index) => ({ chapterId: chapter.id, prepared: index < 3 }))
        }
      ]
    },
    {
      id: 'demo_e2',
      name: 'Chemistry Unit Test',
      startDate: iso(26),
      endDate: iso(26),
      time: '11:30',
      subjects: [
        {
          subjectId: chemistry.id,
          chapters: chemistry.chapters.map((chapter, index) => ({ chapterId: chapter.id, prepared: index < 2 }))
        }
      ]
    }
  ];

  store.replace({
    ...defaults(),
    subjects: seedSubjects,
    timetable: seedTimetable,
    tasks: seedTasks,
    sessions: seedSessions,
    exams: seedExams,
    settings: { theme: state.settings.theme, dailyGoal: state.settings.dailyGoal }
  });
}
