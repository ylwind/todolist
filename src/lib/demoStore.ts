import type {
  ActivityAction,
  AppUser,
  DailyLog,
  NewTodoInput,
  NewTodoListInput,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoStatus,
  TodoSubtask,
  UpdateTodoInput,
  UpdateTodoListInput,
  UpsertDailyLogInput,
} from '../types/todo';

const DEMO_USERS_KEY = 'clearlist_pro_demo_users';
const DEMO_SESSION_KEY = 'clearlist_pro_demo_session';
const DEMO_LISTS_KEY = 'clearlist_pro_demo_lists';
const DEMO_TODOS_KEY = 'clearlist_pro_demo_todos';
const DEMO_SUBTASKS_KEY = 'clearlist_pro_demo_subtasks';
const DEMO_COMMENTS_KEY = 'clearlist_pro_demo_comments';
const DEMO_LOGS_KEY = 'clearlist_pro_demo_logs';
const DEMO_DAILY_LOGS_KEY = 'clearlist_pro_demo_daily_logs';

interface StoredDemoUser {
  id: string;
  email: string;
  password: string;
  createdAt: string;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return formatDateISO(date);
}

function getIsoOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export function deriveDisplayName(email: string): string {
  const prefix = email.split('@')[0] ?? 'User';
  return prefix.slice(0, 24);
}

export function normalizeTodoProgress(
  patch: UpdateTodoInput,
  existing?: Pick<Todo, 'progress' | 'completed' | 'status' | 'completed_at'>
): {
  completed: boolean;
  status: TodoStatus;
  progress: number;
  completed_at: string | null;
} {
  let progress = patch.progress ?? existing?.progress ?? 0;
  let completed = patch.completed ?? existing?.completed ?? false;
  let status: TodoStatus = patch.status ?? existing?.status ?? 'todo';

  if (patch.completed !== undefined) {
    completed = patch.completed;
    progress = completed ? 100 : progress === 100 ? 0 : progress;
    status = completed ? 'done' : progress > 0 ? 'in_progress' : 'todo';
  } else if (patch.status !== undefined) {
    status = patch.status;
    if (status === 'done') {
      completed = true;
      progress = 100;
    } else if (status === 'todo') {
      completed = false;
      progress = 0;
    } else {
      completed = false;
      progress = progress === 0 || progress === 100 ? 40 : progress;
    }
  } else if (patch.progress !== undefined) {
    progress = Math.max(0, Math.min(100, Math.round(patch.progress)));
    completed = progress === 100;
    status = progress === 100 ? 'done' : progress > 0 ? 'in_progress' : 'todo';
  }

  const completed_at = completed
    ? patch.completed_at ?? existing?.completed_at ?? new Date().toISOString()
    : null;

  return { completed, status, progress, completed_at };
}

