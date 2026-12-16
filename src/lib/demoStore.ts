import type {
  ActivityAction,
  AppUser,
  DailyLog,
  NewSubtaskInput,
  NewTodoInput,
  NewTodoListInput,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoStatus,
  TodoSubtask,
  UpdateSubtaskInput,
  UpdateTodoInput,
  UpdateTodoListInput,
  UpsertDailyLogInput,
} from '../types/todo';

const DEMO_USERS_KEY = 'clearlist_v3_demo_users';
const DEMO_SESSION_KEY = 'clearlist_v3_demo_session';
const DEMO_LISTS_KEY = 'clearlist_v3_demo_lists';
const DEMO_TODOS_KEY = 'clearlist_v3_demo_todos';
const DEMO_SUBTASKS_KEY = 'clearlist_v3_demo_subtasks';
const DEMO_COMMENTS_KEY = 'clearlist_v3_demo_comments';
const DEMO_LOGS_KEY = 'clearlist_v3_demo_logs';
const DEMO_DAILY_LOGS_KEY = 'clearlist_v3_demo_daily_logs';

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
  const workListId = createId();
  const studyListId = createId();

  const newLists: TodoList[] = [
    {
      id: workListId,
      owner_id: user.id,
      owner_name: user.displayName,
      title: '工作推进',
      description: '日常核心工作、需求评审与里程碑追踪',
      visibility: 'private',
      created_at: getIsoOffset(-14),
      updated_at: now,
    },
    {
      id: studyListId,
      owner_id: user.id,
      owner_name: user.displayName,
      title: '学习与成长',
      description: '阅读计划、技术沉淀与个人成长清单',
      visibility: 'private',
      created_at: getIsoOffset(-10),
      updated_at: now,
    },
  ];

  const todo1Id = createId();
  const todo2Id = createId();
  const todo3Id = createId();
  const todo4Id = createId();
  const todo5Id = createId();
  const todo6Id = createId();

  const sub1Id = createId();
  const sub2Id = createId();
  const sub3Id = createId();
  const sub4Id = createId();
  const sub5Id = createId();

  const newTodos: Todo[] = [
    {
      id: todo1Id,
      user_id: user.id,
      list_id: workListId,
      title: '完成 Q4 产品需求评审文档',
      notes: '梳理核心用户反馈，补充排期风险评估与上线节点',
      completed: false,
      status: 'in_progress',
      progress: 65,
      priority: 'high',
      start_date: getDateOffset(-1),
      due_date: getDateOffset(1),
      is_mine: true,
      assignee_name: '',
      completed_at: null,
      created_at: getIsoOffset(-2),
      updated_at: now,
    },
    {
      id: todo2Id,
      user_id: user.id,
      list_id: workListId,
      title: '核对首页与日历交互细节',
      notes: '确认移动端响应与键盘快捷操作体验，对接设计同学联调走查',
      completed: false,
      status: 'todo',
      progress: 0,
      priority: 'medium',
      start_date: getDateOffset(0),
      due_date: getDateOffset(0),
      is_mine: false,
      assignee_name: '林小北（设计）',
      completed_at: null,
      created_at: getIsoOffset(-1),
      updated_at: now,
    },
    {
      id: todo6Id,
      user_id: user.id,
      list_id: workListId,
      title: '提交上周项目复盘纪要',
      notes: '整理遗留问题并同步下阶段行动项',
      completed: false,
      status: 'in_progress',
      progress: 40,
      priority: 'high',
      start_date: getDateOffset(-4),
      due_date: getDateOffset(-2),
      is_mine: true,
      assignee_name: '',
      completed_at: null,
      created_at: getIsoOffset(-4),
      updated_at: getIsoOffset(-1),
    },
    {
      id: todo3Id,
      user_id: user.id,
      list_id: workListId,
      title: '整理本周团队周会同步材料',
      notes: '汇总各模块完成率与下周重点目标',
      completed: true,
      status: 'done',
      progress: 100,
      priority: 'medium',
      start_date: getDateOffset(-1),
      due_date: getDateOffset(1),
      is_mine: true,
      assignee_name: '',
      completed_at: now,
      created_at: getIsoOffset(-3),
      updated_at: now,
    },
    {
      id: todo4Id,
      user_id: user.id,
      list_id: studyListId,
      title: '精读《深度工作》第三章并写笔记',
      notes: '提炼专注时间块方法应用到每日节奏中',
      completed: false,
      status: 'in_progress',
      progress: 50,
      priority: 'medium',
      start_date: getDateOffset(-2),
      due_date: getDateOffset(2),
      is_mine: true,
      assignee_name: '',
      completed_at: null,
      created_at: getIsoOffset(-5),
      updated_at: now,
    },
    {
      id: todo5Id,
      user_id: user.id,
      list_id: studyListId,
      title: '制定下月阅读与运动打卡计划',
      notes: '每周至少 3 次有氧运动 + 2 篇读书笔记',
      completed: true,
      status: 'done',
      progress: 100,
      priority: 'low',
      start_date: getDateOffset(-5),
      due_date: getDateOffset(-3),
      is_mine: true,
      assignee_name: '',
      completed_at: getIsoOffset(-3),
      created_at: getIsoOffset(-6),
      updated_at: getIsoOffset(-3),
    },
  ];

  const newSubtasks: TodoSubtask[] = [
    {
      id: sub1Id,
      todo_id: todo1Id,
      user_id: user.id,
      title: '整理核心场景与痛点清单',
      notes: '汇总近两周客户访谈与工单高频诉求',
      completed: true,
      status: 'done',
      progress: 100,
      priority: 'high',
      start_date: getDateOffset(-2),
      due_date: getDateOffset(-1),
      is_mine: true,
      assignee_name: '',
      depends_on_ids: [],
      completed_at: getIsoOffset(-1),
      position: 0,
      created_at: getIsoOffset(-2),
      updated_at: getIsoOffset(-1),
    },
    {
      id: sub2Id,
      todo_id: todo1Id,
      user_id: user.id,
      title: '绘制关键页面线框图',
      notes: '覆盖新建弹窗、统计工作台和归档弹窗',
      completed: false,
      status: 'in_progress',
      progress: 60,
      priority: 'medium',
      start_date: getDateOffset(-1),
      due_date: getDateOffset(0),
      is_mine: false,
      assignee_name: '林小北（设计）',
      depends_on_ids: [sub1Id],
      completed_at: null,
      position: 1,
      created_at: getIsoOffset(-2),
      updated_at: now,
    },
    {
      id: sub3Id,
      todo_id: todo1Id,
      user_id: user.id,
      title: '与开发确认接口排期与交付节点',
      notes: '需等线框图定稿后再冻结字段与工期',
      completed: false,
      status: 'todo',
      progress: 0,
      priority: 'high',
      start_date: getDateOffset(0),
      due_date: getDateOffset(1),
      is_mine: false,
      assignee_name: '陈明（后端）',
      depends_on_ids: [sub2Id],
      completed_at: null,
      position: 2,
      created_at: getIsoOffset(-1),
      updated_at: now,
    },
    {
      id: sub4Id,
      todo_id: todo4Id,
      user_id: user.id,
      title: '完成章节精读与划线',
      notes: '重点摘录“深度工作四准则”案例',
      completed: true,
      status: 'done',
      progress: 100,
      priority: 'medium',
      start_date: getDateOffset(-2),
      due_date: getDateOffset(-1),
      is_mine: true,
      assignee_name: '',
      depends_on_ids: [],
      completed_at: getIsoOffset(-1),
      position: 0,
      created_at: getIsoOffset(-4),
      updated_at: getIsoOffset(-1),
    },
    {
      id: sub5Id,
      todo_id: todo4Id,
      user_id: user.id,
      title: '在每日进展中整理实践心得',
      notes: '结合本周排期复盘落地效果',
      completed: false,
      status: 'todo',
      progress: 0,
      priority: 'low',
      start_date: getDateOffset(0),
      due_date: getDateOffset(2),
      is_mine: true,
      assignee_name: '',
      depends_on_ids: [sub4Id],
      completed_at: null,
      position: 1,
      created_at: getIsoOffset(-3),
      updated_at: now,
    },
  ];

  const newComments: TodoComment[] = [
    {
      id: createId(),
      todo_id: todo1Id,
      user_id: user.id,
      author_name: user.displayName,
      content: '第一版评审稿已整理完毕，下午 3 点同步确认细节。',
      created_at: getIsoOffset(-1),
    },
  ];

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
    const isMine = input.is_mine !== undefined ? input.is_mine : true;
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
      start_date: input.start_date || null,
      due_date: input.due_date || null,
      is_mine: isMine,
      assignee_name: isMine ? '' : (input.assignee_name ?? '').trim(),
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
        const nextIsMine = patch.is_mine !== undefined ? patch.is_mine : (item.is_mine ?? true);
        const nextAssignee = nextIsMine
          ? ''
          : patch.assignee_name !== undefined
            ? patch.assignee_name.trim()
            : (item.assignee_name ?? '');
        updated = {
          ...item,
          ...patch,
          ...normalized,
          title: patch.title !== undefined ? patch.title.trim() : item.title,
          notes: patch.notes !== undefined ? patch.notes.trim() : item.notes,
          start_date: patch.start_date !== undefined ? patch.start_date || null : (item.start_date ?? null),
          due_date: patch.due_date !== undefined ? patch.due_date || null : item.due_date,
          is_mine: nextIsMine,
          assignee_name: nextAssignee,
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
    const allSubtasks = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    writeJson(
      DEMO_SUBTASKS_KEY,
      allSubtasks.filter((s) => s.todo_id !== id)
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

  // Subtasks (Aligned with parent Todo fields, max 1 level, with dependencies)
  listSubtasks(todoIds: string[]): TodoSubtask[] {
    const idSet = new Set(todoIds);
    return readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, [])
      .filter((s) => idSet.has(s.todo_id))
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  },

  createSubtask(userId: string, todoId: string, input: NewSubtaskInput | string): TodoSubtask {
    const normalizedInput: NewSubtaskInput =
      typeof input === 'string' ? { title: input } : input;
    const all = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    const position = all.filter((s) => s.todo_id === todoId).length;
    const now = new Date().toISOString();
    const initialProgress = Math.max(0, Math.min(100, Math.round(normalizedInput.progress ?? 0)));
    const isDone = initialProgress === 100;
    const isMine = normalizedInput.is_mine !== undefined ? normalizedInput.is_mine : true;
    const created: TodoSubtask = {
      id: createId(),
      todo_id: todoId,
      user_id: userId,
      title: normalizedInput.title.trim(),
      notes: (normalizedInput.notes ?? '').trim(),
      completed: isDone,
      status: isDone ? 'done' : initialProgress > 0 ? 'in_progress' : 'todo',
      progress: initialProgress,
      priority: normalizedInput.priority ?? 'medium',
      start_date: normalizedInput.start_date || null,
      due_date: normalizedInput.due_date || null,
      is_mine: isMine,
      assignee_name: isMine ? '' : (normalizedInput.assignee_name ?? '').trim(),
      depends_on_ids: normalizedInput.depends_on_ids ?? [],
      completed_at: isDone ? now : null,
      position,
      created_at: now,
      updated_at: now,
    };
    writeJson(DEMO_SUBTASKS_KEY, [...all, created]);
    return created;
  },

  updateSubtask(userId: string, subtaskId: string, patch: UpdateSubtaskInput): TodoSubtask {
    const all = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    let updated: TodoSubtask | null = null;
    const next = all.map((s) => {
      if (s.id === subtaskId && s.user_id === userId) {
        const normalized = normalizeTodoProgress(patch, s);
        const nextIsMine = patch.is_mine !== undefined ? patch.is_mine : (s.is_mine ?? true);
        const nextAssignee = nextIsMine
          ? ''
          : patch.assignee_name !== undefined
            ? patch.assignee_name.trim()
            : (s.assignee_name ?? '');
        updated = {
          ...s,
          ...patch,
          ...normalized,
          title: patch.title !== undefined ? patch.title.trim() : s.title,
          notes: patch.notes !== undefined ? patch.notes.trim() : (s.notes ?? ''),
          priority: patch.priority ?? s.priority ?? 'medium',
          start_date:
            patch.start_date !== undefined ? patch.start_date || null : (s.start_date ?? null),
          due_date: patch.due_date !== undefined ? patch.due_date || null : (s.due_date ?? null),
          is_mine: nextIsMine,
          assignee_name: nextAssignee,
          depends_on_ids:
            patch.depends_on_ids !== undefined ? patch.depends_on_ids : (s.depends_on_ids ?? []),
          updated_at: new Date().toISOString(),
        };
        return updated;
      }
      return s;
    });
    if (!updated) throw new Error('未找到对应的子任务');
    writeJson(DEMO_SUBTASKS_KEY, next);
    return updated;
  },

  toggleSubtask(userId: string, subtaskId: string, completed: boolean): TodoSubtask {
    return this.updateSubtask(userId, subtaskId, { completed });
  },

  deleteSubtask(userId: string, subtaskId: string): void {
    const all = readJson<TodoSubtask[]>(DEMO_SUBTASKS_KEY, []);
    const remaining = all
      .filter((s) => !(s.id === subtaskId && s.user_id === userId))
      .map((s) =>
        (s.depends_on_ids ?? []).includes(subtaskId)
          ? {
              ...s,
              depends_on_ids: (s.depends_on_ids ?? []).filter((id) => id !== subtaskId),
            }
          : s
      );
    writeJson(DEMO_SUBTASKS_KEY, remaining);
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
          title: '推进 Q4 需求评审与本周重点交付',
          mood: 'focused',
          visibility: 'private',
          content: [
            '## ✅ 今日核心进展',
            '- [x] 整理本周团队周会同步材料并完成对齐',
            '- [x] 完成 Q4 需求评审初稿的关键线框图与风险点梳理',
            '- [ ] 下午与设计确认日历与首页交互细节',
            '',
            '## 📊 重点事项进度',
            '| 事项 | 当前进度 | 备注 |',
            '| --- | --- | --- |',
            '| Q4 产品需求评审文档 | 65% | 待确认最终交付节点 |',
            '| 团队周会同步材料 | 100% | 已同步完成 |',
            '| 深度工作阅读笔记 | 50% | 本周完成第三章总结 |',
            '',
            '## 💡 复盘与明日计划',
            '> 先处理逾期和今日高优事项，再推进长期清单，节奏明显更顺畅。',
          ].join('\n'),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: createId(),
          user_id: user.id,
          author_name: user.displayName,
          log_date: yesterdayStr,
          title: '梳理本周排期与学习计划',
          mood: 'great',
          visibility: 'private',
          content: [
            '## ✅ 已完成',
            '- [x] 拆分本周重点任务的里程碑子任务',
            '- [x] 制定下月阅读与运动打卡计划',
            '',
            '## 📌 明日重点',
            '- 完成需求评审文档主体内容',
            '- 清空历史逾期任务',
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

