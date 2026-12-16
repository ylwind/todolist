import type { User } from '@supabase/supabase-js';
import type {
  ActivityAction,
  AppMode,
  AppUser,
  DailyLog,
  NewSubtaskInput,
  NewTodoInput,
  NewTodoListInput,
  Todo,
  TodoActivityLog,
  TodoComment,
  TodoList,
  TodoSubtask,
  UpdateSubtaskInput,
  UpdateTodoInput,
  UpdateTodoListInput,
  UpsertDailyLogInput,
} from '../types/todo';
import {
  demoStore,
  deriveDisplayName,
  formatDateISO,
  normalizeTodoProgress,
} from './demoStore';
import { getSupabaseClient } from './supabase';

export function mapSupabaseUser(user: User | null): AppUser | null {
  if (!user) return null;
  const email = user.email ?? 'user@supabase';
  return {
    id: user.id,
    email,
    displayName: deriveDisplayName(email),
    createdAt: user.created_at,
  };
}

export function formatAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return '邮箱或密码错误，请检查后重试';
  }
  if (lower.includes('email not confirmed')) {
    return '该邮箱尚未验证，请先前往邮箱点击确认链接';
  }
  if (lower.includes('user already registered')) {
    return '该邮箱已注册，请直接登录';
  }
  if (lower.includes('password should be at least')) {
    return '密码长度至少需要 6 位字符';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return '请求过于频繁，请稍后再试';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return '无法连接到 Supabase，请检查 Project URL 与网络连接';
  }
  if (
    lower.includes('does not exist') ||
    lower.includes('could not find the table') ||
    lower.includes('schema cache')
  ) {
    return '数据库表尚未升级，请在 Supabase SQL Editor 中运行最新版 supabase/schema.sql';
  }
  return message;
}

export interface SignUpResult {
  user: AppUser | null;
  needsEmailConfirmation: boolean;
}

export async function signInWithEmail(
  mode: AppMode,
  email: string,
  password: string
): Promise<AppUser> {
  if (mode === 'demo') {
    return demoStore.signIn(email, password);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('请先配置 Supabase Project URL 和 Anon Key');
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    throw new Error(formatAuthError(error.message));
  }

  const user = mapSupabaseUser(data.user);
  if (!user) {
    throw new Error('登录失败，未获取到用户信息');
  }
  return user;
}

export async function signUpWithEmail(
  mode: AppMode,
  email: string,
  password: string
): Promise<SignUpResult> {
  if (mode === 'demo') {
    const user = demoStore.signUp(email, password);
    return { user, needsEmailConfirmation: false };
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('请先配置 Supabase Project URL 和 Anon Key');
  }

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
    },
  });

  if (error) {
    throw new Error(formatAuthError(error.message));
  }

  const user = mapSupabaseUser(data.user);
  const needsEmailConfirmation = Boolean(data.user && !data.session);
  return { user, needsEmailConfirmation };
}

export async function signOutUser(mode: AppMode): Promise<void> {
  if (mode === 'demo') {
    demoStore.signOut();
    return;
  }

  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client.auth.signOut();
  if (error) {
    throw new Error(formatAuthError(error.message));
  }
}

// ============================================================================
// Todo Lists (Public & Private)
// ============================================================================

export async function fetchUserLists(mode: AppMode, user: AppUser): Promise<TodoList[]> {
  if (mode === 'demo') {
    const existing = demoStore.listUserLists(user.id);
    if (existing.length > 0) return existing;
    const created = demoStore.createList(user, {
      title: '个人待办',
      description: '默认私有清单',
      visibility: 'private',
    });
    return [created];
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todo_lists')
    .select('*')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true });

  if (error) throw new Error(formatAuthError(error.message));

  const lists = (data ?? []) as TodoList[];
  if (lists.length > 0) {
    // Attach any legacy todos without list_id to the user's first list
    await client
      .from('todos')
      .update({ list_id: lists[0].id })
      .eq('user_id', user.id)
      .is('list_id', null);
    return lists;
  }

  // Bootstrap a default private list for new users
  const defaultList = await createTodoList(mode, user, {
    title: '个人待办',
    description: '默认私有清单，仅自己可见',
    visibility: 'private',
  });

  await client
    .from('todos')
    .update({ list_id: defaultList.id })
    .eq('user_id', user.id)
    .is('list_id', null);

  return [defaultList];
}

