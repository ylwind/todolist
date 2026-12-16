import { useMemo, useState, type RefObject } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck2,
  CheckCheck,
  CheckCircle2,
  Clock3,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type {
  DailyLog,
  NewTodoInput,
  Todo,
  TodoComment,
  TodoList,
  TodoSubtask,
  UpdateTodoInput,
} from '../types/todo';
import { TodoComposer } from './TodoComposer';
import { TodoItem } from './TodoItem';

interface TodayFocusViewProps {
  todos: Todo[];
  lists: TodoList[];
  dailyLogs: DailyLog[];
  subtasksByTodo: Record<string, TodoSubtask[]>;
  commentsByTodo: Record<string, TodoComment[]>;
  submitting: boolean;
  composerRef?: RefObject<HTMLInputElement | null>;
  onCreateTodo: (input: NewTodoInput) => Promise<void>;
  onToggleTodo: (todo: Todo) => void;
  onUpdateTodo: (id: string, patch: UpdateTodoInput) => Promise<void>;
  onDeleteTodo: (todo: Todo) => void;
  onOpenDetail: (todo: Todo) => void;
  onRescheduleOverdueToToday: (overdueTodos: Todo[], todayStr: string) => Promise<void>;
  onOpenTodayJournal: (todayStr: string) => void;
  onGoToAllLists: () => void;
}

function formatTodayHeader(date: Date): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(date);
}

