import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCheck,
  Clock3,
  FolderKanban,
  UserCheck,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { classifyTodayTodos } from '../lib/taskSchedule';
import type {
  Todo,
  TodoComment,
  TodoList,
  TodoSubtask,
} from '../types/todo';
import { TodoItem } from './TodoItem';

type TodayStatusTab = 'all' | 'active' | 'overdue' | 'completed';
type OwnershipFilter = 'all' | 'mine' | 'delegated';

interface TodayFocusViewProps {
  todos: Todo[];
  lists: TodoList[];
  selectedListId: string;
  onSelectListId: (listId: string) => void;
  subtasksByTodo: Record<string, TodoSubtask[]>;
  commentsByTodo: Record<string, TodoComment[]>;
  onToggleTodo: (todo: Todo) => void;
  onEditTodo: (todo: Todo) => void;
  onDeleteTodo: (todo: Todo) => void;
  onOpenDetail: (todo: Todo) => void;
  onRescheduleOverdueToToday: (overdueTodos: Todo[], todayStr: string) => Promise<void>;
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
  selectedListId,
  onSelectListId,
  subtasksByTodo,
  commentsByTodo,
  onToggleTodo,
  onEditTodo,
  onDeleteTodo,
  onOpenDetail,
  onRescheduleOverdueToToday,
}: TodayFocusViewProps) {
  const [today] = useState(() => new Date());
  const todayStr = formatDateISO(today);
  const [statusTab, setStatusTab] = useState<TodayStatusTab>('all');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('all');
  const [rescheduling, setRescheduling] = useState(false);

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of lists) map.set(l.id, l.title);
    return map;
  }, [lists]);

  // Filter by selected list and ownership
  const scopedTodos = useMemo(() => {
    return todos.filter((t) => {
      if (selectedListId !== '__all__' && t.list_id !== selectedListId) return false;
      if (ownershipFilter === 'mine' && !t.is_mine) return false;
      if (ownershipFilter === 'delegated' && t.is_mine) return false;
      return true;
    });
  }, [todos, selectedListId, ownershipFilter]);

  const { overdueTodos, todayActiveTodos, todayCompletedTodos, allScopeTodos, todayAvgProgress } =
    useMemo(() => classifyTodayTodos(scopedTodos, todayStr), [scopedTodos, todayStr]);

  const displayedTodos = useMemo(() => {
    if (statusTab === 'active') return todayActiveTodos;
    if (statusTab === 'overdue') return overdueTodos;
    if (statusTab === 'completed') return todayCompletedTodos;
    return allScopeTodos;
  }, [statusTab, todayActiveTodos, overdueTodos, todayCompletedTodos, allScopeTodos]);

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
          <div className="progress-summary" aria-label="今日进度">
            <div className="progress-numbers">
              今日完成 <strong>{todayCompletedTodos.length}</strong> / {allScopeTodos.length}（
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

      {/* Horizontal Status Tabs + Ownership Filter + List Filter Bar */}
      <div className="today-toolbar">
        <div className="today-status-tabs" role="tablist" aria-label="按任务状态筛选">
          <button
            id="today-tab-all"
            type="button"
            role="tab"
            aria-selected={statusTab === 'all'}
            className={`today-status-tab ${statusTab === 'all' ? 'is-active' : ''}`}
            onClick={() => setStatusTab('all')}
          >
            <span>全部</span>
            <span className="status-tab-count">{allScopeTodos.length}</span>
          </button>

          <button
            id="today-tab-active"
            type="button"
            role="tab"
            aria-selected={statusTab === 'active'}
            className={`today-status-tab ${statusTab === 'active' ? 'is-active' : ''}`}
            onClick={() => setStatusTab('active')}
          >
            <span>待完成</span>
            <span className="status-tab-count">{todayActiveTodos.length}</span>
          </button>

          <button
            id="today-tab-overdue"
            type="button"
            role="tab"
            aria-selected={statusTab === 'overdue'}
            className={`today-status-tab is-overdue-tab ${
              statusTab === 'overdue' ? 'is-active' : ''
            }`}
            onClick={() => setStatusTab('overdue')}
          >
            <span>已逾期</span>
            <span className="status-tab-count">{overdueTodos.length}</span>
          </button>

          <button
            id="today-tab-completed"
            type="button"
            role="tab"
            aria-selected={statusTab === 'completed'}
            className={`today-status-tab ${statusTab === 'completed' ? 'is-active' : ''}`}
            onClick={() => setStatusTab('completed')}
          >
            <span>今日已完成</span>
            <span className="status-tab-count">{todayCompletedTodos.length}</span>
          </button>
        </div>

        <div className="today-filter-controls">
          <label className="list-filter-select-wrap" aria-label="按负责方式筛选">
            <UserCheck size={14} />
            <select
              id="today-ownership-filter"
              className="list-filter-select"
              value={ownershipFilter}
              onChange={(e) => setOwnershipFilter(e.target.value as OwnershipFilter)}
            >
              <option value="all">全部负责方式</option>
              <option value="mine">仅看自己完成</option>
              <option value="delegated">仅看指派他人</option>
            </select>
          </label>

          <label className="list-filter-select-wrap" aria-label="按清单筛选">
            <FolderKanban size={14} />
            <select
              id="today-list-filter"
              className="list-filter-select"
              value={selectedListId}
              onChange={(e) => onSelectListId(e.target.value)}
            >
              <option value="__all__">全部清单</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Overdue Quick Reschedule Banner */}
      {overdueTodos.length > 0 && (statusTab === 'all' || statusTab === 'overdue') && (
        <div className="overdue-inline-banner">
          <div className="overdue-inline-left">
            <AlertTriangle size={15} />
            <span>
              有 <strong>{overdueTodos.length}</strong> 项待办已逾期未完成
            </span>
          </div>
          <button
            id="btn-reschedule-overdue"
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => void handleRescheduleAll()}
            disabled={rescheduling}
          >
            <Clock3 size={12} />
            <span>{rescheduling ? '顺延中...' : '全部顺延至今天'}</span>
          </button>
        </div>
      )}

      {/* Filtered Task List */}
      <div className="todo-list-panel">
        {displayedTodos.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon" aria-hidden="true">
              <CheckCheck size={24} />
            </div>
            <h2 className="empty-title">
              {statusTab === 'overdue'
                ? '没有逾期的待办'
                : statusTab === 'completed'
                  ? '今天还没有已完成的待办'
                  : statusTab === 'active'
                    ? '今日待办已全部清零'
                    : '今天还没有排期任务'}
            </h2>
            <p className="empty-desc">
              {statusTab === 'all' || statusTab === 'active'
                ? '点击右下角圆形 + 按钮即可新建待办，支持起止时间、对接人与子任务依赖。'
                : '可以切换上方状态标签、负责方式或清单筛选查看其它待办。'}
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
                  onEdit={onEditTodo}
                  onDelete={onDeleteTodo}
                  onOpenDetail={onOpenDetail}
                />
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
