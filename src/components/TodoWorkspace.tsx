import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Check,
  FolderKanban,
  LogOut,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Sunrise,
} from 'lucide-react';
import { formatDateISO } from '../lib/demoStore';
import { getSupabaseClient } from '../lib/supabase';
import {
  getUnmetDependencies,
  isIncompleteTaskCoveredOnDate,
} from '../lib/taskSchedule';
import {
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
  updateSubtask,
  updateTodo,
  updateTodoList,
  upsertDailyLog,
} from '../lib/todoService';
import type {
  AppMode,
  AppUser,
  DailyLog,
  NewSubtaskInput,
  NewTodoListInput,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoSubtask,
  UpdateSubtaskInput,
  UpdateTodoInput,
  UpsertDailyLogInput,
  WorkspaceTab,
} from '../types/todo';
import { CalendarAnalyticsView } from './CalendarAnalyticsView';
import { DailyProgressView } from './DailyProgressView';
import { GlobalSearchModal } from './GlobalSearchModal';
import { ListModal } from './ListModal';
import { ListsOverviewView } from './ListsOverviewView';
import { NewTodoModal, type CreateTodoModalPayload } from './NewTodoModal';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { TodayFocusView } from './TodayFocusView';

const ACTIVE_TAB_KEY = 'clearlist_active_tab';
const SELECTED_LIST_KEY = 'clearlist_selected_list_id';
const VALID_TABS: WorkspaceTab[] = ['today', 'lists', 'journal', 'calendar'];

