import type { Todo, TodoSubtask } from '../types/todo';
import { formatDateISO } from './demoStore';

/**
 * Convert an ISO timestamp or YYYY-MM-DD string into a local YYYY-MM-DD date string.
 */
export function toLocalDateStr(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return formatDateISO(parsed);
  }
  return trimmed.slice(0, 10);
}

/**
 * Check whether a completed task was completed on `dateStr`.
 * "今天已完成的算今天完成": completed tasks belong to their completion date.
 */
export function isTaskCompletedOnDate(
  task: Pick<Todo, 'completed' | 'completed_at' | 'due_date' | 'updated_at'>,
  dateStr: string
): boolean {
  if (!task.completed) return false;
  const doneDate =
    toLocalDateStr(task.completed_at) ??
    toLocalDateStr(task.updated_at) ??
    toLocalDateStr(task.due_date);
  return doneDate === dateStr;
}

/**
 * Check whether an incomplete task is overdue relative to `todayStr`.
 */
export function isTaskOverdue(
  task: Pick<Todo, 'completed' | 'due_date'>,
  todayStr: string
): boolean {
  if (task.completed) return false;
  const due = toLocalDateStr(task.due_date);
  return Boolean(due && due < todayStr);
}

/**
 * Check whether an INCOMPLETE task's active time span covers `targetDateStr`.
 *
 * Rules ("只要是时间覆盖到的，并且没完成的都算今日待办"):
 * 1. Completed tasks do NOT match here (they match via `isTaskCompletedOnDate`).
 * 2. Both `start_date` and `due_date`: covers `[min(start, due), max(start, due)]`.
 *    On `todayStr`, overdue (`due < todayStr`) also counts as covered/active today.
 * 3. Only `due_date` (no explicit `start_date`): effective start is `min(createdDate, due_date)`,
 *    so any created task whose due date is on/after `targetDateStr` covers `[effectiveStart, due_date]`.
 *    On `todayStr`, overdue (`due < todayStr`) also counts.
 * 4. Only `start_date` (no `due_date`): covers from `start_date` through `max(todayStr, start_date)`.
 * 5. Neither `start_date` nor `due_date`: not tied to a specific calendar date.
 */
export function isIncompleteTaskCoveredOnDate(
  task: Pick<Todo, 'completed' | 'start_date' | 'due_date' | 'created_at'>,
  targetDateStr: string,
  todayStr: string
): boolean {
  if (task.completed) return false;

  const start = toLocalDateStr(task.start_date);
  const due = toLocalDateStr(task.due_date);
  const created = toLocalDateStr(task.created_at);

  if (start && due) {
    const rangeStart = start <= due ? start : due;
    const rangeEnd = start <= due ? due : start;
    if (targetDateStr >= rangeStart && targetDateStr <= rangeEnd) return true;
    if (targetDateStr === todayStr && rangeEnd < todayStr) return true;
    return false;
  }

  if (due) {
    const effectiveStart = created && created <= due ? created : due;
    if (targetDateStr >= effectiveStart && targetDateStr <= due) return true;
    if (targetDateStr === todayStr && due < todayStr) return true;
    return false;
  }

  if (start) {
    const upperBound = todayStr >= start ? todayStr : start;
    return targetDateStr >= start && targetDateStr <= upperBound;
  }

  return false;
}

/**
 * Unified predicate for whether a task belongs to `targetDateStr` in Calendar/Stats or Today view:
 * - Completed on `targetDateStr`, OR
 * - Incomplete and time-covered on `targetDateStr` (including overdue when `targetDateStr === todayStr`).
 */
export function isTaskInDateScope(
  task: Pick<Todo, 'completed' | 'completed_at' | 'start_date' | 'due_date' | 'created_at' | 'updated_at'>,
  targetDateStr: string,
  todayStr: string
): boolean {
  if (task.completed) {
    return isTaskCompletedOnDate(task, targetDateStr);
  }
  return isIncompleteTaskCoveredOnDate(task, targetDateStr, todayStr);
}

