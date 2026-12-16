import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Database,
  LogOut,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { getSupabaseClient } from '../lib/supabase';
import {
  clearCompletedTodos,
  createTodo,
  deleteTodo,
  fetchTodos,
  updateTodo,
} from '../lib/todoService';
import type {
  AppMode,
  AppUser,
  FilterStatus,
  NewTodoInput,
  Priority,
  Todo,
  UpdateTodoInput,
} from '../types/todo';
import { TodoComposer } from './TodoComposer';
import { TodoItem } from './TodoItem';

interface TodoWorkspaceProps {
  user: AppUser;
  mode: AppMode;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenConfig: () => void;
  onSignOut: () => void;
}

function formatTodayLabel(): string {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());
}

export function TodoWorkspace({
  user,
  mode,
  theme,
  onToggleTheme,
  onOpenConfig,
  onSignOut,
}: TodoWorkspaceProps) {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [realtimeLive, setRealtimeLive] = useState(false);
  const [toast, setToast] = useState<{ message: string; undoTodo?: Todo } | null>(null);

  const composerRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, undoTodo?: Todo) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, undoTodo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  const loadTodos = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchTodos(mode, user.id);
      setTodos(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载待办事项失败');
    } finally {
      setLoading(false);
    }
  }, [mode, user.id]);

  useEffect(() => {
    let cancelled = false;
    void fetchTodos(mode, user.id)
      .then((data) => {
        if (!cancelled) {
          setTodos(data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '加载待办事项失败');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, user.id]);

  // Supabase Realtime sync across tabs & devices
  useEffect(() => {
    if (mode !== 'supabase') return;

    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`todos-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'todos',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const inserted = payload.new as Todo;
            setTodos((prev) =>
              prev.some((t) => t.id === inserted.id) ? prev : [inserted, ...prev]
            );
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Todo;
            setTodos((prev) =>
              prev.map((t) => (t.id === updated.id ? updated : t))
            );
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as { id?: string }).id;
            if (deletedId) {
              setTodos((prev) => prev.filter((t) => t.id !== deletedId));
            }
          }
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeLive(false);
      void client.removeChannel(channel);
    };
  }, [mode, user.id]);

  // Keyboard shortcuts: '/' focuses search, 'n' focuses composer
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        composerRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  async function handleCreate(input: NewTodoInput) {
    setSubmitting(true);
    setError(null);
    try {
      const created = await createTodo(mode, user.id, input);
      setTodos((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [created, ...prev]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(todo: Todo) {
    const nextCompleted = !todo.completed;
    setTodos((prev) =>
      prev.map((item) =>
        item.id === todo.id ? { ...item, completed: nextCompleted } : item
      )
    );

    try {
      const updated = await updateTodo(mode, user.id, todo.id, {
        completed: nextCompleted,
      });
      setTodos((prev) => prev.map((item) => (item.id === todo.id ? updated : item)));
    } catch (err) {
      // Rollback on failure
      setTodos((prev) => prev.map((item) => (item.id === todo.id ? todo : item)));
      setError(err instanceof Error ? err.message : '更新状态失败');
    }
  }

  async function handleUpdate(id: string, patch: UpdateTodoInput) {
    setError(null);
    const updated = await updateTodo(mode, user.id, id, patch);
    setTodos((prev) => prev.map((item) => (item.id === id ? updated : item)));
    showToast('任务已更新');
  }

  async function handleDelete(todo: Todo) {
    const previous = todos;
    setTodos((prev) => prev.filter((item) => item.id !== todo.id));

    try {
      await deleteTodo(mode, user.id, todo.id);
      showToast(`已删除“${todo.title}”`, todo);
    } catch (err) {
      setTodos(previous);
      setError(err instanceof Error ? err.message : '删除失败');
    }
  }

  async function handleUndoDelete(todo: Todo) {
    setToast(null);
    try {
      const recreated = await createTodo(mode, user.id, {
        title: todo.title,
        notes: todo.notes,
        priority: todo.priority,
        due_date: todo.due_date,
      });
      if (todo.completed) {
        const synced = await updateTodo(mode, user.id, recreated.id, {
          completed: true,
        });
        setTodos((prev) => [synced, ...prev.filter((t) => t.id !== synced.id)]);
      } else {
        setTodos((prev) => [recreated, ...prev.filter((t) => t.id !== recreated.id)]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '撤销删除失败');
    }
  }

  async function handleClearCompleted() {
    const completedCount = todos.filter((t) => t.completed).length;
    if (completedCount === 0) return;

    const previous = todos;
    setTodos((prev) => prev.filter((t) => !t.completed));

    try {
      await clearCompletedTodos(mode, user.id);
      showToast(`已清理 ${completedCount} 项已完成任务`);
    } catch (err) {
      setTodos(previous);
      setError(err instanceof Error ? err.message : '清理失败');
    }
  }

  const stats = useMemo(() => {
    const total = todos.length;
    const completed = todos.filter((t) => t.completed).length;
    const active = total - completed;
    const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
    return { total, completed, active, pct };
  }, [todos]);

  const visibleTodos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return todos.filter((todo) => {
      if (filter === 'active' && todo.completed) return false;
      if (filter === 'completed' && !todo.completed) return false;
      if (priorityFilter !== 'all' && todo.priority !== priorityFilter) return false;
      if (q) {
        const matchesTitle = todo.title.toLowerCase().includes(q);
        const matchesNotes = todo.notes.toLowerCase().includes(q);
        if (!matchesTitle && !matchesNotes) return false;
      }
      return true;
    });
  }, [todos, filter, priorityFilter, searchQuery]);

  const userInitial = (user.email[0] ?? 'U').toUpperCase();

  return (
    <div className="workspace-page">
      <header className="workspace-nav">
        <div className="workspace-nav-inner">
          <div className="nav-left">
            <div className="brand-mark">
              <span className="brand-mark-icon" aria-hidden="true">
                <Check size={17} strokeWidth={2.8} />
              </span>
              <span>Clearlist</span>
            </div>

            <button
              id="btn-connection-status"
              type="button"
              className={`status-pill ${mode === 'supabase' ? 'is-live' : 'is-demo'}`}
              onClick={onOpenConfig}
              title={
                mode === 'supabase'
                  ? '查看或更改 Supabase 连接配置'
                  : '当前为本地演示模式，点击连接真实 Supabase'
              }
            >
              <span className="status-dot" aria-hidden="true" />
              <span>
                {mode === 'supabase'
                  ? realtimeLive
                    ? 'Supabase 实时同步'
                    : 'Supabase 云端'
                  : '演示模式 · 连接 Supabase'}
              </span>
            </button>
          </div>

          <div className="nav-right">
            <div className="user-chip" title={user.email}>
              <span className="user-avatar" aria-hidden="true">
                {userInitial}
              </span>
              <span className="user-email">{user.email}</span>
            </div>

            <button
              id="btn-toggle-theme-workspace"
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? '切换深色模式' : '切换浅色模式'}
            >
              {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            </button>

            <button
              id="btn-sign-out"
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onSignOut}
            >
              <LogOut size={15} />
              <span>退出</span>
            </button>
          </div>
        </div>
      </header>

      <main className="workspace-main">
        <section className="workspace-header">
          <div>
            <h1 className="workspace-heading">我的待办</h1>
            <p className="workspace-date">{formatTodayLabel()}</p>
          </div>

          <div className="progress-summary" aria-label="完成进度">
            <div className="progress-numbers">
              已完成 <strong>{stats.completed}</strong> / {stats.total}（{stats.pct}%）
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${stats.pct}%` }} />
            </div>
          </div>
        </section>

        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={16} />
            <span style={{ flex: 1 }}>{error}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void loadTodos()}
            >
              <RefreshCw size={13} />
              重试
            </button>
          </div>
        )}

        <TodoComposer
          inputRef={composerRef}
          submitting={submitting}
          onCreate={handleCreate}
        />

        <div className="controls-bar">
          <div className="filter-tabs" role="tablist" aria-label="按状态筛选">
            {(
              [
                { id: 'all', label: '全部', count: stats.total },
                { id: 'active', label: '进行中', count: stats.active },
                { id: 'completed', label: '已完成', count: stats.completed },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                id={`filter-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={`filter-tab ${filter === tab.id ? 'is-active' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="filter-count">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="controls-right">
            <div className="search-box">
              <Search size={14} />
              <input
                id="todo-search-input"
                ref={searchRef}
                type="text"
                className="search-input"
                placeholder="搜索任务..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <select
              id="priority-filter-select"
              className="select-compact"
              aria-label="按优先级筛选"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
            >
              <option value="all">全部优先级</option>
              <option value="high">高优先级</option>
              <option value="medium">中优先级</option>
              <option value="low">低优先级</option>
            </select>
          </div>
        </div>

        <section className="todo-list-panel" aria-label="待办任务列表">
          {loading ? (
            <div className="skeleton-list" aria-busy="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="skeleton-row">
                  <div className="skeleton-box" />
                  <div className="skeleton-line" style={{ maxWidth: `${75 - idx * 12}%` }} />
                </div>
              ))}
            </div>
          ) : visibleTodos.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon" aria-hidden="true">
                {todos.length === 0 ? <CheckCheck size={22} /> : <Database size={20} />}
              </div>
              <h2 className="empty-title">
                {todos.length === 0 ? '清单空空如也' : '没有匹配的待办事项'}
              </h2>
              <p className="empty-desc">
                {todos.length === 0
                  ? '在上方输入框添加你的第一项任务，或按快捷键 N 快速聚焦。'
                  : '试试切换筛选条件或清空搜索关键词。'}
              </p>
            </div>
          ) : (
            <ul className="todo-list">
              {visibleTodos.map((todo) => (
                <TodoItem
                  key={todo.id}
                  todo={todo}
                  onToggle={(item) => void handleToggle(item)}
                  onUpdate={handleUpdate}
                  onDelete={(item) => void handleDelete(item)}
                />
              ))}
            </ul>
          )}

          {stats.total > 0 && (
            <footer className="list-footer">
              <span>
                剩余 {stats.active} 项待完成 · 双击任务可快速编辑
              </span>
              {stats.completed > 0 && (
                <button
                  id="btn-clear-completed"
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleClearCompleted()}
                >
                  清除已完成 ({stats.completed})
                </button>
              )}
            </footer>
          )}
        </section>
      </main>

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.undoTodo && (
            <button
              type="button"
              className="toast-action"
              onClick={() => void handleUndoDelete(toast.undoTodo!)}
            >
              撤销
            </button>
          )}
        </div>
      )}
    </div>
  );
}
