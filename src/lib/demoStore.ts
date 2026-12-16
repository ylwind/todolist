import type { AppUser, NewTodoInput, Todo, UpdateTodoInput } from '../types/todo';

const DEMO_USERS_KEY = 'clearlist_demo_users';
const DEMO_SESSION_KEY = 'clearlist_demo_session';
const DEMO_TODOS_KEY = 'clearlist_demo_todos';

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

function getTodayOffset(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seedDemoTodos(userId: string): Todo[] {
  const now = new Date().toISOString();
  return [
    {
      id: createId(),
      user_id: userId,
      title: '在 Supabase SQL Editor 中运行 supabase/schema.sql',
      notes: '创建 todos 表并启用 Row Level Security 行级安全策略',
      completed: false,
      priority: 'high',
      due_date: getTodayOffset(0),
      created_at: now,
      updated_at: now,
    },
    {
      id: createId(),
      user_id: userId,
      title: '配置 .env 中的 Supabase Project URL 与 Anon Key',
      notes: '也可以直接在登录页点击“配置 Supabase”即时连接',
      completed: false,
      priority: 'medium',
      due_date: getTodayOffset(1),
      created_at: now,
      updated_at: now,
    },
    {
      id: createId(),
      user_id: userId,
      title: '体验新建、编辑、筛选与完成待办任务',
      notes: '双击任务标题或点击右侧编辑按钮即可修改详情与优先级',
      completed: true,
      priority: 'low',
      due_date: null,
      created_at: now,
      updated_at: now,
    },
  ];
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
      createdAt: created.createdAt,
    };
    writeJson(DEMO_SESSION_KEY, user);

    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(DEMO_TODOS_KEY, [...seedDemoTodos(user.id), ...allTodos]);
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
      createdAt: found.createdAt,
    };
    writeJson(DEMO_SESSION_KEY, user);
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
      const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
      if (!allTodos.some((t) => t.user_id === found!.id)) {
        writeJson(DEMO_TODOS_KEY, [...seedDemoTodos(found.id), ...allTodos]);
      }
    }

    const user: AppUser = {
      id: found.id,
      email: found.email,
      createdAt: found.createdAt,
    };
    writeJson(DEMO_SESSION_KEY, user);
    return user;
  },

  signOut(): void {
    window.localStorage.removeItem(DEMO_SESSION_KEY);
  },

  listTodos(userId: string): Todo[] {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    return allTodos
      .filter((t) => t.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  createTodo(userId: string, input: NewTodoInput): Todo {
    const now = new Date().toISOString();
    const todo: Todo = {
      id: createId(),
      user_id: userId,
      title: input.title.trim(),
      notes: (input.notes ?? '').trim(),
      completed: false,
      priority: input.priority ?? 'medium',
      due_date: input.due_date || null,
      created_at: now,
      updated_at: now,
    };
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(DEMO_TODOS_KEY, [todo, ...allTodos]);
    return todo;
  },

  updateTodo(userId: string, id: string, patch: UpdateTodoInput): Todo {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    let updated: Todo | null = null;
    const next = allTodos.map((item) => {
      if (item.id === id && item.user_id === userId) {
        updated = {
          ...item,
          ...patch,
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
    return updated;
  },

  deleteTodo(userId: string, id: string): void {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(
      DEMO_TODOS_KEY,
      allTodos.filter((item) => !(item.id === id && item.user_id === userId))
    );
  },

  clearCompleted(userId: string): void {
    const allTodos = readJson<Todo[]>(DEMO_TODOS_KEY, []);
    writeJson(
      DEMO_TODOS_KEY,
      allTodos.filter((item) => !(item.user_id === userId && item.completed))
    );
  },
};
