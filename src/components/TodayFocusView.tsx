import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCheck,
  Clock3,
  FolderKanban,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import type {
  DailyLog,
  Todo,
  TodoComment,
  TodoList,
  TodoSubtask,
  UpdateTodoInput,
} from '../types/todo';
import { TodoItem } from './TodoItem';

type TodayStatusTab = 'all' | 'active' | 'overdue' | 'completed';

interface TodayFocusViewProps {
  todos: Todo[];
  lists: TodoList[];
  dailyLogs: DailyLog[];
  selectedListId: string;
  onSelectListId: (listId: string) => void;
  subtasksByTodo: Record<string, TodoSubtask[]>;
  commentsByTodo: Record<string, TodoComment[]>;
  onToggleTodo: (todo: Todo) => void;
  onUpdateTodo: (id: string, patch: UpdateTodoInput) => Promise<void>;
  onDeleteTodo: (todo: Todo) => void;
  onOpenDetail: (todo: Todo) => void;
  onRescheduleOverdueToToday: (overdueTodos: Todo[], todayStr: string) => Promise<void>;
  onOpenTodayJournal: (todayStr: string) => void;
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
  selectedListId,
  onSelectListId,
  subtasksByTodo,
  commentsByTodo,
  onToggleTodo,
  onUpdateTodo,
  onDeleteTodo,
  onOpenDetail,
  onRescheduleOverdueToToday,
  onOpenTodayJournal,
}: TodayFocusViewProps) {
  const [today] = useState(() => new Date());
  const todayStr = formatDateISO(today);
  const [statusTab, setStatusTab] = useState<TodayStatusTab>('all');
  const [rescheduling, setRescheduling] = useState(false);

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.title);
    return map;
  }, [lists]);

  // First filter by selected list
  const listFilteredTodos = useMemo(() => {
    if (selectedListId === '__all__') return todos;
    return todos.filter((t) => t.list_id === selectedListId);
  }, [todos, selectedListId]);

  const { overdueTodos, todayActiveTodos, todayCompletedTodos, allScopeTodos, todayAvgProgress } =
    useMemo(() => {
      const overdue: Todo[] = [];
      const activeToday: Todo[] = [];
      const completedToday: Todo[] = [];

      for (const item of listFilteredTodos) {
        const completedOnToday =
          item.completed && item.completed_at?.slice(0, 10) === todayStr;

        if (item.completed) {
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
        allScopeTodos: scope,
        todayAvgProgress: avgProgress,
      };
    }, [listFilteredTodos, todayStr]);

  const displayedTodos = useMemo(() => {
    if (statusTab === 'active') return todayActiveTodos;
    if (statusTab === 'overdue') return overdueTodos;
    if (statusTab === 'completed') return todayCompletedTodos;
    return allScopeTodos;
  }, [statusTab, todayActiveTodos, overdueTodos, todayCompletedTodos, allScopeTodos]);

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
              已完成 <strong>{todayCompletedTodos.length}</strong> / {allScopeTodos.length}（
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

      {/* Horizontal Status Filter Tabs + List Filter */}
      <div className="today-controls-bar">
        <div className="filter-tabs" role="tablist" aria-label="按状态筛选今日任务">
          {(
            [
              { id: 'all', label: '全部', count: allScopeTodos.length },
              { id: 'active', label: '待完成', count: todayActiveTodos.length },
              { id: 'overdue', label: '已逾期', count: overdueTodos.length },
              { id: 'completed', label: '已完成', count: todayCompletedTodos.length },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              id={`today-status-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={statusTab === tab.id}
              className={`filter-tab ${statusTab === tab.id ? 'is-active' : ''} ${
                tab.id === 'overdue' && tab.count > 0 ? 'has-alert' : ''
              }`}
              onClick={() => setStatusTab(tab.id)}
            >
              <span>{tab.label}</span>
              <span className="filter-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="today-controls-right">
          <label className="list-filter-select-wrap" aria-label="按清单筛选">
            <FolderKanban size={14} />
            <select
              id="today-list-filter"
              className="list-filter-select"
              value={selectedListId}
              onChange={(e) => onSelectListId(e.target.value)}
            >
              <option value="__all__">全部清单</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Overdue Quick Reschedule Banner (when overdue items are visible) */}
      {overdueTodos.length > 0 && (statusTab === 'all' || statusTab === 'overdue') && (
        <div className="overdue-action-strip">
          <span className="overdue-action-text">
            <AlertTriangle size={15} />
            <span>
              当前有 <strong>{overdueTodos.length}</strong> 项已逾期待办
            </span>
          </span>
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
      )}

      {/* Filtered Task List */}
      <section className="todo-list-panel" aria-label="今日待办列表">
        {displayedTodos.length === 0 ? (
          <div className="empty-state compact">
            <div className="empty-icon" aria-hidden="true">
              <CheckCheck size={20} />
            </div>
            <h3 className="empty-title">
              {statusTab === 'overdue'
                ? '没有已逾期任务'
                : statusTab === 'completed'
                  ? '今天还没有已完成任务'
                  : statusTab === 'active' && todayCompletedTodos.length > 0
                    ? '今日待办已全部完成'
                    : '暂无符合条件的待办'}
            </h3>
            <p className="empty-desc">
              点击右下角圆形 + 按钮可随时新建待办，或切换上方状态 / 清单筛选。
            </p>
          </div>
        ) : (
          <ul className="todo-list">
            {displayedTodos.map((todo) => {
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
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
