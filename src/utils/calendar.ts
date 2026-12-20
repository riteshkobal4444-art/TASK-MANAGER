import type { Task } from '../types';
import { DATE_PATTERN } from './validation';

export type CalendarViewMode = 'month' | 'week' | 'day';
export type CalendarTaskDateRole = 'single' | 'start' | 'end' | 'middle' | 'outside';

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

export function getWeekdayLabels(): readonly string[] {
  return WEEKDAY_SHORT;
}

/**
 * Returns today's date as YYYY-MM-DD in the specified IANA timezone (defaults to Asia/Kolkata),
 * avoiding UTC/local timezone day shifts.
 */
export function getTodayInTimezone(timeZone: string = DEFAULT_TIMEZONE): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback to device local date if Intl timezone is unsupported
  }
  const now = new Date();
  return formatIsoParts(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

function formatIsoParts(year: number, month1: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month1).padStart(2, '0')}-${String(
    day
  ).padStart(2, '0')}`;
}

export function parseIsoParts(
  iso: string
): { year: number; month: number; day: number } | null {
  if (!iso || !DATE_PATTERN.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d };
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays));
  return formatIsoParts(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function getDayOfWeek(iso: string): number {
  const parts = parseIsoParts(iso);
  if (!parts) return 0;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

export function getDaysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/**
 * Adds/subtracts calendar months while clamping day-of-month cleanly
 * (e.g., 2024-01-31 + 1 month -> 2024-02-29 in a leap year).
 */
export function addMonthsIso(iso: string, deltaMonths: number): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  const totalMonths = parts.year * 12 + (parts.month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12 + 12) % 12 + 1;
  const maxDay = getDaysInMonth(targetYear, targetMonth);
  const targetDay = Math.min(parts.day, maxDay);
  return formatIsoParts(targetYear, targetMonth, targetDay);
}

export function stepAnchorDate(
  view: CalendarViewMode,
  anchorIso: string,
  delta: number
): string {
  if (view === 'month') return addMonthsIso(anchorIso, delta);
  if (view === 'week') return addDaysIso(anchorIso, delta * 7);
  return addDaysIso(anchorIso, delta);
}

export interface MonthCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

export function getMonthGrid(anchorIso: string): MonthCell[] {
  const parts = parseIsoParts(anchorIso) ?? parseIsoParts(getTodayInTimezone())!;
  const firstIso = formatIsoParts(parts.year, parts.month, 1);
  const firstDow = getDayOfWeek(firstIso); // 0 = Sun
  const daysInMonth = getDaysInMonth(parts.year, parts.month);
  const totalCells = Math.ceil((firstDow + daysInMonth) / 7) * 7;

  const gridStart = addDaysIso(firstIso, -firstDow);
  const cells: MonthCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const iso = addDaysIso(gridStart, i);
    const p = parseIsoParts(iso)!;
    cells.push({
      iso,
      day: p.day,
      inCurrentMonth: p.month === parts.month && p.year === parts.year,
    });
  }
  return cells;
}

export function getWeekDates(anchorIso: string): string[] {
  const dow = getDayOfWeek(anchorIso);
  const start = addDaysIso(anchorIso, -dow);
  return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
}

export function getDateRangeForView(
  view: CalendarViewMode,
  anchorIso: string
): { start: string; end: string } {
  if (view === 'day') {
    return { start: anchorIso, end: anchorIso };
  }
  if (view === 'week') {
    const dates = getWeekDates(anchorIso);
    return { start: dates[0], end: dates[dates.length - 1] };
  }
  const parts = parseIsoParts(anchorIso) ?? parseIsoParts(getTodayInTimezone())!;
  const lastDay = getDaysInMonth(parts.year, parts.month);
  return {
    start: formatIsoParts(parts.year, parts.month, 1),
    end: formatIsoParts(parts.year, parts.month, lastDay),
  };
}

export function getPeriodHeading(view: CalendarViewMode, anchorIso: string): string {
  const parts = parseIsoParts(anchorIso);
  if (!parts) return '';

  if (view === 'month') {
    return `${MONTH_NAMES[parts.month - 1]} ${parts.year}`;
  }

  if (view === 'week') {
    const dates = getWeekDates(anchorIso);
    const s = parseIsoParts(dates[0])!;
    const e = parseIsoParts(dates[6])!;
    if (s.year === e.year && s.month === e.month) {
      return `${s.day} – ${e.day} ${MONTH_NAMES[s.month - 1]} ${s.year}`;
    }
    if (s.year === e.year) {
      return `${s.day} ${MONTH_SHORT[s.month - 1]} – ${e.day} ${MONTH_SHORT[e.month - 1]} ${s.year}`;
    }
    return `${s.day} ${MONTH_SHORT[s.month - 1]} ${s.year} – ${e.day} ${MONTH_SHORT[e.month - 1]} ${e.year}`;
  }

  const dow = getDayOfWeek(anchorIso);
  const fullDays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `${fullDays[dow]}, ${parts.day} ${MONTH_NAMES[parts.month - 1]} ${parts.year}`;
}

export function formatShortDayLabel(iso: string): { weekday: string; day: number; month: string } {
  const parts = parseIsoParts(iso);
  if (!parts) return { weekday: '', day: 0, month: '' };
  return {
    weekday: WEEKDAY_SHORT[getDayOfWeek(iso)],
    day: parts.day,
    month: MONTH_SHORT[parts.month - 1],
  };
}

/**
 * Safely returns normalized start/deadline bounds for a task stored with YYYY-MM-DD strings.
 */
export function getNormalizedTaskDates(
  task: Pick<Task, 'startDate' | 'deadline'>
): { start: string; end: string } | null {
  const validStart = parseIsoParts(task.startDate) ? task.startDate : '';
  const validEnd = parseIsoParts(task.deadline) ? task.deadline : '';

  if (validStart && validEnd) {
    return validStart <= validEnd
      ? { start: validStart, end: validEnd }
      : { start: validEnd, end: validStart };
  }
  if (validStart) return { start: validStart, end: validStart };
  if (validEnd) return { start: validEnd, end: validEnd };
  return null;
}

export function getTaskDateRole(
  task: Pick<Task, 'startDate' | 'deadline'>,
  iso: string
): CalendarTaskDateRole {
  const bounds = getNormalizedTaskDates(task);
  if (!bounds) return 'outside';
  if (iso < bounds.start || iso > bounds.end) return 'outside';
  if (bounds.start === bounds.end) return 'single';
  if (iso === bounds.start) return 'start';
  if (iso === bounds.end) return 'end';
  return 'middle';
}

export function doesTaskOverlapDate(
  task: Pick<Task, 'startDate' | 'deadline'>,
  iso: string
): boolean {
  return getTaskDateRole(task, iso) !== 'outside';
}

export function doesTaskOverlapRange(
  task: Pick<Task, 'startDate' | 'deadline'>,
  rangeStart: string,
  rangeEnd: string
): boolean {
  const bounds = getNormalizedTaskDates(task);
  if (!bounds) return false;
  return bounds.start <= rangeEnd && bounds.end >= rangeStart;
}

/**
 * Calculated overdue condition matching existing application rules:
 * Not Completed, not On Hold, and deadline strictly before todayIso.
 * Tasks due ON todayIso are never marked overdue.
 */
export function isTaskOverdueOnDate(
  task: Pick<Task, 'deadline' | 'status'>,
  todayIso: string
): boolean {
  if (task.status === 'Completed' || task.status === 'On Hold') return false;
  if (!parseIsoParts(task.deadline)) return false;
  return task.deadline < todayIso;
}

export function isTaskDueSoonOnDate(
  task: Pick<Task, 'deadline' | 'status'>,
  todayIso: string,
  withinDays = 3
): boolean {
  if (task.status === 'Completed' || task.status === 'On Hold') return false;
  if (!parseIsoParts(task.deadline)) return false;
  if (task.deadline < todayIso) return false;
  const maxIso = addDaysIso(todayIso, withinDays);
  return task.deadline <= maxIso;
}

export interface TaskCalendarStyle {
  chip: string;
  dot: string;
  label: string;
}

export function getCalendarTaskStyle(
  task: Pick<Task, 'status' | 'deadline'>,
  todayIso: string
): TaskCalendarStyle {
  if (isTaskOverdueOnDate(task, todayIso)) {
    return {
      chip: 'bg-error-container text-on-error-container border-error/25 hover:border-error/45',
      dot: 'bg-error',
      label: 'Overdue',
    };
  }
  switch (task.status) {
    case 'Completed':
      return {
        chip: 'bg-success-container text-on-success-container border-success/20 hover:border-success/40',
        dot: 'bg-success',
        label: 'Completed',
      };
    case 'In Progress':
      return {
        chip: 'bg-primary-container text-on-primary-container border-primary/20 hover:border-primary/40',
        dot: 'bg-brand-blue',
        label: 'In Progress',
      };
    case 'Pending':
      return {
        chip: 'bg-warning-container text-on-warning-container border-warning/25 hover:border-warning/45',
        dot: 'bg-warning',
        label: 'Pending',
      };
    case 'On Hold':
      return {
        chip: 'bg-[#f1eff5] text-[#4b435c] border-[#d8d3e3] hover:border-[#b9b0cc]',
        dot: 'bg-[#6e6485]',
        label: 'On Hold',
      };
    case 'Not Started':
    default:
      return {
        chip: 'bg-neutral-container text-on-neutral-container border-outline-variant hover:border-outline/50',
        dot: 'bg-outline',
        label: 'Not Started',
      };
  }
}
