import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  FolderKanban,
  LogOut,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { getSupabaseClient } from '../lib/supabase';
import {
  clearCompletedTodos,
  createComment,
  createSubtask,
  createTodo,
  createTodoList,
  deleteComment,
  deleteDailyLog,
  deleteSubtask,
  deleteTodo,
  deleteTodoList,
  fetchActivityLogs,
  fetchComments,
  fetchDailyLogs,
  fetchSubtasks,
  fetchUserLists,
  fetchUserTodos,
  toggleSubtask,
  updateTodo,
  updateTodoList,
  upsertDailyLog,
} from '../lib/todoService';
import type {
  AppMode,
  AppUser,
  DailyLog,
  FilterStatus,
  NewTodoInput,
  NewTodoListInput,
  Priority,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoSubtask,
  UpdateTodoInput,
  UpsertDailyLogInput,
  WorkspaceTab,
} from '../types/todo';
import { CalendarAnalyticsView } from './CalendarAnalyticsView';
import { DailyProgressView } from './DailyProgressView';
import { ListModal } from './ListModal';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { TodayFocusView } from './TodayFocusView';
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

export function TodoWorkspace({
  user,
  mode,
  theme,
  onToggleTheme,
  onOpenConfig,
  onSignOut,
}: TodoWorkspaceProps) {
  // Default landing tab is "今天" (Today + Overdue)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('today');
  const [todayStr] = useState(() => formatDateISO(new Date()));

  // User data
  const [myLists, setMyLists] = useState<TodoList[]>([]);
  const [myTodos, setMyTodos] = useState<Todo[]>([]);
  const [activityLogs, setActivityLogs] = useState<TodoActivityLog[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [journalTargetDate, setJournalTargetDate] = useState<string | null>(null);

  // Selected list in "清单" tab ('__all__' shows all lists combined)
  const [selectedListId, setSelectedListId] = useState<string>('__all__');

  // Subtasks & comments keyed by todo_id
  const [subtasksByTodo, setSubtasksByTodo] = useState<Record<string, TodoSubtask[]>>({});
  const [commentsByTodo, setCommentsByTodo] = useState<Record<string, TodoComment[]>>({});

  // UI state
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & drawer
  const [listModalOpen, setListModalOpen] = useState(false);
  const [editingList, setEditingList] = useState<TodoList | null>(null);
  const [detailTodoId, setDetailTodoId] = useState<string | null>(null);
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

  const hydrateTodoRelations = useCallback(
    async (todoList: Todo[]) => {
      const ids = todoList.map((t) => t.id);
      if (ids.length === 0) return;

      const [subs, comms] = await Promise.all([
        fetchSubtasks(mode, ids).catch(() => []),
        fetchComments(mode, ids).catch(() => []),
      ]);

      setSubtasksByTodo((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = [];
        for (const s of subs) {
          (next[s.todo_id] ??= []).push(s);
        }
        return next;
      });

      setCommentsByTodo((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = [];
        for (const c of comms) {
          (next[c.todo_id] ??= []).push(c);
        }
        return next;
      });
    },
    [mode]
  );

  const reloadCoreData = useCallback(async () => {
    setError(null);
    try {
      const [lists, todos, logs, journals] = await Promise.all([
        fetchUserLists(mode, user),
        fetchUserTodos(mode, user.id),
        fetchActivityLogs(mode, user.id),
        fetchDailyLogs(mode, user).catch(() => []),
      ]);

      setMyLists(lists);
      setMyTodos(todos);
      setActivityLogs(logs);
      setDailyLogs(journals);
      await hydrateTodoRelations(todos);

      setSelectedListId((prev) => {
        if (prev === '__all__') return '__all__';
        if (lists.some((l) => l.id === prev)) return prev;
        return lists[0]?.id ?? '__all__';
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载数据失败');
    } finally {
      setLoading(false);
    }
  }, [mode, user, hydrateTodoRelations]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!cancelled) {
        await reloadCoreData();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadCoreData]);

  // Silent background realtime sync when connected to Supabase
  useEffect(() => {
    if (mode !== 'supabase') return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`workspace-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, () => {
        void fetchUserTodos(mode, user.id).then(setMyTodos);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_comments' }, () => {
        void hydrateTodoRelations(myTodos);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todo_subtasks' }, () => {
        void hydrateTodoRelations(myTodos);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_logs' }, () => {
        void fetchDailyLogs(mode, user).then(setDailyLogs);
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [mode, user, myTodos, hydrateTodoRelations]);

  // Keyboard shortcuts: 1-4 switch top tabs, N focuses composer, / focuses search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '1') setActiveTab('today');
      else if (e.key === '2') setActiveTab('lists');
      else if (e.key === '3') setActiveTab('journal');
      else if (e.key === '4') setActiveTab('calendar');
      else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        composerRef.current?.focus();
      } else if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const activeList = useMemo(() => {
    if (selectedListId === '__all__') return null;
    return myLists.find((l) => l.id === selectedListId) ?? null;
  }, [selectedListId, myLists]);

  const listNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of myLists) map.set(l.id, l.title);
    return map;
  }, [myLists]);

  const activeListTodos = useMemo(() => {
    if (!activeList) return myTodos;
    return myTodos.filter((t) => t.list_id === activeList.id);
  }, [activeList, myTodos]);

  const detailTodo = useMemo(() => {
    if (!detailTodoId) return null;
    return myTodos.find((t) => t.id === detailTodoId) ?? null;
  }, [detailTodoId, myTodos]);

  // Badge count for "今天" tab (unfinished overdue + unfinished today)
  const todayPendingCount = useMemo(() => {
    return myTodos.filter(
      (t) => !t.completed && t.due_date && t.due_date <= todayStr
    ).length;
  }, [myTodos, todayStr]);

  async function refreshActivity() {
    const logs = await fetchActivityLogs(mode, user.id).catch(() => activityLogs);
    setActivityLogs(logs);
  }

  function handleOpenListById(listId: string) {
    setSelectedListId(listId);
    setActiveTab('lists');
  }

  async function handleSaveList(input: NewTodoListInput) {
    const payload: NewTodoListInput = { ...input, visibility: 'private' };
    if (editingList) {
      const updated = await updateTodoList(mode, user.id, editingList.id, payload);
      setMyLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      showToast(`已更新清单「${updated.title}」`);
    } else {
      const created = await createTodoList(mode, user, payload);
      setMyLists((prev) => [...prev, created]);
      setSelectedListId(created.id);
      setActiveTab('lists');
      showToast(`已创建清单「${created.title}」`);
    }
  }

  async function handleDeleteList(list: TodoList) {
    if (myLists.length <= 1) return;
    if (!window.confirm(`确定删除清单「${list.title}」及其所有任务吗？此操作不可撤销。`)) {
      return;
    }
    try {
      await deleteTodoList(mode, user.id, list.id);
      const remaining = myLists.filter((l) => l.id !== list.id);
      setMyLists(remaining);
      setMyTodos((prev) => prev.filter((t) => t.list_id !== list.id));
      setSelectedListId(remaining[0]?.id ?? '__all__');
      showToast(`已删除清单「${list.title}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除清单失败');
    }
  }

  // Todo CRUD
  async function handleCreateTodo(input: NewTodoInput) {
    setSubmitting(true);
    setError(null);
    try {
      const targetListId = input.list_id ?? activeList?.id ?? myLists[0]?.id ?? null;
      const created = await createTodo(mode, user.id, {
        ...input,
        list_id: targetListId,
      });
      setMyTodos((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [created, ...prev]
      );
      void refreshActivity();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加任务失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleTodo(todo: Todo) {
    const nextCompleted = !todo.completed;
    const nextProgress = nextCompleted ? 100 : 0;
    const nextStatus = nextCompleted ? 'done' : 'todo';

    setMyTodos((prev) =>
      prev.map((item) =>
        item.id === todo.id
          ? { ...item, completed: nextCompleted, progress: nextProgress, status: nextStatus }
          : item
      )
    );

    try {
      const updated = await updateTodo(
        mode,
        user.id,
        todo.id,
        { completed: nextCompleted, progress: nextProgress, status: nextStatus },
        todo
      );
      setMyTodos((prev) => prev.map((item) => (item.id === todo.id ? updated : item)));
      void refreshActivity();
    } catch (err) {
      setMyTodos((prev) => prev.map((item) => (item.id === todo.id ? todo : item)));
      setError(err instanceof Error ? err.message : '更新状态失败');
    }
  }

  async function handleUpdateTodo(id: string, patch: UpdateTodoInput) {
    const existing = myTodos.find((t) => t.id === id);
    if (!existing) return;
    setError(null);
    const updated = await updateTodo(mode, user.id, id, patch, existing);
    setMyTodos((prev) => prev.map((item) => (item.id === id ? updated : item)));
    void refreshActivity();
  }

  async function handleRescheduleOverdueToToday(overdueTodos: Todo[], targetDate: string) {
    setError(null);
    try {
      const updatedList = await Promise.all(
        overdueTodos.map((item) =>
          updateTodo(mode, user.id, item.id, { due_date: targetDate }, item)
        )
      );
      const updatedMap = new Map(updatedList.map((u) => [u.id, u]));
      setMyTodos((prev) => prev.map((item) => updatedMap.get(item.id) ?? item));
      showToast(`已将 ${overdueTodos.length} 项逾期任务顺延至今天`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '顺延任务失败');
    }
  }

  async function handleDeleteTodo(todo: Todo) {
    const previous = myTodos;
    setMyTodos((prev) => prev.filter((item) => item.id !== todo.id));
    if (detailTodoId === todo.id) setDetailTodoId(null);

    try {
      await deleteTodo(mode, user.id, todo.id);
      showToast(`已删除「${todo.title}」`, todo);
    } catch (err) {
      setMyTodos(previous);
      setError(err instanceof Error ? err.message : '删除任务失败');
    }
  }

  async function handleUndoDelete(todo: Todo) {
    setToast(null);
    try {
      const recreated = await createTodo(mode, user.id, {
        list_id: todo.list_id,
        title: todo.title,
        notes: todo.notes,
        priority: todo.priority,
        due_date: todo.due_date,
        progress: todo.progress,
      });
      setMyTodos((prev) => [recreated, ...prev.filter((t) => t.id !== recreated.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '撤销删除失败');
    }
  }

  async function handleClearCompleted() {
    const completedCount = activeListTodos.filter((t) => t.completed).length;
    if (completedCount === 0) return;

    const targetListId = activeList?.id ?? null;
    const previous = myTodos;
    setMyTodos((prev) =>
      prev.filter((t) => {
        if (!t.completed) return true;
        if (targetListId && t.list_id !== targetListId) return true;
        return false;
      })
    );

    try {
      await clearCompletedTodos(mode, user.id, targetListId);
      showToast(`已清理 ${completedCount} 项已完成任务`);
    } catch (err) {
      setMyTodos(previous);
      setError(err instanceof Error ? err.message : '清理失败');
    }
  }

  // Subtasks handlers (auto-sync parent progress)
  async function syncProgressFromSubtasks(todoId: string, nextSubtasks: TodoSubtask[]) {
    if (nextSubtasks.length === 0) return;
    const doneCount = nextSubtasks.filter((s) => s.completed).length;
    const pct = Math.round((doneCount / nextSubtasks.length) * 100);
    await handleUpdateTodo(todoId, { progress: pct });
  }

  async function handleAddSubtask(todoId: string, title: string) {
    const existingSubs = subtasksByTodo[todoId] ?? [];
    const created = await createSubtask(mode, user.id, todoId, title, existingSubs.length);
    const nextSubs = [...existingSubs, created];
    setSubtasksByTodo((prev) => ({ ...prev, [todoId]: nextSubs }));
    await syncProgressFromSubtasks(todoId, nextSubs);
  }

  async function handleToggleSubtask(subtask: TodoSubtask) {
    const updated = await toggleSubtask(mode, user.id, subtask.id, !subtask.completed);
    const existingSubs = subtasksByTodo[subtask.todo_id] ?? [];
    const nextSubs = existingSubs.map((s) => (s.id === updated.id ? updated : s));
    setSubtasksByTodo((prev) => ({ ...prev, [subtask.todo_id]: nextSubs }));
    await syncProgressFromSubtasks(subtask.todo_id, nextSubs);
  }

  async function handleDeleteSubtask(subtask: TodoSubtask) {
    await deleteSubtask(mode, user.id, subtask.id);
    const existingSubs = subtasksByTodo[subtask.todo_id] ?? [];
    const nextSubs = existingSubs.filter((s) => s.id !== subtask.id);
    setSubtasksByTodo((prev) => ({ ...prev, [subtask.todo_id]: nextSubs }));
    if (nextSubs.length > 0) {
      await syncProgressFromSubtasks(subtask.todo_id, nextSubs);
    }
  }

  // Comment handlers
  async function handleAddComment(todoId: string, content: string) {
    const created = await createComment(mode, user, todoId, content);
    setCommentsByTodo((prev) => ({
      ...prev,
      [todoId]: [...(prev[todoId] ?? []), created],
    }));
    void refreshActivity();
  }

  async function handleDeleteComment(commentId: string) {
    await deleteComment(mode, commentId);
    setCommentsByTodo((prev) => {
      const next: Record<string, TodoComment[]> = {};
      for (const [todoId, list] of Object.entries(prev)) {
        next[todoId] = list.filter((c) => c.id !== commentId);
      }
      return next;
    });
  }

  // Daily progress handlers
  async function handleSaveDailyLog(input: UpsertDailyLogInput) {
    setError(null);
    try {
      const saved = await upsertDailyLog(mode, user, { ...input, visibility: 'private' });
      setDailyLogs((prev) => {
        const filtered = prev.filter(
          (item) => item.id !== saved.id && item.log_date !== saved.log_date
        );
        return [saved, ...filtered].sort((a, b) => b.log_date.localeCompare(a.log_date));
      });
      void refreshActivity();
    } catch (err) {
      const message = err instanceof Error ? err.message : '保存日报失败';
      setError(message);
      throw err;
    }
  }

  async function handleDeleteDailyLog(logId: string) {
    setError(null);
    await deleteDailyLog(mode, user.id, logId);
    setDailyLogs((prev) => prev.filter((item) => item.id !== logId));
  }

  function handleOpenDailyLogDate(dateStr: string) {
    setJournalTargetDate(dateStr);
    setActiveTab('journal');
  }

  // List tab stats & filtered items
  const listStats = useMemo(() => {
    const total = activeListTodos.length;
    const done = activeListTodos.filter((t) => t.completed || t.status === 'done').length;
    const inProgress = activeListTodos.filter(
      (t) => !t.completed && t.status === 'in_progress'
    ).length;
    const todo = total - done - inProgress;
    const avgProgress =
      total === 0
        ? 0
        : Math.round(activeListTodos.reduce((sum, item) => sum + item.progress, 0) / total);
    return { total, done, inProgress, todo, avgProgress };
  }, [activeListTodos]);

  const visibleListTodos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeListTodos.filter((todo) => {
      if (filter === 'todo' && todo.status !== 'todo') return false;
      if (filter === 'in_progress' && todo.status !== 'in_progress') return false;
      if (filter === 'done' && !todo.completed && todo.status !== 'done') return false;
      if (priorityFilter !== 'all' && todo.priority !== priorityFilter) return false;
      if (q) {
        const matchTitle = todo.title.toLowerCase().includes(q);
        const matchNotes = todo.notes.toLowerCase().includes(q);
        if (!matchTitle && !matchNotes) return false;
      }
      return true;
    });
  }, [activeListTodos, filter, priorityFilter, searchQuery]);

  const listPendingCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const todo of myTodos) {
      if (!todo.list_id || todo.completed) continue;
      map.set(todo.list_id, (map.get(todo.list_id) ?? 0) + 1);
    }
    return map;
  }, [myTodos]);

  const userInitial = (user.displayName[0] ?? 'U').toUpperCase();

  return (
    <div className="app-shell">
      {/* Top Navigation Bar (Clean, No Left Sidebar, No Infra Jargon) */}
      <header className="workspace-nav">
        <div className="workspace-nav-shell">
          <div className="nav-brand-group">
            <button
              type="button"
              className="brand-mark"
              onClick={() => setActiveTab('today')}
            >
              <span className="brand-mark-icon" aria-hidden="true">
                <Check size={17} strokeWidth={2.8} />
              </span>
              <span>Clearlist</span>
            </button>

            <nav className="topnav-tabs" aria-label="主导航">
              <button
                id="nav-tab-today"
                type="button"
                className={`topnav-tab ${activeTab === 'today' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('today')}
              >
                <Sunrise size={15} />
                <span>今天</span>
                {todayPendingCount > 0 && (
                  <span className="topnav-badge">{todayPendingCount}</span>
                )}
              </button>

              <button
                id="nav-tab-lists"
                type="button"
                className={`topnav-tab ${activeTab === 'lists' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('lists')}
              >
                <FolderKanban size={15} />
                <span>清单</span>
              </button>

              <button
                id="nav-tab-journal"
                type="button"
                className={`topnav-tab ${activeTab === 'journal' ? 'is-active' : ''}`}
                onClick={() => {
                  setJournalTargetDate(null);
                  setActiveTab('journal');
                }}
              >
                <BookOpen size={15} />
                <span>每日进展</span>
              </button>

              <button
                id="nav-tab-calendar"
                type="button"
                className={`topnav-tab ${activeTab === 'calendar' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('calendar')}
              >
                <CalendarDays size={15} />
                <span>日历与统计</span>
              </button>
            </nav>
          </div>

          <div className="nav-right">
            {mode === 'demo' && (
              <button
                id="btn-demo-badge"
                type="button"
                className="status-pill is-demo"
                onClick={onOpenConfig}
              >
                <span className="status-dot" aria-hidden="true" />
                <span>演示模式</span>
              </button>
            )}

            <div className="user-chip" title={user.email}>
              <span className="user-avatar" aria-hidden="true">
                {userInitial}
              </span>
              <span className="user-email">{user.displayName}</span>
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

      {/* Main Content Area */}
      <main className="topnav-main">
        {error && (
          <div className="alert alert-error" role="alert">
            <AlertCircle size={16} />
            <span style={{ flex: 1 }}>{error}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void reloadCoreData()}
            >
              <RefreshCw size={13} />
              重试
            </button>
          </div>
        )}

        {/* Tab 1: 今天 (Today + Overdue) */}
        {activeTab === 'today' && (
          loading ? (
            <div className="today-container">
              <div className="panel-card skeleton-list" aria-busy="true">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="skeleton-row">
                    <div className="skeleton-box" />
                    <div className="skeleton-line" style={{ maxWidth: `${75 - idx * 12}%` }} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <TodayFocusView
              todos={myTodos}
              lists={myLists}
              dailyLogs={dailyLogs}
              subtasksByTodo={subtasksByTodo}
              commentsByTodo={commentsByTodo}
              submitting={submitting}
              composerRef={composerRef}
              onCreateTodo={handleCreateTodo}
              onToggleTodo={(item) => void handleToggleTodo(item)}
              onUpdateTodo={handleUpdateTodo}
              onDeleteTodo={(item) => void handleDeleteTodo(item)}
              onOpenDetail={(item) => setDetailTodoId(item.id)}
              onRescheduleOverdueToToday={handleRescheduleOverdueToToday}
              onOpenTodayJournal={handleOpenDailyLogDate}
              onGoToAllLists={() => setActiveTab('lists')}
            />
          )
        )}

        {/* Tab 2: 清单 (All Lists & Task Organization) */}
        {activeTab === 'lists' && (
          <div className="lists-container">
            {/* Horizontal List Pill Switcher */}
            <div className="lists-switcher-bar" role="tablist" aria-label="切换待办清单">
              <div className="lists-switcher-pills">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedListId === '__all__'}
                  className={`list-pill ${selectedListId === '__all__' ? 'is-active' : ''}`}
                  onClick={() => setSelectedListId('__all__')}
                >
                  <span>全部清单</span>
                  <span className="list-pill-count">
                    {myTodos.filter((t) => !t.completed).length}
                  </span>
                </button>

                {myLists.map((list) => {
                  const active = selectedListId === list.id;
                  const count = listPendingCounts.get(list.id) ?? 0;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      className={`list-pill ${active ? 'is-active' : ''}`}
                      onClick={() => setSelectedListId(list.id)}
                    >
                      <span>{list.title}</span>
                      <span className="list-pill-count">{count}</span>
                    </button>
                  );
                })}
              </div>

              <button
                id="btn-new-list"
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setEditingList(null);
                  setListModalOpen(true);
                }}
              >
                <Plus size={14} />
                <span>新建清单</span>
              </button>
            </div>

            {/* Active List Header */}
            <section className="list-banner">
              <div className="list-banner-main">
                <h1 className="view-title">{activeList ? activeList.title : '全部待办清单'}</h1>
                <p className="view-subtitle">
                  {activeList
                    ? activeList.description || '管理此清单下的全部任务、进度与评论'
                    : `共 ${myLists.length} 个清单 · ${myTodos.length} 项待办任务`}
                </p>
              </div>

              {activeList && (
                <div className="list-banner-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    onClick={() => {
                      setEditingList(activeList);
                      setListModalOpen(true);
                    }}
                    aria-label="编辑清单"
                    title="编辑清单"
                  >
                    <Pencil size={15} />
                  </button>

                  {myLists.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-danger-ghost btn-icon"
                      onClick={() => void handleDeleteList(activeList)}
                      aria-label="删除清单"
                      title="删除清单"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Progress Strip */}
            <div className="list-progress-strip">
              <div className="list-progress-strip-text">
                <span>
                  整体进度 <strong>{listStats.avgProgress}%</strong>
                </span>
                <span>
                  待开始 {listStats.todo} · 进行中 {listStats.inProgress} · 已完成 {listStats.done}
                </span>
              </div>
              <div
                className="progress-track wide"
                role="progressbar"
                aria-valuenow={listStats.avgProgress}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="progress-fill"
                  style={{ width: `${listStats.avgProgress}%` }}
                />
              </div>
            </div>

            <TodoComposer
              listId={activeList?.id ?? myLists[0]?.id ?? null}
              lists={activeList ? undefined : myLists}
              inputRef={composerRef}
              submitting={submitting}
              onCreate={handleCreateTodo}
            />

            <div className="controls-bar">
              <div className="filter-tabs" role="tablist" aria-label="按状态筛选">
                {(
                  [
                    { id: 'all', label: '全部', count: listStats.total },
                    { id: 'todo', label: '待开始', count: listStats.todo },
                    { id: 'in_progress', label: '进行中', count: listStats.inProgress },
                    { id: 'done', label: '已完成', count: listStats.done },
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
                      <div
                        className="skeleton-line"
                        style={{ maxWidth: `${75 - idx * 12}%` }}
                      />
                    </div>
                  ))}
                </div>
              ) : visibleListTodos.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon" aria-hidden="true">
                    <CheckCheck size={22} />
                  </div>
                  <h2 className="empty-title">
                    {activeListTodos.length === 0 ? '清单空空如也' : '没有匹配的待办事项'}
                  </h2>
                  <p className="empty-desc">
                    {activeListTodos.length === 0
                      ? '在上方输入你的第一项任务，点击任务即可拆分子任务、调整进度并记录进展。'
                      : '试试切换筛选条件或清空搜索关键词。'}
                  </p>
                </div>
              ) : (
                <ul className="todo-list">
                  {visibleListTodos.map((todo) => {
                    const subs = subtasksByTodo[todo.id] ?? [];
                    const comms = commentsByTodo[todo.id] ?? [];
                    return (
                      <TodoItem
                        key={todo.id}
                        todo={todo}
                        isOwner
                        listLabel={
                          !activeList && todo.list_id
                            ? listNameById.get(todo.list_id)
                            : undefined
                        }
                        subtaskCount={subs.length}
                        completedSubtaskCount={subs.filter((s) => s.completed).length}
                        commentCount={comms.length}
                        onToggle={(item) => void handleToggleTodo(item)}
                        onUpdate={handleUpdateTodo}
                        onDelete={(item) => void handleDeleteTodo(item)}
                        onOpenDetail={(item) => setDetailTodoId(item.id)}
                      />
                    );
                  })}
                </ul>
              )}

              {listStats.total > 0 && (
                <footer className="list-footer">
                  <span>点击任意任务打开进度追踪、子任务与评论面板</span>
                  {listStats.done > 0 && (
                    <button
                      id="btn-clear-completed"
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void handleClearCompleted()}
                    >
                      清除已完成 ({listStats.done})
                    </button>
                  )}
                </footer>
              )}
            </section>
          </div>
        )}

        {/* Tab 3: 每日进展 (Markdown Daily Reports) */}
        {activeTab === 'journal' && (
          <DailyProgressView
            key={journalTargetDate ?? 'today'}
            logs={dailyLogs}
            todos={myTodos}
            initialDate={journalTargetDate}
            onSaveLog={handleSaveDailyLog}
            onDeleteLog={handleDeleteDailyLog}
            onNotify={(msg) => showToast(msg)}
          />
        )}

        {/* Tab 4: 日历与统计 (Mini-Calendar + Center Day Todos + Git Heatmap + Analytics) */}
        {activeTab === 'calendar' && (
          <CalendarAnalyticsView
            todos={myTodos}
            lists={myLists}
            activityLogs={activityLogs}
            dailyLogs={dailyLogs}
            subtasksByTodo={subtasksByTodo}
            commentsByTodo={commentsByTodo}
            submitting={submitting}
            onCreateTodo={handleCreateTodo}
            onToggleTodo={(todo) => void handleToggleTodo(todo)}
            onUpdateTodo={handleUpdateTodo}
            onDeleteTodo={(todo) => void handleDeleteTodo(todo)}
            onSelectTodo={(todo) => setDetailTodoId(todo.id)}
            onOpenDailyLog={handleOpenDailyLogDate}
            onOpenList={handleOpenListById}
          />
        )}
      </main>

      {/* Create/Edit List Modal */}
      <ListModal
        key={editingList ? editingList.id : listModalOpen ? 'new-list' : 'closed'}
        isOpen={listModalOpen}
        initialList={editingList}
        onClose={() => {
          setListModalOpen(false);
          setEditingList(null);
        }}
        onSubmit={handleSaveList}
      />

      {/* Task Detail Drawer */}
      <TaskDetailDrawer
        key={detailTodo ? `${detailTodo.id}:${detailTodo.updated_at}` : 'closed'}
        todo={detailTodo}
        currentUser={user}
        isOwner
        subtasks={detailTodo ? (subtasksByTodo[detailTodo.id] ?? []) : []}
        comments={detailTodo ? (commentsByTodo[detailTodo.id] ?? []) : []}
        onClose={() => setDetailTodoId(null)}
        onUpdateTodo={handleUpdateTodo}
        onDeleteTodo={(item) => void handleDeleteTodo(item)}
        onAddSubtask={handleAddSubtask}
        onToggleSubtask={handleToggleSubtask}
        onDeleteSubtask={handleDeleteSubtask}
        onAddComment={handleAddComment}
        onDeleteComment={handleDeleteComment}
      />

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