/**
 * Classify todos for the "今天" focus view using the exact same rules as Stats/Calendar.
 */
export function classifyTodayTodos(todos: Todo[], todayStr: string) {
  const overdue: Todo[] = [];
  const activeToday: Todo[] = [];
  const completedToday: Todo[] = [];

  for (const item of todos) {
    if (item.completed) {
      if (isTaskCompletedOnDate(item, todayStr)) {
        completedToday.push(item);
      }
    } else if (isTaskOverdue(item, todayStr)) {
      overdue.push(item);
    } else if (isIncompleteTaskCoveredOnDate(item, todayStr, todayStr)) {
      activeToday.push(item);
    }
  }

  const priorityRank = { high: 0, medium: 1, low: 2 };
  overdue.sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  activeToday.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
  completedToday.sort((a, b) =>
    (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at)
  );

  const scope = [...overdue, ...activeToday, ...completedToday];
  const avgProgress =
    scope.length === 0
      ? 0
      : Math.round(scope.reduce((sum, t) => sum + t.progress, 0) / scope.length);

  return {
    overdueTodos: overdue,
    todayActiveTodos: activeToday,
    todayCompletedTodos: completedToday,
    allScopeTodos: scope,
    todayAvgProgress: avgProgress,
  };
}

/**
 * Format a compact date badge for TodoItem / Subtask rows.
 */
export function formatDateRangeBadge(
  startDate: string | null,
  dueDate: string | null,
  completed: boolean,
  todayStr: string
): { label: string; className: string } | null {
  const start = toLocalDateStr(startDate);
  const due = toLocalDateStr(dueDate);

  if (!start && !due) return null;

  if (due && due < todayStr && !completed) {
    const span = start && start !== due ? `${start.slice(5)} ~ ${due.slice(5)}` : due.slice(5);
    return { label: `已逾期 · ${span}`, className: 'due-overdue' };
  }

  if (start && due && start !== due) {
    const coversToday = !completed && start <= todayStr && todayStr <= due;
    return {
      label: `${start.slice(5)} ~ ${due.slice(5)}`,
      className: coversToday ? 'due-today' : 'due-normal',
    };
  }

  if (due) {
    if (due === todayStr) {
      return { label: '今天截止', className: completed ? 'due-normal' : 'due-today' };
    }
    return { label: due.slice(5), className: 'due-normal' };
  }

  if (start) {
    const active = !completed && start <= todayStr;
    return {
      label: `${start.slice(5)} 起`,
      className: active ? 'due-today' : 'due-normal',
    };
  }

  return null;
}

/**
 * Detect whether adding `candidateDepId` as a dependency of `targetSubtaskId` would create a cycle.
 */
export function wouldCreateDependencyCycle(
  subtasks: Pick<TodoSubtask, 'id' | 'depends_on_ids'>[],
  targetSubtaskId: string | null,
  candidateDepId: string
): boolean {
  if (!targetSubtaskId) return false;
  if (targetSubtaskId === candidateDepId) return true;

  const map = new Map<string, string[]>();
  for (const s of subtasks) {
    map.set(s.id, s.depends_on_ids ?? []);
  }

  const visited = new Set<string>();
  const stack = [candidateDepId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === targetSubtaskId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const deps = map.get(current) ?? [];
    for (const nextId of deps) {
      if (!visited.has(nextId)) stack.push(nextId);
    }
  }
  return false;
}

/**
 * Return sibling subtasks that `subtask` depends on and that are NOT completed yet.
 */
export function getUnmetDependencies(
  subtask: Pick<TodoSubtask, 'depends_on_ids'>,
  siblingSubtasks: TodoSubtask[]
): TodoSubtask[] {
  const deps = subtask.depends_on_ids ?? [];
  if (deps.length === 0) return [];
  const byId = new Map(siblingSubtasks.map((s) => [s.id, s]));
  return deps
    .map((id) => byId.get(id))
    .filter((item): item is TodoSubtask => Boolean(item && !item.completed));
}