export async function fetchPublicLists(mode: AppMode): Promise<TodoList[]> {
  if (mode === 'demo') {
    return demoStore.listPublicLists();
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todo_lists')
    .select('*')
    .eq('visibility', 'public')
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) throw new Error(formatAuthError(error.message));
  return (data ?? []) as TodoList[];
}

export async function fetchListById(mode: AppMode, listId: string): Promise<TodoList | null> {
  if (mode === 'demo') {
    return demoStore.getListById(listId);
  }

  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from('todo_lists')
    .select('*')
    .eq('id', listId)
    .maybeSingle();

  if (error) throw new Error(formatAuthError(error.message));
  return (data as TodoList | null) ?? null;
}

export async function createTodoList(
  mode: AppMode,
  user: AppUser,
  input: NewTodoListInput
): Promise<TodoList> {
  if (mode === 'demo') {
    return demoStore.createList(user, input);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todo_lists')
    .insert({
      owner_id: user.id,
      owner_name: user.displayName,
      title: input.title.trim(),
      description: (input.description ?? '').trim(),
      visibility: input.visibility,
    })
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  return data as TodoList;
}

export async function updateTodoList(
  mode: AppMode,
  userId: string,
  listId: string,
  patch: UpdateTodoListInput
): Promise<TodoList> {
  if (mode === 'demo') {
    return demoStore.updateList(userId, listId, patch);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const payload: UpdateTodoListInput = {};
  if (patch.title !== undefined) payload.title = patch.title.trim();
  if (patch.description !== undefined) payload.description = patch.description.trim();
  if (patch.visibility !== undefined) payload.visibility = patch.visibility;

  const { data, error } = await client
    .from('todo_lists')
    .update(payload)
    .eq('id', listId)
    .eq('owner_id', userId)
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  return data as TodoList;
}

export async function deleteTodoList(
  mode: AppMode,
  userId: string,
  listId: string
): Promise<void> {
  if (mode === 'demo') {
    demoStore.deleteList(userId, listId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { error } = await client
    .from('todo_lists')
    .delete()
    .eq('id', listId)
    .eq('owner_id', userId);

  if (error) throw new Error(formatAuthError(error.message));
}

// ============================================================================
// Todos
// ============================================================================

function normalizeTodoRow(row: Partial<Todo> & { id: string; user_id: string; title: string }): Todo {
  const completed = Boolean(row.completed);
  const progress =
    typeof row.progress === 'number' ? row.progress : completed ? 100 : 0;
  const status =
    row.status ?? (completed || progress === 100 ? 'done' : progress > 0 ? 'in_progress' : 'todo');
  const isMine = row.is_mine !== undefined ? Boolean(row.is_mine) : true;
  return {
    id: row.id,
    user_id: row.user_id,
    list_id: row.list_id ?? null,
    title: row.title,
    notes: row.notes ?? '',
    completed,
    status,
    progress,
    priority: row.priority ?? 'medium',
    start_date: row.start_date ?? null,
    due_date: row.due_date ?? null,
    is_mine: isMine,
    assignee_name: isMine ? '' : (row.assignee_name ?? ''),
    completed_at: row.completed_at ?? (completed ? row.updated_at ?? row.created_at ?? null : null),
    created_at: row.created_at ?? new Date().toISOString(),
    updated_at: row.updated_at ?? new Date().toISOString(),
  };
}

function normalizeSubtaskRow(
  row: Partial<TodoSubtask> & { id: string; todo_id: string; user_id: string; title: string }
): TodoSubtask {
  const completed = Boolean(row.completed);
  const progress =
    typeof row.progress === 'number' ? row.progress : completed ? 100 : 0;
  const status =
    row.status ?? (completed || progress === 100 ? 'done' : progress > 0 ? 'in_progress' : 'todo');
  const isMine = row.is_mine !== undefined ? Boolean(row.is_mine) : true;
  return {
    id: row.id,
    todo_id: row.todo_id,
    user_id: row.user_id,
    title: row.title,
    notes: row.notes ?? '',
    completed,
    status,
    progress,
    priority: row.priority ?? 'medium',
    start_date: row.start_date ?? null,
    due_date: row.due_date ?? null,
    is_mine: isMine,
    assignee_name: isMine ? '' : (row.assignee_name ?? ''),
    depends_on_ids: Array.isArray(row.depends_on_ids) ? row.depends_on_ids : [],
    completed_at: row.completed_at ?? (completed ? row.updated_at ?? row.created_at ?? null : null),
    position: typeof row.position === 'number' ? row.position : 0,
    created_at: row.created_at ?? new Date().toISOString(),
    updated_at: row.updated_at ?? row.created_at ?? new Date().toISOString(),
  };
}

export async function fetchUserTodos(mode: AppMode, userId: string): Promise<Todo[]> {
  if (mode === 'demo') {
    return demoStore.listTodosByUser(userId).map(normalizeTodoRow);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(formatAuthError(error.message));
  return ((data ?? []) as Todo[]).map(normalizeTodoRow);
}

export async function fetchTodosByList(mode: AppMode, listId: string): Promise<Todo[]> {
  if (mode === 'demo') {
    return demoStore.listTodosByList(listId).map(normalizeTodoRow);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todos')
    .select('*')
    .eq('list_id', listId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(formatAuthError(error.message));
  return ((data ?? []) as Todo[]).map(normalizeTodoRow);
}

async function logSupabaseActivity(
  userId: string,
  todoId: string | null,
  action: ActivityAction,
  weight = 1
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('todo_activity_logs').insert({
      user_id: userId,
      todo_id: todoId,
      action,
      weight,
      activity_date: formatDateISO(new Date()),
    });
  } catch {
    // Non-blocking activity log write
  }
}

export async function createTodo(
  mode: AppMode,
  userId: string,
  input: NewTodoInput
): Promise<Todo> {
  if (mode === 'demo') {
    return normalizeTodoRow(demoStore.createTodo(userId, input));
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const initialProgress = Math.max(0, Math.min(100, Math.round(input.progress ?? 0)));
  const isDone = initialProgress === 100;
  const isMine = input.is_mine !== undefined ? input.is_mine : true;

  const { data, error } = await client
    .from('todos')
    .insert({
      user_id: userId,
      list_id: input.list_id,
      title: input.title.trim(),
      notes: (input.notes ?? '').trim(),
      completed: isDone,
      status: isDone ? 'done' : initialProgress > 0 ? 'in_progress' : 'todo',
      progress: initialProgress,
      priority: input.priority ?? 'medium',
      start_date: input.start_date || null,
      due_date: input.due_date || null,
      is_mine: isMine,
      assignee_name: isMine ? '' : (input.assignee_name ?? '').trim(),
      completed_at: isDone ? new Date().toISOString() : null,
    })
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  const created = normalizeTodoRow(data as Todo);
  void logSupabaseActivity(userId, created.id, 'created', 1);
  return created;
}

export async function updateTodo(
  mode: AppMode,
  userId: string,
  id: string,
  patch: UpdateTodoInput,
  previous?: Todo
): Promise<Todo> {
  if (mode === 'demo') {
    return normalizeTodoRow(demoStore.updateTodo(userId, id, patch));
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const normalized = normalizeTodoProgress(patch, previous);
  const payload: Record<string, unknown> = {
    ...normalized,
  };
  if (patch.list_id !== undefined) payload.list_id = patch.list_id;
  if (patch.title !== undefined) payload.title = patch.title.trim();
  if (patch.notes !== undefined) payload.notes = patch.notes.trim();
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.start_date !== undefined) payload.start_date = patch.start_date || null;
  if (patch.due_date !== undefined) payload.due_date = patch.due_date || null;
  if (patch.is_mine !== undefined) {
    payload.is_mine = patch.is_mine;
    if (patch.is_mine) {
      payload.assignee_name = '';
    }
  }
  if (patch.assignee_name !== undefined && patch.is_mine !== true) {
    payload.assignee_name = patch.assignee_name.trim();
  }

  const { data, error } = await client
    .from('todos')
    .update(payload)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  const updated = normalizeTodoRow(data as Todo);

  if (!previous?.completed && updated.completed) {
    void logSupabaseActivity(userId, id, 'completed', 2);
  } else if (previous && updated.progress > previous.progress) {
    void logSupabaseActivity(userId, id, 'progressed', 1);
  }

  return updated;
}

export async function deleteTodo(mode: AppMode, userId: string, id: string): Promise<void> {
  if (mode === 'demo') {
    demoStore.deleteTodo(userId, id);
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { error } = await client
    .from('todos')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw new Error(formatAuthError(error.message));
}

export async function clearCompletedTodos(
  mode: AppMode,
  userId: string,
  listId?: string | null
): Promise<void> {
  if (mode === 'demo') {
    demoStore.clearCompleted(userId, listId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  let query = client.from('todos').delete().eq('user_id', userId).eq('completed', true);
  if (listId) {
    query = query.eq('list_id', listId);
  }
  const { error } = await query;
  if (error) throw new Error(formatAuthError(error.message));
}

// ============================================================================
// Subtasks (Aligned fields with parent Todo, max 1 level, with dependencies)
// ============================================================================

export async function fetchSubtasks(mode: AppMode, todoIds: string[]): Promise<TodoSubtask[]> {
  if (todoIds.length === 0) return [];
  if (mode === 'demo') {
    return demoStore.listSubtasks(todoIds).map(normalizeSubtaskRow);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todo_subtasks')
    .select('*')
    .in('todo_id', todoIds)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw new Error(formatAuthError(error.message));
  return ((data ?? []) as TodoSubtask[]).map(normalizeSubtaskRow);
}

export async function createSubtask(
  mode: AppMode,
  userId: string,
  todoId: string,
  input: NewSubtaskInput | string,
  position: number
): Promise<TodoSubtask> {
  const normalizedInput: NewSubtaskInput =
    typeof input === 'string' ? { title: input } : input;

  if (mode === 'demo') {
    return normalizeSubtaskRow(demoStore.createSubtask(userId, todoId, normalizedInput));
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const initialProgress = Math.max(0, Math.min(100, Math.round(normalizedInput.progress ?? 0)));
  const isDone = initialProgress === 100;
  const isMine = normalizedInput.is_mine !== undefined ? normalizedInput.is_mine : true;

  const { data, error } = await client
    .from('todo_subtasks')
    .insert({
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
      completed_at: isDone ? new Date().toISOString() : null,
      position,
    })
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  return normalizeSubtaskRow(data as TodoSubtask);
}

export async function updateSubtask(
  mode: AppMode,
  userId: string,
  subtaskId: string,
  patch: UpdateSubtaskInput,
  previous?: TodoSubtask
): Promise<TodoSubtask> {
  if (mode === 'demo') {
    return normalizeSubtaskRow(demoStore.updateSubtask(userId, subtaskId, patch));
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const normalized = normalizeTodoProgress(patch, previous);
  const payload: Record<string, unknown> = {
    ...normalized,
  };
  if (patch.title !== undefined) payload.title = patch.title.trim();
  if (patch.notes !== undefined) payload.notes = patch.notes.trim();
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.start_date !== undefined) payload.start_date = patch.start_date || null;
  if (patch.due_date !== undefined) payload.due_date = patch.due_date || null;
  if (patch.is_mine !== undefined) {
    payload.is_mine = patch.is_mine;
    if (patch.is_mine) {
      payload.assignee_name = '';
    }
  }
  if (patch.assignee_name !== undefined && patch.is_mine !== true) {
    payload.assignee_name = patch.assignee_name.trim();
  }
  if (patch.depends_on_ids !== undefined) {
    payload.depends_on_ids = patch.depends_on_ids;
  }
  if (patch.position !== undefined) {
    payload.position = patch.position;
  }

  const { data, error } = await client
    .from('todo_subtasks')
    .update(payload)
    .eq('id', subtaskId)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  return normalizeSubtaskRow(data as TodoSubtask);
}

export async function toggleSubtask(
  mode: AppMode,
  userId: string,
  subtaskId: string,
  completed: boolean,
  previous?: TodoSubtask
): Promise<TodoSubtask> {
  return updateSubtask(mode, userId, subtaskId, { completed }, previous);
}

export async function deleteSubtask(
  mode: AppMode,
  userId: string,
  subtaskId: string
): Promise<void> {
  if (mode === 'demo') {
    demoStore.deleteSubtask(userId, subtaskId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { error } = await client
    .from('todo_subtasks')
    .delete()
    .eq('id', subtaskId)
    .eq('user_id', userId);

  if (error) throw new Error(formatAuthError(error.message));
}

// ============================================================================
// Comments
// ============================================================================

export async function fetchComments(mode: AppMode, todoIds: string[]): Promise<TodoComment[]> {
  if (todoIds.length === 0) return [];
  if (mode === 'demo') {
    return demoStore.listComments(todoIds);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todo_comments')
    .select('*')
    .in('todo_id', todoIds)
    .order('created_at', { ascending: true });

  if (error) throw new Error(formatAuthError(error.message));
  return (data ?? []) as TodoComment[];
}

export async function createComment(
  mode: AppMode,
  user: AppUser,
  todoId: string,
  content: string
): Promise<TodoComment> {
  if (mode === 'demo') {
    return demoStore.createComment(user, todoId, content);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('todo_comments')
    .insert({
      todo_id: todoId,
      user_id: user.id,
      author_name: user.displayName,
      content: content.trim(),
    })
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  void logSupabaseActivity(user.id, todoId, 'commented', 1);
  return data as TodoComment;
}

export async function deleteComment(mode: AppMode, commentId: string): Promise<void> {
  if (mode === 'demo') {
    demoStore.deleteComment(commentId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { error } = await client.from('todo_comments').delete().eq('id', commentId);
  if (error) throw new Error(formatAuthError(error.message));
}

// ============================================================================
// Activity Logs (Git-style Heatmap)
// ============================================================================

export async function fetchActivityLogs(
  mode: AppMode,
  userId: string
): Promise<TodoActivityLog[]> {
  if (mode === 'demo') {
    return demoStore.listActivityLogs(userId);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const since = new Date();
  since.setDate(since.getDate() - 210);

  const { data, error } = await client
    .from('todo_activity_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('activity_date', formatDateISO(since))
    .order('created_at', { ascending: false })
    .limit(2000);

  if (error) {
    // Gracefully fallback if table hasn't been migrated yet
    return [];
  }
  return (data ?? []) as TodoActivityLog[];
}

// ============================================================================
// Daily Progress / Daily Reports (Markdown)
// ============================================================================

export async function fetchDailyLogs(mode: AppMode, user: AppUser): Promise<DailyLog[]> {
  if (mode === 'demo') {
    return demoStore.listDailyLogs(user);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('daily_logs')
    .select('*')
    .eq('user_id', user.id)
    .order('log_date', { ascending: false })
    .limit(365);

  if (error) {
    throw new Error(formatAuthError(error.message));
  }
  return (data ?? []) as DailyLog[];
}

export async function upsertDailyLog(
  mode: AppMode,
  user: AppUser,
  input: UpsertDailyLogInput
): Promise<DailyLog> {
  if (mode === 'demo') {
    return demoStore.upsertDailyLog(user, input);
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { data, error } = await client
    .from('daily_logs')
    .upsert(
      {
        user_id: user.id,
        author_name: user.displayName,
        log_date: input.log_date,
        title: input.title.trim(),
        content: input.content,
        mood: input.mood,
        visibility: input.visibility,
      },
      { onConflict: 'user_id,log_date' }
    )
    .select('*')
    .single();

  if (error) throw new Error(formatAuthError(error.message));
  void logSupabaseActivity(user.id, null, 'progressed', 2);
  return data as DailyLog;
}

export async function deleteDailyLog(
  mode: AppMode,
  userId: string,
  logId: string
): Promise<void> {
  if (mode === 'demo') {
    demoStore.deleteDailyLog(userId, logId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase 尚未配置');

  const { error } = await client
    .from('daily_logs')
    .delete()
    .eq('id', logId)
    .eq('user_id', userId);

  if (error) throw new Error(formatAuthError(error.message));
}
