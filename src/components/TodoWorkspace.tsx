import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  Compass,
  FolderKanban,
  Globe,
  Lock,
  LogOut,
  Menu,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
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
  fetchListById,
  fetchPublicLists,
  fetchSubtasks,
  fetchTodosByList,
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
import { AnalyticsView } from './AnalyticsView';
import { CalendarView } from './CalendarView';
import { DailyProgressView } from './DailyProgressView';
import { ListModal } from './ListModal';
import { PublicExploreView } from './PublicExploreView';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { TodoComposer } from './TodoComposer';
import { TodoItem } from './TodoItem';

interface TodoWorkspaceProps {
  user: AppUser;
  mode: AppMode;
  theme: 'light' | 'dark';
  initialSharedListId?: string | null;
  onToggleTheme: () => void;
  onOpenConfig: () => void;
  onSignOut: () => void;
}

export function TodoWorkspace({
  user,
  mode,
  theme,
  initialSharedListId,
  onToggleTheme,
  onOpenConfig,
  onSignOut,
}: TodoWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('tasks');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // User data
  const [myLists, setMyLists] = useState<TodoList[]>([]);
  const [myTodos, setMyTodos] = useState<Todo[]>([]);
  const [publicLists, setPublicLists] = useState<TodoList[]>([]);
  const [activityLogs, setActivityLogs] = useState<TodoActivityLog[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [journalTargetDate, setJournalTargetDate] = useState<string | null>(null);

  // Active list context (can be one of myLists OR an external public list)
  const [selectedListId, setSelectedListId] = useState<string | null>(
    initialSharedListId ?? null
  );
  const [externalList, setExternalList] = useState<TodoList | null>(null);
  const [externalTodos, setExternalTodos] = useState<Todo[]>([]);

  // Subtasks & comments keyed by todo_id
  const [subtasksByTodo, setSubtasksByTodo] = useState<Record<string, TodoSubtask[]>>({});
  const [commentsByTodo, setCommentsByTodo] = useState<Record<string, TodoComment[]>>({});

  // UI state
  const [loading, setLoading] = useState(true);
  const [loadingPublic, setLoadingPublic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [realtimeLive, setRealtimeLive] = useState(false);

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
      const [lists, todos, logs, pubLists, journals] = await Promise.all([
        fetchUserLists(mode, user),
        fetchUserTodos(mode, user.id),
        fetchActivityLogs(mode, user.id),
        fetchPublicLists(mode).catch(() => []),
        fetchDailyLogs(mode, user).catch(() => []),
      ]);

      setMyLists(lists);
      setMyTodos(todos);
      setActivityLogs(logs);
      setPublicLists(pubLists);
      setDailyLogs(journals);
      await hydrateTodoRelations(todos);

      // Handle deep-linked ?list=<id>
      if (initialSharedListId) {
        const ownedMatch = lists.find((l) => l.id === initialSharedListId);
        if (ownedMatch) {
          setSelectedListId(ownedMatch.id);
          setExternalList(null);
        } else {
          const shared = await fetchListById(mode, initialSharedListId).catch(() => null);
          if (shared) {
            const sharedTodos = await fetchTodosByList(mode, shared.id);
            setExternalList(shared);
            setExternalTodos(sharedTodos);
            setSelectedListId(shared.id);
            await hydrateTodoRelations(sharedTodos);
          } else if (lists[0]) {
            setSelectedListId(lists[0].id);
          }
        }
      } else {
        setSelectedListId((prev) =>
          prev && lists.some((l) => l.id === prev) ? prev : (lists[0]?.id ?? null)
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载工作区数据失败');
    } finally {
      setLoading(false);
    }
  }, [mode, user, initialSharedListId, hydrateTodoRelations]);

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

  // Realtime sync in Supabase mode
  useEffect(() => {
    if (mode !== 'supabase') return;
    const client = getSupabaseClient();
    if (!client) return;

    const channel = client
      .channel(`workspace-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'todos' },
        () => {
          void fetchUserTodos(mode, user.id).then(setMyTodos);
          if (externalList) {
            void fetchTodosByList(mode, externalList.id).then(setExternalTodos);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'todo_comments' },
        () => {
          const combined = externalList ? [...myTodos, ...externalTodos] : myTodos;
          void hydrateTodoRelations(combined);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'todo_subtasks' },
        () => {
          const combined = externalList ? [...myTodos, ...externalTodos] : myTodos;
          void hydrateTodoRelations(combined);
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === 'SUBSCRIBED');
      });

    return () => {
      setRealtimeLive(false);
      void client.removeChannel(channel);
    };
  }, [mode, user.id, externalList, myTodos, externalTodos, hydrateTodoRelations]);

  // Active list resolution
  const activeList = useMemo(() => {
    if (externalList && externalList.id === selectedListId) return externalList;
    return myLists.find((l) => l.id === selectedListId) ?? myLists[0] ?? null;
  }, [externalList, selectedListId, myLists]);

  const isViewingOwnedList = Boolean(activeList && activeList.owner_id === user.id);

  const activeListTodos = useMemo(() => {
    if (!activeList) return [];
    if (activeList.owner_id === user.id) {
      return myTodos.filter((t) => t.list_id === activeList.id || t.list_id === null);
    }
    return externalTodos;
  }, [activeList, user.id, myTodos, externalTodos]);

  const detailTodo = useMemo(() => {
    if (!detailTodoId) return null;
    return (
      myTodos.find((t) => t.id === detailTodoId) ??
      externalTodos.find((t) => t.id === detailTodoId) ??
      null
    );
  }, [detailTodoId, myTodos, externalTodos]);

  async function refreshActivity() {
    const logs = await fetchActivityLogs(mode, user.id).catch(() => activityLogs);
    setActivityLogs(logs);
  }

  async function refreshPublicExplore() {
    setLoadingPublic(true);
    try {
      const lists = await fetchPublicLists(mode);
      setPublicLists(lists);
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载公开广场失败');
    } finally {
      setLoadingPublic(false);
    }
  }

  function handleSelectOwnedList(listId: string) {
    setExternalList(null);
    setExternalTodos([]);
    setSelectedListId(listId);
    setActiveTab('tasks');
    setSidebarOpen(false);
  }

  async function handleOpenPublicList(list: TodoList) {
    if (list.owner_id === user.id) {
      handleSelectOwnedList(list.id);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const todos = await fetchTodosByList(mode, list.id);
      setExternalList(list);
      setExternalTodos(todos);
      setSelectedListId(list.id);
      setActiveTab('tasks');
      setSidebarOpen(false);
      await hydrateTodoRelations(todos);
    } catch (err) {
      setError(err instanceof Error ? err.message : '打开公开清单失败');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveList(input: NewTodoListInput) {
    if (editingList) {
      const updated = await updateTodoList(mode, user.id, editingList.id, input);
      setMyLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      showToast(
        updated.visibility === 'public'
          ? `清单“${updated.title}”已更新为公开`
          : `清单“${updated.title}”已更新`
      );
    } else {
      const created = await createTodoList(mode, user, input);
      setMyLists((prev) => [...prev, created]);
      setExternalList(null);
      setSelectedListId(created.id);
      setActiveTab('tasks');
      showToast(`已创建清单“${created.title}”`);
    }
    void refreshPublicExplore();
  }

  async function handleToggleListVisibility(list: TodoList) {
    if (list.owner_id !== user.id) return;
    const nextVis = list.visibility === 'public' ? 'private' : 'public';
    try {
      const updated = await updateTodoList(mode, user.id, list.id, {
        visibility: nextVis,
      });
      setMyLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      showToast(
        nextVis === 'public'
          ? '已设为公开清单，现在可复制分享链接'
          : '已切换为私有清单，仅自己可见'
      );
      void refreshPublicExplore();
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换可见性失败');
    }
  }

  async function handleDeleteList(list: TodoList) {
    if (list.owner_id !== user.id || myLists.length <= 1) return;
    if (!window.confirm(`确定删除清单“${list.title}”及其所有任务吗？此操作不可撤销。`)) {
      return;
    }
    try {
      await deleteTodoList(mode, user.id, list.id);
      const remaining = myLists.filter((l) => l.id !== list.id);
      setMyLists(remaining);
      setMyTodos((prev) => prev.filter((t) => t.list_id !== list.id));
      setSelectedListId(remaining[0]?.id ?? null);
      showToast(`已删除清单“${list.title}”`);
      void refreshPublicExplore();
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除清单失败');
    }
  }

  function handleCopyShareLink(listId: string) {
    const url = `${window.location.origin}${window.location.pathname}?list=${encodeURIComponent(listId)}`;
    void navigator.clipboard?.writeText(url);
    showToast('公开清单分享链接已复制到剪贴板');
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
    if (todo.user_id !== user.id) return;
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

  async function handleDeleteTodo(todo: Todo) {
    if (todo.user_id !== user.id) return;
    const previous = myTodos;
    setMyTodos((prev) => prev.filter((item) => item.id !== todo.id));
    if (detailTodoId === todo.id) setDetailTodoId(null);

    try {
      await deleteTodo(mode, user.id, todo.id);
      showToast(`已删除“${todo.title}”`, todo);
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
    if (!activeList || !isViewingOwnedList) return;
    const completedCount = activeListTodos.filter((t) => t.completed).length;
    if (completedCount === 0) return;

    const previous = myTodos;
    setMyTodos((prev) =>
      prev.filter((t) => !(t.list_id === activeList.id && t.completed))
    );

    try {
      await clearCompletedTodos(mode, user.id, activeList.id);
      showToast(`已清理 ${completedCount} 项已完成任务`);
    } catch (err) {
      setMyTodos(previous);
      setError(err instanceof Error ? err.message : '清理失败');
    }
  }

  // Subtasks handlers (auto-sync parent task progress!)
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

  // Daily progress / daily report handlers
  async function handleSaveDailyLog(input: UpsertDailyLogInput) {
    setError(null);
    try {
      const saved = await upsertDailyLog(mode, user, input);
      setDailyLogs((prev) => {
        const filtered = prev.filter((item) => item.id !== saved.id && item.log_date !== saved.log_date);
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
    setSidebarOpen(false);
  }

  // Current list stats & filtered rows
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

  const visibleTodos = useMemo(() => {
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

  const listTaskCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const todo of myTodos) {
      if (!todo.list_id) continue;
      if (!todo.completed) {
        map.set(todo.list_id, (map.get(todo.list_id) ?? 0) + 1);
      }
    }
    return map;
  }, [myTodos]);

  const userInitial = (user.displayName[0] ?? 'U').toUpperCase();

  return (
    <div className="app-shell">
      {/* Top Bar */}
      <header className="workspace-nav">
        <div className="workspace-nav-shell">
          <div className="nav-left">
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="展开侧边栏"
            >
              <Menu size={18} />
            </button>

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

      <div className="shell-body">
        {/* Sidebar */}
        {sidebarOpen && (
          <div
            className="sidebar-mobile-backdrop"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <aside className={`workspace-sidebar ${sidebarOpen ? 'is-open' : ''}`}>
          <nav className="sidebar-nav" aria-label="主功能导航">
            <button
              id="nav-tab-tasks"
              type="button"
              className={`sidebar-link ${activeTab === 'tasks' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab('tasks');
                setSidebarOpen(false);
              }}
            >
              <FolderKanban size={16} />
              <span>任务清单</span>
            </button>

            <button
              id="nav-tab-journal"
              type="button"
              className={`sidebar-link ${activeTab === 'journal' ? 'is-active' : ''}`}
              onClick={() => {
                setJournalTargetDate(null);
                setActiveTab('journal');
                setSidebarOpen(false);
              }}
            >
              <BookOpen size={16} />
              <span>每日进展</span>
              <span className="sidebar-count">{dailyLogs.length}</span>
            </button>

            <button
              id="nav-tab-calendar"
              type="button"
              className={`sidebar-link ${activeTab === 'calendar' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab('calendar');
                setSidebarOpen(false);
              }}
            >
              <CalendarDays size={16} />
              <span>日历视图</span>
            </button>

            <button
              id="nav-tab-analytics"
              type="button"
              className={`sidebar-link ${activeTab === 'analytics' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab('analytics');
                setSidebarOpen(false);
              }}
            >
              <BarChart3 size={16} />
              <span>统计与热力图</span>
            </button>

            <button
              id="nav-tab-explore"
              type="button"
              className={`sidebar-link ${activeTab === 'explore' ? 'is-active' : ''}`}
              onClick={() => {
                setActiveTab('explore');
                setSidebarOpen(false);
                void refreshPublicExplore();
              }}
            >
              <Compass size={16} />
              <span>公开广场</span>
              <span className="sidebar-count">{publicLists.length}</span>
            </button>
          </nav>

          <div className="sidebar-section">
            <div className="sidebar-section-header">
              <span>我的清单</span>
              <button
                id="btn-new-list"
                type="button"
                className="btn btn-ghost btn-icon-xs"
                onClick={() => {
                  setEditingList(null);
                  setListModalOpen(true);
                }}
                aria-label="新建清单"
                title="新建私有/公开清单"
              >
                <Plus size={15} />
              </button>
            </div>

            <div className="sidebar-lists">
              {myLists.map((list) => {
                const isSelected = activeTab === 'tasks' && activeList?.id === list.id;
                const activeCount = listTaskCounts.get(list.id) ?? 0;
                return (
                  <button
                    key={list.id}
                    type="button"
                    className={`sidebar-list-item ${isSelected ? 'is-active' : ''}`}
                    onClick={() => handleSelectOwnedList(list.id)}
                  >
                    <span className="sidebar-list-icon">
                      {list.visibility === 'public' ? (
                        <Globe size={14} />
                      ) : (
                        <Lock size={14} />
                      )}
                    </span>
                    <span className="sidebar-list-title">{list.title}</span>
                    <span className="sidebar-count">{activeCount}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {externalList && (
            <div className="sidebar-section">
              <div className="sidebar-section-header">
                <span>正在浏览的公开清单</span>
              </div>
              <button
                type="button"
                className={`sidebar-list-item ${
                  activeTab === 'tasks' && activeList?.id === externalList.id
                    ? 'is-active'
                    : ''
                }`}
                onClick={() => {
                  setSelectedListId(externalList.id);
                  setActiveTab('tasks');
                }}
              >
                <span className="sidebar-list-icon">
                  <Globe size={14} />
                </span>
                <span className="sidebar-list-title">{externalList.title}</span>
              </button>
            </div>
          )}
        </aside>

        {/* Main View Canvas */}
        <main className="shell-main">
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

          {activeTab === 'tasks' && activeList && (
            <div className="tasks-container">
              <section className="list-banner">
                <div className="list-banner-main">
                  <div className="list-banner-badges">
                    <span
                      className={`visibility-badge ${
                        activeList.visibility === 'public' ? 'is-public' : 'is-private'
                      }`}
                    >
                      {activeList.visibility === 'public' ? (
                        <>
                          <Globe size={12} /> 公开清单
                        </>
                      ) : (
                        <>
                          <Lock size={12} /> 私有清单
                        </>
                      )}
                    </span>
                    {!isViewingOwnedList && (
                      <span className="readonly-badge">
                        来自 {activeList.owner_name || '成员'} · 可查看进度与评论
                      </span>
                    )}
                  </div>

                  <h1 className="view-title">{activeList.title}</h1>
                  {activeList.description && (
                    <p className="view-subtitle">{activeList.description}</p>
                  )}
                </div>

                <div className="list-banner-actions">
                  {activeList.visibility === 'public' && (
                    <button
                      id="btn-copy-share-link"
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyShareLink(activeList.id)}
                    >
                      <Share2 size={14} />
                      分享链接
                    </button>
                  )}

                  {isViewingOwnedList && (
                    <>
                      <button
                        id="btn-toggle-visibility"
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => void handleToggleListVisibility(activeList)}
                      >
                        {activeList.visibility === 'public' ? (
                          <>
                            <Lock size={14} /> 转为私有
                          </>
                        ) : (
                          <>
                            <Globe size={14} /> 设为公开
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        onClick={() => {
                          setEditingList(activeList);
                          setListModalOpen(true);
                        }}
                        aria-label="编辑清单"
                      >
                        <Pencil size={15} />
                      </button>

                      {myLists.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-danger-ghost btn-icon"
                          onClick={() => void handleDeleteList(activeList)}
                          aria-label="删除清单"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </section>

              {/* List Overall Progress */}
              <div className="list-progress-strip">
                <div className="list-progress-strip-text">
                  <span>
                    整体进度 <strong>{listStats.avgProgress}%</strong>
                  </span>
                  <span>
                    待开始 {listStats.todo} · 进行中 {listStats.inProgress} · 已完成{' '}
                    {listStats.done}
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

              {isViewingOwnedList && (
                <TodoComposer
                  listId={activeList.id}
                  inputRef={composerRef}
                  submitting={submitting}
                  onCreate={handleCreateTodo}
                />
              )}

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
                ) : visibleTodos.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon" aria-hidden="true">
                      <CheckCheck size={22} />
                    </div>
                    <h2 className="empty-title">
                      {activeListTodos.length === 0 ? '这个清单还没有任务' : '没有匹配的待办事项'}
                    </h2>
                    <p className="empty-desc">
                      {activeListTodos.length === 0
                        ? isViewingOwnedList
                          ? '在上方输入你的第一项任务，点击任务即可拆分子任务、调整进度并发表评论。'
                          : '清单作者暂未添加任务。'
                        : '试试切换状态或清空搜索关键词。'}
                    </p>
                  </div>
                ) : (
                  <ul className="todo-list">
                    {visibleTodos.map((todo) => {
                      const subs = subtasksByTodo[todo.id] ?? [];
                      const comms = commentsByTodo[todo.id] ?? [];
                      return (
                        <TodoItem
                          key={todo.id}
                          todo={todo}
                          isOwner={todo.user_id === user.id}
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
                    {isViewingOwnedList && listStats.done > 0 && (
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

          {activeTab === 'calendar' && (
            <CalendarView
              todos={myTodos}
              lists={myLists}
              dailyLogs={dailyLogs}
              defaultListId={activeList?.owner_id === user.id ? activeList.id : myLists[0]?.id ?? null}
              onSelectTodo={(todo) => setDetailTodoId(todo.id)}
              onToggleTodo={(todo) => void handleToggleTodo(todo)}
              onCreateTodo={handleCreateTodo}
              onOpenDailyLog={handleOpenDailyLogDate}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              todos={myTodos}
              lists={myLists}
              activityLogs={activityLogs}
              dailyLogs={dailyLogs}
              onOpenList={handleSelectOwnedList}
            />
          )}

          {activeTab === 'explore' && (
            <PublicExploreView
              publicLists={publicLists}
              currentUserId={user.id}
              loading={loadingPublic}
              onRefresh={() => void refreshPublicExplore()}
              onOpenPublicList={(list) => void handleOpenPublicList(list)}
              onCopyShareLink={handleCopyShareLink}
            />
          )}
        </main>
      </div>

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

      {/* Task Detail Drawer (Progress, Subtasks, Comments) */}
      <TaskDetailDrawer
        key={detailTodo ? `${detailTodo.id}:${detailTodo.updated_at}` : 'closed'}
        todo={detailTodo}
        currentUser={user}
        isOwner={Boolean(detailTodo && detailTodo.user_id === user.id)}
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