function seedDemoDataForUser(user: AppUser): void {
  const existingLists = readJson<TodoList[]>(DEMO_LISTS_KEY, []);
  if (existingLists.some((l) => l.owner_id === user.id)) return;

  const now = new Date().toISOString();
  const privateListId = createId();
  const publicListId = createId();
  const communityOwnerId = 'demo-community-alex';
  const communityListId = 'demo-community-list-1';

  const newLists: TodoList[] = [
    {
      id: privateListId,
      owner_id: user.id,
      owner_name: user.displayName,
      title: '个人核心待办',
      description: '仅自己可见的日常任务、排期与进度追踪',
      visibility: 'private',
      created_at: getIsoOffset(-14),
      updated_at: now,
    },
    {
      id: publicListId,
      owner_id: user.id,
      owner_name: user.displayName,
      title: '2026 学习与产品路线图',
      description: '公开分享清单：任何访问者都可以查看进度并在任务下留言讨论',
      visibility: 'public',
      created_at: getIsoOffset(-10),
      updated_at: now,
    },
  ];

  const hasCommunity = existingLists.some((l) => l.id === communityListId);
  if (!hasCommunity) {
    newLists.push({
      id: communityListId,
      owner_id: communityOwnerId,
      owner_name: 'alex_dev',
      title: '开源项目冲刺清单（公开示例）',
      description: '由其他成员公开分享的清单，你可以查看进度并直接发表评论',
      visibility: 'public',
      created_at: getIsoOffset(-20),
      updated_at: now,
    });
  }

  const todo1Id = createId();
  const todo2Id = createId();
  const todo3Id = createId();
  const todo4Id = createId();
  const todo5Id = createId();
  const communityTodo1 = 'demo-community-todo-1';
  const communityTodo2 = 'demo-community-todo-2';

  const newTodos: Todo[] = [
    {
      id: todo1Id,
      user_id: user.id,
      list_id: privateListId,
      title: '在 Supabase SQL Editor 运行新版 schema.sql',
      notes: '升级数据库表以支持公开/私有清单、子任务、评论系统与活动热力图',
      completed: false,
      status: 'in_progress',
      progress: 60,
      priority: 'high',
      due_date: getDateOffset(0),
      completed_at: null,
      created_at: getIsoOffset(-2),
      updated_at: now,
    },
    {
      id: todo2Id,
      user_id: user.id,
      list_id: privateListId,
      title: '整理本周工作复盘与下周排期',
      notes: '结合日历视图确认截止日期，避免高优先级任务堆积',
      completed: false,
      status: 'todo',
      progress: 0,
      priority: 'medium',
      due_date: getDateOffset(2),
      completed_at: null,
      created_at: getIsoOffset(-1),
      updated_at: now,
    },
    {
      id: todo3Id,
      user_id: user.id,
      list_id: privateListId,
      title: '完成账号登录与 RLS 数据隔离测试',
      notes: '验证私有清单仅自己可见，公开清单支持他人查看和评论',
      completed: true,
      status: 'done',
      progress: 100,
      priority: 'high',
      due_date: getDateOffset(-1),
      completed_at: getIsoOffset(-1),
      created_at: getIsoOffset(-4),
      updated_at: getIsoOffset(-1),
    },
    {
      id: todo4Id,
      user_id: user.id,
      list_id: publicListId,
      title: '完成 Supabase 全栈实战专栏',
      notes: '涵盖 Auth、Row Level Security、Realtime 订阅和 Edge Functions',
      completed: false,
      status: 'in_progress',
      progress: 50,
      priority: 'high',
      due_date: getDateOffset(5),
      completed_at: null,
      created_at: getIsoOffset(-6),
      updated_at: now,
    },
    {
      id: todo5Id,
      user_id: user.id,
      list_id: publicListId,
      title: '上线 GitHub Pages 自动化发布流程',
      notes: '通过 GitHub Actions 注入前端环境变量并自动构建部署',
      completed: true,
      status: 'done',
      progress: 100,
      priority: 'low',
      due_date: getDateOffset(-3),
      completed_at: getIsoOffset(-3),
      created_at: getIsoOffset(-7),
      updated_at: getIsoOffset(-3),
    },
  ];

  if (!hasCommunity) {
    newTodos.push(
      {
        id: communityTodo1,
        user_id: communityOwnerId,
        list_id: communityListId,
        title: '设计 v2.0 贡献热力图与效率统计面板',
        notes: '支持按日查看打卡强度、最长连击与近 14 天趋势',
        completed: false,
        status: 'in_progress',
        progress: 75,
        priority: 'high',
        due_date: getDateOffset(1),
        completed_at: null,
        created_at: getIsoOffset(-5),
        updated_at: now,
      },
      {
        id: communityTodo2,
        user_id: communityOwnerId,
        list_id: communityListId,
        title: '发布公开清单只读权限与评论规范',
        notes: '欢迎在评论区提出你的建议！',
        completed: true,
        status: 'done',
        progress: 100,
        priority: 'medium',
        due_date: getDateOffset(-2),
        completed_at: getIsoOffset(-2),
        created_at: getIsoOffset(-9),
        updated_at: getIsoOffset(-2),
      }
    );
  }

  const newSubtasks: TodoSubtask[] = [
    {
      id: createId(),
      todo_id: todo1Id,
      user_id: user.id,
      title: '复制 supabase/schema.sql 脚本',
      completed: true,
      position: 0,
      created_at: getIsoOffset(-2),
    },
    {
      id: createId(),
      todo_id: todo1Id,
      user_id: user.id,
      title: '在 SQL Editor 执行建表与 RLS 策略',
      completed: true,
      position: 1,
      created_at: getIsoOffset(-2),
    },
    {
      id: createId(),
      todo_id: todo1Id,
      user_id: user.id,
      title: '验证公开清单分享链接与评论功能',
      completed: false,
      position: 2,
      created_at: getIsoOffset(-1),
    },
    {
      id: createId(),
      todo_id: todo4Id,
      user_id: user.id,
      title: '掌握 PostgreSQL Row Level Security 策略写法',
      completed: true,
      position: 0,
      created_at: getIsoOffset(-5),
    },
    {
      id: createId(),
      todo_id: todo4Id,
      user_id: user.id,
      title: '实现 Realtime 多端实时数据同步',
      completed: false,
      position: 1,
      created_at: getIsoOffset(-4),
    },
  ];

  const newComments: TodoComment[] = [
    {
      id: createId(),
      todo_id: todo1Id,
      user_id: user.id,
      author_name: user.displayName,
      content: '脚本已经兼容旧版 todos 表，直接重复运行也不会报错。',
      created_at: getIsoOffset(-1),
    },
    {
      id: createId(),
      todo_id: todo4Id,
      user_id: communityOwnerId,
      author_name: 'alex_dev',
      content: '这份公开学习路线图很清晰，期待 Realtime 部分的实战笔记！',
      created_at: getIsoOffset(-2),
    },
  ];

  if (!hasCommunity) {
    newComments.push({
      id: createId(),
      todo_id: communityTodo1,
      user_id: communityOwnerId,
      author_name: 'alex_dev',
      content: '目前热力图配色已定稿为森林绿 5 阶渐变，大家可以在这里留言提建议。',
      created_at: getIsoOffset(-1),
    });
  }

  // Seed realistic past-90-day activity logs so the Git heatmap is immediately rich & inspectable
  const seededLogs: TodoActivityLog[] = [];
  const pattern = [0, 1, 2, 0, 3, 4, 1, 2, 0, 1, 3, 2, 0, 1, 4, 2, 1, 0, 2, 3, 1];
  for (let dayOffset = -85; dayOffset <= 0; dayOffset++) {
    const count =
      dayOffset >= -5
        ? ((Math.abs(dayOffset) % 3) + 1)
        : pattern[Math.abs(dayOffset) % pattern.length];
    const dateStr = getDateOffset(dayOffset);
    for (let i = 0; i < count; i++) {
      seededLogs.push({
        id: createId(),
        user_id: user.id,
        todo_id: todo3Id,
        action: i === 0 ? 'completed' : 'progressed',
        weight: i === 0 ? 2 : 1,
        activity_date: dateStr,
        created_at: getIsoOffset(dayOffset),
      });
    }
  }

  writeJson(DEMO_LISTS_KEY, [...newLists, ...existingLists]);
  writeJson(DEMO_TODOS_KEY, [...newTodos, ...readJson<Todo[]>(DEMO_TODOS_KEY, [])]);
  writeJson(DEMO_SUBTASKS_KEY, [
    ...newSubtasks,
    ...readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []),
  ]);
  writeJson(DEMO_COMMENTS_KEY, [
    ...newComments,
    ...readJson<TodoComment[]>(DEMO_COMMENTS_KEY, []),
  ]);
  writeJson(DEMO_LOGS_KEY, [
    ...seededLogs,
    ...readJson<TodoActivityLog[]>(DEMO_LOGS_KEY, []),
  ]);
}

