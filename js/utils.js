// Date, formatting and small DOM helpers shared by every module.

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Week runs Monday → Sunday.
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const SUBJECT_COLORS = [
  '#8b7cf8', '#5aa9fb', '#3ddc97', '#fbbf59', '#fb7185',
  '#a78bfa', '#2dd4bf', '#fb923c', '#f472b6', '#94a3b8'
];

let idCounter = 0;
export function uid(prefix = 'id') {
  idCounter = (idCounter + 1) % 100000;
  return `${prefix}_${Date.now().toString(36)}${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const pad = (n) => String(n).padStart(2, '0');

export function startOfDay(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function dateISO(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const todayISO = () => dateISO(new Date());

export function parseDate(iso) {
  if (typeof iso !== 'string') return new Date(NaN);
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date(NaN);
  return new Date(y, m - 1, d);
}

export function addDays(date, amount) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + amount);
  return copy;
}

export function startOfWeek(date = new Date()) {
  const copy = startOfDay(date);
  const shift = (copy.getDay() + 6) % 7;
  return addDays(copy, -shift);
}

export function timeToMinutes(value) {
  if (typeof value !== 'string' || !value.includes(':')) return NaN;
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return NaN;
  return h * 60 + m;
}

export function minutesToTime(total) {
  const clamped = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

export function nowTime() {
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function formatClock(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatMinutes(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total < 60) return `${total}m`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function formatHours(minutes) {
  const hours = Math.max(0, Number(minutes) || 0) / 60;
  return hours >= 10 ? hours.toFixed(0) : hours.toFixed(1);
}

export function formatTime(hhmm) {
  const minutes = timeToMinutes(hhmm);
  if (!Number.isFinite(minutes)) return '';
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

export function formatDate(iso, opts = {}) {
  const date = parseDate(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...opts });
}

export function formatLongDate(date = new Date()) {
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function daysUntil(iso) {
  const target = parseDate(iso);
  if (Number.isNaN(target.getTime())) return null;
  const diff = startOfDay(target) - startOfDay(new Date());
  return Math.round(diff / 86400000);
}

export function relativeDay(iso) {
  const diff = daysUntil(iso);
  if (diff === null) return '';
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  return formatDate(iso);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function sum(list, pick = (item) => item) {
  return list.reduce((total, item) => total + (Number(pick(item)) || 0), 0);
}

export function overlapsNow(startTime, endTime) {
  const now = timeToMinutes(nowTime());
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  return Number.isFinite(start) && Number.isFinite(end) && now >= start && now < end;
}

/** Range of the last `count` days ending today, oldest first. */
export function lastDays(count) {
  const days = [];
  for (let i = count - 1; i >= 0; i -= 1) days.push(addDays(startOfDay(new Date()), -i));
  return days;
}