function getSavedTab(): WorkspaceTab {
  try {
    const raw = window.localStorage.getItem(ACTIVE_TAB_KEY);
    if (raw && VALID_TABS.includes(raw as WorkspaceTab)) {
      return raw as WorkspaceTab;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'today';
}

function getSavedListId(): string {
  try {
    return window.localStorage.getItem(SELECTED_LIST_KEY) || '__all__';
  } catch {
    return '__all__';
  }
}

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
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(getSavedTab);
  const [todayStr] = useState(() => formatDateISO(new Date()));
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string>(todayStr);

  // User data
  const [myLists, setMyLists] = useState<TodoList[]>([]);
  const [myTodos, setMyTodos] = useState<Todo[]>([]);
  const [activityLogs, setActivityLogs] = useState<TodoActivityLog[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [journalTargetDate, setJournalTargetDate] = useState<string | null>(null);

  // Shared list filter used in "今天" and "统计"
  const [selectedListId, setSelectedListIdState] = useState<string>(getSavedListId);

  // Subtasks & comments keyed by todo_id
  const [subtasksByTodo, setSubtasksByTodo] = useState<Record<string, TodoSubtask[]>>({});
  const [commentsByTodo, setCommentsByTodo] = useState<Record<string, TodoComment[]>>({});

  // UI state
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modals & drawer
  const [searchOpen, setSearchOpen] = useState(false);
  const [newTodoModalOpen, setNewTodoModalOpen] = useState(false);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [listModalOpen, setListModalOpen] = useState(false);
  const [editingList, setEditingList] = useState<TodoList | null>(null);
  const [detailTodoId, setDetailTodoId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; undoTodo?: Todo } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  const setActiveTab = useCallback((next: WorkspaceTab) => {
    setActiveTabState(next);
    try {
      window.localStorage.setItem(ACTIVE_TAB_KEY, next);
    } catch {
      // Ignore
    }
  }, []);

  const setSelectedListId = useCallback((next: string) => {
    setSelectedListIdState(next);
    try {
      window.localStorage.setItem(SELECTED_LIST_KEY, next);
    } catch {
      // Ignore
    }
  }, []);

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

      setSelectedListIdState((prev) => {
        if (prev === '__all__') return '__all__';
        if (lists.some((l) => l.id === prev)) return prev;
        return '__all__';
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

  // Keyboard shortcuts: Cmd/Ctrl+K or / opens Global Search, 1-4 switch top tabs, N opens New Todo modal
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === '1') setActiveTab('today');
      else if (e.key === '2') setActiveTab('lists');
      else if (e.key === '3') setActiveTab('journal');
      else if (e.key === '4') setActiveTab('calendar');
      else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setNewTodoModalOpen(true);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setActiveTab]);

  const detailTodo = useMemo(() => {
    if (!detailTodoId) return null;
    return myTodos.find((t) => t.id === detailTodoId) ?? null;
  }, [detailTodoId, myTodos]);

  const editingTodo = useMemo(() => {
    if (!editingTodoId) return null;
    return myTodos.find((t) => t.id === editingTodoId) ?? null;
  }, [editingTodoId, myTodos]);

  const todayPendingCount = useMemo(() => {
    return myTodos.filter((t) => isIncompleteTaskCoveredOnDate(t, todayStr, todayStr)).length;
  }, [myTodos, todayStr]);

  async function refreshActivity() {
    const logs = await fetchActivityLogs(mode, user.id).catch(() => activityLogs);
    setActivityLogs(logs);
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
      if (selectedListId === list.id) {
        setSelectedListId('__all__');
      }
      showToast(`已删除清单「${list.title}」`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除清单失败');
    }
  }

  // Create Todo + optional initial aligned subtasks (remapping draft dependency IDs)
  async function handleCreateFromModal({ todo, initialSubtasks }: CreateTodoModalPayload) {
    setSubmitting(true);
    setError(null);
    try {
      const fallbackList =
        selectedListId !== '__all__' ? selectedListId : (myLists[0]?.id ?? null);
      const targetListId = todo.list_id ?? fallbackList;
      const created = await createTodo(mode, user.id, {
        ...todo,
        list_id: targetListId,
      });

      const createdSubtasks: TodoSubtask[] = [];
      if (initialSubtasks.length > 0) {
        const tempToRealId = new Map<string, string>();
        for (let idx = 0; idx < initialSubtasks.length; idx++) {
          const draft = initialSubtasks[idx];
          const createdSub = await createSubtask(
            mode,
            user.id,
            created.id,
            {
              title: draft.title,
              notes: draft.notes,
              priority: draft.priority,
              start_date: draft.start_date,
              due_date: draft.due_date,
              progress: draft.progress,
              is_mine: draft.is_mine,
              assignee_name: draft.assignee_name,
              depends_on_ids: [],
            },
            idx
          );
          tempToRealId.set(draft.id, createdSub.id);
          createdSubtasks.push(createdSub);
        }

        // Second pass: persist any draft dependencies mapped to real subtask IDs
        for (let idx = 0; idx < initialSubtasks.length; idx++) {
          const draft = initialSubtasks[idx];
          const mappedDeps = (draft.depends_on_ids ?? [])
            .map((tempId) => tempToRealId.get(tempId))
            .filter((realId): realId is string => Boolean(realId));
          if (mappedDeps.length > 0) {
            const targetSub = createdSubtasks[idx];
            const patched = await updateSubtask(
              mode,
              user.id,
              targetSub.id,
              { depends_on_ids: mappedDeps },
              targetSub
            );
            createdSubtasks[idx] = patched;
          }
        }
      }

      setMyTodos((prev) =>
        prev.some((t) => t.id === created.id) ? prev : [created, ...prev]
      );
      if (createdSubtasks.length > 0) {
        setSubtasksByTodo((prev) => ({ ...prev, [created.id]: createdSubtasks }));
      }
      showToast(`已创建待办「${created.title}」`);
      void refreshActivity();
    } catch (err) {
      const message = err instanceof Error ? err.message : '添加任务失败';
      setError(message);
      throw err;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleTodo(todo: Todo) {
    const nextCompleted = !todo.completed;
    const nextProgress = nextCompleted ? 100 : 0;
    const nextStatus = nextCompleted ? 'done' : 'todo';
    const optimisticCompletedAt = nextCompleted ? new Date().toISOString() : null;

    setMyTodos((prev) =>
      prev.map((item) =>
        item.id === todo.id
          ? {
              ...item,
              completed: nextCompleted,
              progress: nextProgress,
              status: nextStatus,
              completed_at: optimisticCompletedAt,
            }
          : item
      )
    );

    try {
      const updated = await updateTodo(
        mode,
        user.id,
        todo.id,
        {
          completed: nextCompleted,
          progress: nextProgress,
          status: nextStatus,
          completed_at: optimisticCompletedAt,
        },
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
    if (editingTodoId === todo.id) setEditingTodoId(null);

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
        start_date: todo.start_date,
        due_date: todo.due_date,
        progress: todo.progress,
        is_mine: todo.is_mine,
        assignee_name: todo.assignee_name,
      });
      setMyTodos((prev) => [recreated, ...prev.filter((t) => t.id !== recreated.id)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '撤销删除失败');
    }
  }

  // Subtasks handlers (aligned fields, progress rollup, dependency enforcement)
  async function syncProgressFromSubtasks(todoId: string, nextSubtasks: TodoSubtask[]) {
    if (nextSubtasks.length === 0) return;
    const totalPct = nextSubtasks.reduce(
      (sum, s) => sum + (s.completed ? 100 : s.progress),
      0
    );
    const pct = Math.round(totalPct / nextSubtasks.length);
    await handleUpdateTodo(todoId, { progress: pct });
  }

  async function handleAddSubtask(todoId: string, input: NewSubtaskInput) {
    const existingSubs = subtasksByTodo[todoId] ?? [];
    const created = await createSubtask(mode, user.id, todoId, input, existingSubs.length);
    const nextSubs = [...existingSubs, created];
    setSubtasksByTodo((prev) => ({ ...prev, [todoId]: nextSubs }));
    await syncProgressFromSubtasks(todoId, nextSubs);
    showToast(`已添加子任务「${created.title}」`);
  }

  async function handleUpdateSubtask(subtask: TodoSubtask, patch: UpdateSubtaskInput) {
    const existingSubs = subtasksByTodo[subtask.todo_id] ?? [];
    const wantsDone = patch.completed === true || patch.progress === 100;
    if (wantsDone && !subtask.completed) {
      const nextDeps = patch.depends_on_ids ?? subtask.depends_on_ids;
      const unmet = getUnmetDependencies({ depends_on_ids: nextDeps }, existingSubs);
      if (unmet.length > 0) {
        const names = unmet.map((d) => `「${d.title}」`).join('、');
        showToast(`前置子任务尚未完成：${names}`);
        throw new Error(`请先完成前置子任务：${names}`);
      }
    }

    const updated = await updateSubtask(mode, user.id, subtask.id, patch, subtask);
    const nextSubs = existingSubs.map((s) => (s.id === updated.id ? updated : s));
    setSubtasksByTodo((prev) => ({ ...prev, [subtask.todo_id]: nextSubs }));
    await syncProgressFromSubtasks(subtask.todo_id, nextSubs);
    showToast(`已更新子任务「${updated.title}」`);
  }

  async function handleToggleSubtask(subtask: TodoSubtask) {
    const existingSubs = subtasksByTodo[subtask.todo_id] ?? [];
    if (!subtask.completed) {
      const unmet = getUnmetDependencies(subtask, existingSubs);
      if (unmet.length > 0) {
        const names = unmet.map((d) => `「${d.title}」`).join('、');
        showToast(`请先完成前置子任务：${names}`);
        return;
      }
    }

    const updated = await toggleSubtask(
      mode,
      user.id,
      subtask.id,
      !subtask.completed,
      subtask
    );
    const nextSubs = existingSubs.map((s) => (s.id === updated.id ? updated : s));
    setSubtasksByTodo((prev) => ({ ...prev, [subtask.todo_id]: nextSubs }));
    await syncProgressFromSubtasks(subtask.todo_id, nextSubs);
  }

  async function handleDeleteSubtask(subtask: TodoSubtask) {
    await deleteSubtask(mode, user.id, subtask.id);
    const existingSubs = subtasksByTodo[subtask.todo_id] ?? [];
    const remainingRaw = existingSubs.filter((s) => s.id !== subtask.id);

    // Strip deleted subtask ID from any sibling's depends_on_ids
    const cleanedSubs = await Promise.all(
      remainingRaw.map(async (s) => {
        if (!(s.depends_on_ids ?? []).includes(subtask.id)) return s;
        const nextDeps = s.depends_on_ids.filter((id) => id !== subtask.id);
        try {
          return await updateSubtask(mode, user.id, s.id, { depends_on_ids: nextDeps }, s);
        } catch {
          return { ...s, depends_on_ids: nextDeps };
        }
      })
    );

    setSubtasksByTodo((prev) => ({ ...prev, [subtask.todo_id]: cleanedSubs }));
    if (cleanedSubs.length > 0) {
      await syncProgressFromSubtasks(subtask.todo_id, cleanedSubs);
    }
    showToast(`已删除子任务「${subtask.title}」`);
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

  // Smart defaults for the New Todo modal based on active view
  const newTodoDefaultListId =
    selectedListId !== '__all__' ? selectedListId : (myLists[0]?.id ?? null);
  const newTodoDefaultDueDate =
    activeTab === 'today'
      ? todayStr
      : activeTab === 'calendar'
        ? calendarSelectedDate
        : todayStr;

  const userInitial = (user.displayName[0] ?? 'U').toUpperCase();

  return (
    <div className="app-shell">
      {/* Top Navigation Bar */}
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
                <BarChart3 size={15} />
                <span>统计</span>
              </button>
            </nav>
          </div>

          <div className="nav-right">
            <button
              id="btn-open-global-search"
              type="button"
              className="topnav-search-trigger"
              onClick={() => setSearchOpen(true)}
              aria-label="全局搜索"
            >
              <Search size={14} />
              <span className="topnav-search-label">搜索...</span>
              <kbd className="topnav-search-kbd">⌘K</kbd>
            </button>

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

        {/* Tab 1: 今天 (Status Tabs + Ownership + List Filter) */}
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
              selectedListId={selectedListId}
              onSelectListId={setSelectedListId}
              subtasksByTodo={subtasksByTodo}
              commentsByTodo={commentsByTodo}
              onToggleTodo={(item) => void handleToggleTodo(item)}
              onEditTodo={(item) => {
                setEditingTodoId(item.id);
                setNewTodoModalOpen(true);
              }}
              onDeleteTodo={(item) => void handleDeleteTodo(item)}
              onOpenDetail={(item) => setDetailTodoId(item.id)}
              onRescheduleOverdueToToday={handleRescheduleOverdueToToday}
            />
          )
        )}

        {/* Tab 2: 清单 (Pure Lists Overview: Description, Completion Rate & Stats, No Todo Rows) */}
        {activeTab === 'lists' && (
          <ListsOverviewView
            lists={myLists}
            todos={myTodos}
            onCreateList={() => {
              setEditingList(null);
              setListModalOpen(true);
            }}
            onEditList={(list) => {
              setEditingList(list);
              setListModalOpen(true);
            }}
            onDeleteList={(list) => void handleDeleteList(list)}
            onInspectInToday={(listId) => {
              setSelectedListId(listId);
              setActiveTab('today');
            }}
            onInspectInStats={(listId) => {
              setSelectedListId(listId);
              setActiveTab('calendar');
            }}
          />
        )}

        {/* Tab 3: 每日进展 */}
        {activeTab === 'journal' && (
          loading ? (
            <div className="journal-page">
              <div className="panel-card skeleton-list" aria-busy="true">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="skeleton-row">
                    <div className="skeleton-line" style={{ maxWidth: `${80 - idx * 14}%` }} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <DailyProgressView
              key={journalTargetDate ?? 'today'}
              logs={dailyLogs}
              todos={myTodos}
              initialDate={journalTargetDate}
              onSaveLog={handleSaveDailyLog}
              onDeleteLog={handleDeleteDailyLog}
              onNotify={(msg) => showToast(msg)}
            />
          )
        )}

        {/* Tab 4: 统计 (List Filter + Mini-Calendar + Adaptive Heatmap + Day Todos + Stats Modal) */}
        {activeTab === 'calendar' && (
          <CalendarAnalyticsView
            todos={myTodos}
            lists={myLists}
            activityLogs={activityLogs}
            dailyLogs={dailyLogs}
            selectedListId={selectedListId}
            onSelectListId={setSelectedListId}
            subtasksByTodo={subtasksByTodo}
            commentsByTodo={commentsByTodo}
            selectedDate={calendarSelectedDate}
            onSelectDate={setCalendarSelectedDate}
            onToggleTodo={(todo) => void handleToggleTodo(todo)}
            onEditTodo={(todo) => {
              setEditingTodoId(todo.id);
              setNewTodoModalOpen(true);
            }}
            onDeleteTodo={(todo) => void handleDeleteTodo(todo)}
            onSelectTodo={(todo) => setDetailTodoId(todo.id)}
            onOpenDailyLog={handleOpenDailyLogDate}
            onOpenList={(listId) => {
              setSelectedListId(listId);
              setActiveTab('lists');
            }}
          />
        )}
      </main>

      {/* Bottom-Right Circular + Floating Action Button */}
      {activeTab !== 'journal' && (
        <button
          id="btn-fab-new-todo"
          type="button"
          className="fab-new-todo"
          onClick={() => {
            setEditingTodoId(null);
            setNewTodoModalOpen(true);
          }}
          aria-label="新建待办"
          title="新建待办 (快捷键 N)"
        >
          <Plus size={25} strokeWidth={2.4} />
        </button>
      )}

      {/* Global Keyword Search Modal */}
      <GlobalSearchModal
        key={searchOpen ? 'search-open' : 'search-closed'}
        isOpen={searchOpen}
        todos={myTodos}
        lists={myLists}
        dailyLogs={dailyLogs}
        subtasksByTodo={subtasksByTodo}
        commentsByTodo={commentsByTodo}
        onClose={() => setSearchOpen(false)}
        onSelectTodo={(todo) => setDetailTodoId(todo.id)}
        onSelectDailyLog={(dateStr) => handleOpenDailyLogDate(dateStr)}
        onSelectList={(listId) => {
          setSelectedListId(listId);
          setActiveTab('calendar');
        }}
      />

      {/* Unified Wide Create/Edit Todo Modal */}
      <NewTodoModal
        key={
          newTodoModalOpen
            ? editingTodo
              ? `edit-${editingTodo.id}-${editingTodo.updated_at}`
              : `create-${activeTab}-${newTodoDefaultListId ?? 'none'}-${newTodoDefaultDueDate}`
            : 'closed'
        }
        isOpen={newTodoModalOpen}
        editingTodo={editingTodo}
        existingSubtasks={editingTodo ? (subtasksByTodo[editingTodo.id] ?? []) : []}
        lists={myLists}
        defaultListId={newTodoDefaultListId}
        defaultDueDate={newTodoDefaultDueDate}
        submitting={submitting}
        onClose={() => {
          setNewTodoModalOpen(false);
          setEditingTodoId(null);
        }}
        onSubmitCreate={handleCreateFromModal}
        onSubmitUpdate={async (todoId, patch) => {
          await handleUpdateTodo(todoId, patch);
          showToast('已保存待办修改');
        }}
        onAddSubtask={handleAddSubtask}
        onUpdateSubtask={handleUpdateSubtask}
        onToggleSubtask={handleToggleSubtask}
        onDeleteSubtask={handleDeleteSubtask}
      />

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
        onEditTodoModal={(item) => {
          setDetailTodoId(null);
          setEditingTodoId(item.id);
          setNewTodoModalOpen(true);
        }}
        onUpdateTodo={handleUpdateTodo}
        onDeleteTodo={(item) => void handleDeleteTodo(item)}
        onAddSubtask={handleAddSubtask}
        onUpdateSubtask={handleUpdateSubtask}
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