export function TodayFocusView({
  todos,
  lists,
  dailyLogs,
  subtasksByTodo,
  commentsByTodo,
  submitting,
  composerRef,
  onCreateTodo,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onOpenDetail,
  onRescheduleOverdueToToday,
  onOpenTodayJournal,
  onGoToAllLists,
}: TodayFocusViewProps) {
  const [today] = useState(() => new Date());
  const todayStr = formatDateISO(today);
  const [rescheduling, setRescheduling] = useState(false);

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.title);
    return map;
  }, [lists]);

  const { overdueTodos, todayActiveTodos, todayCompletedTodos, totalTodayScope, todayAvgProgress } =
    useMemo(() => {
      const overdue: Todo[] = [];
      const activeToday: Todo[] = [];
      const completedToday: Todo[] = [];

      for (const item of todos) {
        const completedOnToday =
          item.completed && item.completed_at?.slice(0, 10) === todayStr;

        if (item.completed) {
          // Include tasks due today & completed, or any task (including overdue) completed today
          if (item.due_date === todayStr || completedOnToday) {
            completedToday.push(item);
          }
        } else if (item.due_date && item.due_date < todayStr) {
          overdue.push(item);
        } else if (item.due_date === todayStr) {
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
        totalTodayScope: scope.length,
        todayAvgProgress: avgProgress,
      };
    }, [todos, todayStr]);

  const hasTodayJournal = useMemo(
    () => dailyLogs.some((log) => log.log_date.slice(0, 10) === todayStr),
    [dailyLogs, todayStr]
  );

  function resolveListName(todo: Todo): string {
    if (todo.list_id && listNameById.has(todo.list_id)) {
      return listNameById.get(todo.list_id)!;
    }
    return lists[0]?.title ?? '默认清单';
  }

  async function handleRescheduleAll() {
    if (overdueTodos.length === 0 || rescheduling) return;
    setRescheduling(true);
    try {
      await onRescheduleOverdueToToday(overdueTodos, todayStr);
    } finally {
      setRescheduling(false);
    }
  }

  function renderTodoRow(todo: Todo) {
    const subs = subtasksByTodo[todo.id] ?? [];
    const comms = commentsByTodo[todo.id] ?? [];
    return (
      <TodoItem
        key={todo.id}
        todo={todo}
        isOwner
        listLabel={resolveListName(todo)}
        subtaskCount={subs.length}
        completedSubtaskCount={subs.filter((s) => s.completed).length}
        commentCount={comms.length}
        onToggle={onToggleTodo}
        onUpdate={onUpdateTodo}
        onDelete={onDeleteTodo}
        onOpenDetail={onOpenDetail}
      />
    );
  }

  return (
    <div className="today-container">
      {/* Focused Header */}
      <header className="today-header">
        <div>
          <h1 className="view-title">今天</h1>
          <p className="view-subtitle">{formatTodayHeader(today)}</p>
        </div>

        <div className="today-header-right">
          <button
            id="btn-today-journal"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenTodayJournal(todayStr)}
          >
            <BookOpen size={14} />
            <span>{hasTodayJournal ? '查看今日日报' : '写今日日报'}</span>
          </button>

          <div className="progress-summary" aria-label="今日进度">
            <div className="progress-numbers">
              已完成 <strong>{todayCompletedTodos.length}</strong> / {totalTodayScope}（
              {todayAvgProgress}%）
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={todayAvgProgress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-fill" style={{ width: `${todayAvgProgress}%` }} />
            </div>
          </div>
        </div>
      </header>

      {/* Quick Add directly to Today */}
      <TodoComposer
        listId={lists[0]?.id ?? null}
        lists={lists}
        defaultDueDate={todayStr}
        placeholder="添加今天的待办事项，按 Enter 快速创建..."
        inputRef={composerRef}
        submitting={submitting}
        onCreate={onCreateTodo}
      />

      {/* Overdue Section */}
      {overdueTodos.length > 0 && (
        <section className="today-section" aria-label="已逾期待办">
          <div className="today-section-header">
            <div className="today-section-title is-overdue">
              <AlertTriangle size={16} />
              <h2>已逾期</h2>
              <span className="section-count-badge is-overdue">{overdueTodos.length}</span>
            </div>

            <button
              id="btn-reschedule-overdue"
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleRescheduleAll()}
              disabled={rescheduling}
            >
              <Clock3 size={14} />
              <span>{rescheduling ? '顺延中...' : '全部顺延到今天'}</span>
            </button>
          </div>

          <div className="todo-list-panel">
            <ul className="todo-list">{overdueTodos.map(renderTodoRow)}</ul>
          </div>
        </section>
      )}

      {/* Today's Active Tasks Section */}
      <section className="today-section" aria-label="今日待办">
        <div className="today-section-header">
          <div className="today-section-title">
            <CalendarCheck2 size={16} />
            <h2>今日待办</h2>
            <span className="section-count-badge">{todayActiveTodos.length}</span>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onGoToAllLists}
          >
            查看全部清单 →
          </button>
        </div>

        <div className="todo-list-panel">
          {todayActiveTodos.length === 0 ? (
            <div className="empty-state compact">
              <div className="empty-icon" aria-hidden="true">
                <CheckCheck size={20} />
              </div>
              <h3 className="empty-title">
                {todayCompletedTodos.length > 0 ? '今天的待办已全部完成' : '今天暂无待办安排'}
              </h3>
              <p className="empty-desc">
                {todayCompletedTodos.length > 0
                  ? '干得漂亮！下方可回顾今天已完成的事项，或去「每日进展」写一份复盘日报。'
                  : '可以在上方直接添加今天要完成的事情，或去「清单」查看其它排期任务。'}
              </p>
            </div>
          ) : (
            <ul className="todo-list">{todayActiveTodos.map(renderTodoRow)}</ul>
          )}
        </div>
      </section>

      {/* Today's Completed Tasks Section (including overdue completed today) */}
      {todayCompletedTodos.length > 0 && (
        <section className="today-section" aria-label="今日已完成">
          <div className="today-section-header">
            <div className="today-section-title is-done">
              <CheckCircle2 size={16} />
              <h2>已完成</h2>
              <span className="section-count-badge is-done">{todayCompletedTodos.length}</span>
            </div>
          </div>

          <div className="todo-list-panel">
            <ul className="todo-list">{todayCompletedTodos.map(renderTodoRow)}</ul>
          </div>
        </section>
      )}
    </div>
  );
}