function appendDemoLog(
  userId: string,
  todoId: string | null,
  action: ActivityAction,
  weight = 1
): TodoActivityLog {
  const log: TodoActivityLog = {
    id: createId(),
    user_id: userId,
    todo_id: todoId,
    action,
    weight,
    activity_date: formatDateISO(new Date()),
    created_at: new Date().toISOString(),
  };
  const logs = readJson<TodoActivityLog[]>(DEMO_LOGS_KEY, []);
  writeJson(DEMO_LOGS_KEY, [log, ...logs]);
  return log;
}

export const demoStore = {
  getSession(): AppUser | null {
    return readJson<AppUser | null>(DEMO_SESSION_KEY, null);
  },

  signUp(email: string, password: string): AppUser {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      throw new Error('请输入有效的邮箱地址');
    }
    if (password.length < 6) {
      throw new Error('密码长度至少为 6 位');
    }

    const users = readJson<StoredDemoUser[]>(DEMO_USERS_KEY, []);
    if (users.some((u) => u.email === normalized)) {
      throw new Error('该邮箱已注册，请直接登录');
    }

    const created: StoredDemoUser = {
      id: createId(),
      email: normalized,
      password,
      createdAt: new Date().toISOString(),
    };
    writeJson(DEMO_USERS_KEY, [...users, created]);

    const user: AppUser = {
      id: created.id,
      email: created.email,
      displayName: deriveDisplayName(created.email),
      createdAt: created.createdAt,
    };
    writeJson(DEMO_SESSION_KEY, user);
    seedDemoDataForUser(user);
    return user;
  },

  signIn(email: string, password: string): AppUser {
    const normalized = email.trim().toLowerCase();
    const users = readJson<StoredDemoUser[]>(DEMO_USERS_KEY, []);
    const found = users.find((u) => u.email === normalized);

    if (!found || found.password !== password) {
      throw new Error('邮箱或密码不正确（演示模式可先注册或点击一键体验）');
    }

    const user: AppUser = {
      id: found.id,
      email: found.email,
      displayName: deriveDisplayName(found.email),
      createdAt: found.createdAt,
    };
    writeJson(DEMO_SESSION_KEY, user);
    seedDemoDataForUser(user);
    return user;
  },

  signInQuickDemo(): AppUser {
    const demoEmail = 'demo@clearlist.app';
    const users = readJson<StoredDemoUser[]>(DEMO_USERS_KEY, []);
    let found = users.find((u) => u.email === demoEmail);

    if (!found) {
      found = {
        id: 'demo-user-default',
        email: demoEmail,
        password: 'demo-password',
        createdAt: new Date().toISOString(),
      };
      writeJson(DEMO_USERS_KEY, [...users, found]);
    }

    const user: AppUser = {
      id: found.id,
      email: found.email,
      displayName: deriveDisplayName(found.email),
      createdAt: found.createdAt,
    };
    writeJson(DEMO_SESSION_KEY, user);
    seedDemoDataForUser(user);
    return user;
  },

  signOut(): void {
    window.localStorage.removeItem(DEMO_SESSION_KEY);
  },

  // Lists
  listUserLists(userId: string): TodoList[] {
    return readJson<TodoList[]>(DEMO_LISTS_KEY, [])
      .filter((l) => l.owner_id === userId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  },

  listPublicLists(): TodoList[] {
    return readJson<TodoList[]>(DEMO_LISTS_KEY, [])
      .filter((l) => l.visibility === 'public')
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  },

  getListById(listId: string): TodoList | null {
    return readJson<TodoList[]>(DEMO_LISTS_KEY, []).find((l) => l.id === listId) ?? null;
  },

  createList(user: AppUser, input: NewTodoListInput): TodoList {
    const now = new Date().toISOString();
    const created: TodoList = {
      id: createId(),
      owner_id: user.id,
      owner_name: user.displayName,
      title: input.title.trim(),
      description: (input.description ?? '').trim(),
      visibility: input.visibility,
      created_at: now,
      updated_at: now,
    };
    const all = readJson<TodoList[]>(DEMO_LISTS_KEY, []);
    writeJson(DEMO_LISTS_KEY, [...all, created]);
    return created;
  },

  updateList(userId: string, listId: string, patch: UpdateTodoListInput): TodoList {
    const all = readJson<TodoList[]>(DEMO_LISTS_KEY, []);
    let updated: TodoList | null = null;
    const next = all.map((l) => {
      if (l.id === listId && l.owner_id === userId) {
        updated = {
          ...l,
          ...patch,
          title: patch.title !== undefined ? patch.title.trim() : l.title,
          description:
            patch.description !== undefined ? patch.description.trim() : l.description,
          updated_at: new Date().toISOString(),
        };
        return updated;
      }
      return l;
    });
    if (!updated) throw new Error('未找到对应的清单');
    writeJson(DEMO_LISTS_KEY, next);
    return updated;
  },

  deleteList(userId: string, listId: string): void {
    const lists = readJson<TodoList[]>(DEMO_LISTS_KEY, []);
    writeJson(
      DEMO_LISTS_KEY,
      lists.filter((l) => !(l.id === listId && l.owner_id === userId))
    );
    const todos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(
      DEMO_TODOS_KEY,
      todos.filter((t) => !(t.list_id === listId && t.user_id === userId))
    );
  },

  // Todos
  listTodosByUser(userId: string): Todo[] {
    return readJson<Todo[]>(DEMO_TODOS_KEY, [])
      .filter((t) => t.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  listTodosByList(listId: string): Todo[] {
    return readJson<Todo[]>(DEMO_TODOS_KEY, [])
      .filter((t) => t.list_id === listId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  createTodo(userId: string, input: NewTodoInput): Todo {
    const now = new Date().toISOString();
    const initialProgress = Math.max(0, Math.min(100, Math.round(input.progress ?? 0)));
    const todo: Todo = {
      id: createId(),
      user_id: userId,
      list_id: input.list_id,
      title: input.title.trim(),
      notes: (input.notes ?? '').trim(),
      completed: initialProgress === 100,
      status:
        initialProgress === 100
          ? 'done'
          : initialProgress > 0
            ? 'in_progress'
            : 'todo',
      progress: initialProgress,
      priority: input.priority ?? 'medium',
      due_date: input.due_date || null,
      completed_at: initialProgress === 100 ? now : null,
      created_at: now,
      updated_at: now,
    };
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(DEMO_TODOS_KEY, [todo, ...allTodos]);
    appendDemoLog(userId, todo.id, 'created', 1);
    return todo;
  },

  updateTodo(userId: string, id: string, patch: UpdateTodoInput): Todo {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    let updated: Todo | null = null;
    let wasCompleted = false;
    let prevProgress = 0;

    const next = allTodos.map((item) => {
      if (item.id === id && item.user_id === userId) {
        wasCompleted = item.completed;
        prevProgress = item.progress;
        const normalized = normalizeTodoProgress(patch, item);
        updated = {
          ...item,
          ...patch,
          ...normalized,
          title: patch.title !== undefined ? patch.title.trim() : item.title,
          notes: patch.notes !== undefined ? patch.notes.trim() : item.notes,
          updated_at: new Date().toISOString(),
        };
        return updated;
      }
      return item;
    });
    if (!updated) {
      throw new Error('未找到对应的待办事项');
    }
    writeJson(DEMO_TODOS_KEY, next);
    const savedTodo = updated as Todo;
    if (!wasCompleted && savedTodo.completed) {
      appendDemoLog(userId, id, 'completed', 2);
    } else if (savedTodo.progress > prevProgress) {
      appendDemoLog(userId, id, 'progressed', 1);
    }
    return savedTodo;
  },

  deleteTodo(userId: string, id: string): void {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(
      DEMO_TODOS_KEY,
      allTodos.filter((item) => !(item.id === id && item.user_id === userId))
    );
  },

  clearCompleted(userId: string, listId?: string | null): void {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(
      DEMO_TODOS_KEY,
      allTodos.filter((item) => {
        if (item.user_id !== userId || !item.completed) return true;
        if (listId && item.list_id !== listId) return true;
        return false;
      })
    );
  },

  // Subtasks
  listSubtasks(todoIds: string[]): TodoSubtask[] {
    const idSet = new Set(todoIds);
    return readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, [])
      .filter((s) => idSet.has(s.todo_id))
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  },

  createSubtask(userId: string, todoId: string, title: string): TodoSubtask {
    const all = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    const position = all.filter((s) => s.todo_id === todoId).length;
    const created: TodoSubtask = {
      id: createId(),
      todo_id: todoId,
      user_id: userId,
      title: title.trim(),
      completed: false,
      position,
      created_at: new Date().toISOString(),
    };
    writeJson(DEMO_SUBTASKS_KEY, [...all, created]);
    return created;
  },

  toggleSubtask(userId: string, subtaskId: string, completed: boolean): TodoSubtask {
    const all = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    let updated: TodoSubtask | null = null;
    const next = all.map((s) => {
      if (s.id === subtaskId && s.user_id === userId) {
        updated = { ...s, completed };
        return updated;
      }
      return s;
    });
    if (!updated) throw new Error('未找到对应的子任务');
    writeJson(DEMO_SUBTASKS_KEY, next);
    return updated;
  },

  deleteSubtask(userId: string, subtaskId: string): void {
    const all = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    writeJson(
      DEMO_SUBTASKS_KEY,
      all.filter((s) => !(s.id === subtaskId && s.user_id === userId))
    );
  },

  // Comments
  listComments(todoIds: string[]): TodoComment[] {
    const idSet = new Set(todoIds);
    return readJson<TodoComment[]>(DEMO_COMMENTS_KEY, [])
      .filter((c) => idSet.has(c.todo_id))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  },

  createComment(user: AppUser, todoId: string, content: string): TodoComment {
    const created: TodoComment = {
      id: createId(),
      todo_id: todoId,
      user_id: user.id,
      author_name: user.displayName,
      content: content.trim(),
      created_at: new Date().toISOString(),
    };
    const all = readJson<TodoComment[]>(DEMO_COMMENTS_KEY, []);
    writeJson(DEMO_COMMENTS_KEY, [...all, created]);
    appendDemoLog(user.id, todoId, 'commented', 1);
    return created;
  },

  deleteComment(commentId: string): void {
    const all = readJson<TodoComment[]>(DEMO_COMMENTS_KEY, []);
    writeJson(
      DEMO_COMMENTS_KEY,
      all.filter((c) => c.id !== commentId)
    );
  },

  // Activity Logs
  listActivityLogs(userId: string): TodoActivityLog[] {
    return readJson<TodoActivityLog[]>(DEMO_LOGS_KEY, []).filter(
      (log) => log.user_id === userId
    );
  },

  // Daily Progress / Daily Reports (Markdown)
  listDailyLogs(user: AppUser): DailyLog[] {
    const all = readJson<DailyLog[]>(DEMO_DAILY_LOGS_KEY, []);
    const mine = all.filter((item) => item.user_id === user.id);
    if (mine.length === 0) {
      const todayStr = getDateOffset(0);
      const yesterdayStr = getDateOffset(-1);
      const seeded: DailyLog[] = [
        {
          id: createId(),
          user_id: user.id,
          author_name: user.displayName,
          log_date: todayStr,
          title: '完成 Clearlist Pro 升级与每日进展模块联调',
          mood: 'focused',
          visibility: 'private',
          content: [
            '## ✅ 今日核心进展',
            '- [x] 完成公开 / 私有待办清单权限与 RLS 策略配置',
            '- [x] 上线 **Git 风格贡献热力图** 与月历排期视图',
            '- [ ] 在 Supabase SQL Editor 执行新版 `supabase/schema.sql`',
            '',
            '## 📊 关键指标',
            '| 模块 | 状态 | 说明 |',
            '| --- | --- | --- |',
            '| 账号登录 & RLS | 已上线 | 邮箱注册登录与数据隔离 |',
            '| 进度追踪 & 评论 | 已上线 | 子任务自动联动进度百分比 |',
            '| 每日进展日报 | 开发中 | 支持 GFM Markdown 分屏预览 |',
            '',
            '## 💡 复盘与明日计划',
            '> 保持每天花 3 分钟用日报复盘，结合热力图观察长期节奏。',
            '',
            '```ts',
            '// 支持代码块高亮与一键复制 Markdown 发给团队',
            'const streak = "持续推进，每天一点进展";',
            '```',
          ].join('\n'),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: createId(),
          user_id: user.id,
          author_name: user.displayName,
          log_date: yesterdayStr,
          title: '搭建 Supabase 后端与 GitHub Pages 自动化部署',
          mood: 'great',
          visibility: 'public',
          content: [
            '## ✅ 已完成',
            '- [x] 配置 `VITE_SUPABASE_URL` 与 `VITE_SUPABASE_ANON_KEY` 仓库变量',
            '- [x] 打通 GitHub Actions 自动构建部署至 GitHub Pages',
            '',
            '## 📌 明日待办',
            '- 补充任务评论与子任务进度联动',
            '- 验证多端 Realtime 实时同步效果',
          ].join('\n'),
          created_at: getIsoOffset(-1),
          updated_at: getIsoOffset(-1),
        },
      ];
      writeJson(DEMO_DAILY_LOGS_KEY, [...seeded, ...all]);
      return seeded;
    }

    return mine.sort((a, b) => b.log_date.localeCompare(a.log_date));
  },

  upsertDailyLog(user: AppUser, input: UpsertDailyLogInput): DailyLog {
    const all = readJson<DailyLog[]>(DEMO_DAILY_LOGS_KEY, []);
    const now = new Date().toISOString();
    const existing = all.find(
      (item) => item.user_id === user.id && item.log_date === input.log_date
    );

    if (existing) {
      const updated: DailyLog = {
        ...existing,
        title: input.title.trim(),
        content: input.content,
        mood: input.mood,
        visibility: input.visibility,
        updated_at: now,
      };
      writeJson(
        DEMO_DAILY_LOGS_KEY,
        all.map((item) => (item.id === existing.id ? updated : item))
      );
      return updated;
    }

    const created: DailyLog = {
      id: createId(),
      user_id: user.id,
      author_name: user.displayName,
      log_date: input.log_date,
      title: input.title.trim(),
      content: input.content,
      mood: input.mood,
      visibility: input.visibility,
      created_at: now,
      updated_at: now,
    };
    writeJson(DEMO_DAILY_LOGS_KEY, [created, ...all]);
    appendDemoLog(user.id, null, 'progressed', 2);
    return created;
  },

  deleteDailyLog(userId: string, logId: string): void {
    const all = readJson<DailyLog[]>(DEMO_DAILY_LOGS_KEY, []);
    writeJson(
      DEMO_DAILY_LOGS_KEY,
      all.filter((item) => !(item.id === logId && item.user_id === userId))
    );
  },
};

