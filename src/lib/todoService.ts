import type { User } from '@supabase/supabase-js';
import type { AppMode, AppUser, NewTodoInput, Todo, UpdateTodoInput } from '../types/todo';
import { demoStore } from './demoStore';
import { getSupabaseClient } from './supabase';

export function mapSupabaseUser(user: User | null): AppUser | null {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email ?? '未命名用户',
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
  if (lower.includes('relation "public.todos" does not exist') || lower.includes('could not find the table')) {
    return '数据库尚未初始化，请先在 Supabase SQL Editor 中运行 supabase/schema.sql';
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

export async function fetchTodos(mode: AppMode, userId: string): Promise<Todo[]> {
  if (mode === 'demo') {
    return demoStore.listTodos(userId);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase 尚未配置');
  }

  const { data, error } = await client
    .from('todos')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(formatAuthError(error.message));
  }

  return (data ?? []) as Todo[];
}

export async function createTodo(
  mode: AppMode,
  userId: string,
  input: NewTodoInput
): Promise<Todo> {
  if (mode === 'demo') {
    return demoStore.createTodo(userId, input);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase 尚未配置');
  }

  const { data, error } = await client
    .from('todos')
    .insert({
      user_id: userId,
      title: input.title.trim(),
      notes: (input.notes ?? '').trim(),
      priority: input.priority ?? 'medium',
      due_date: input.due_date || null,
    })
    .select('*')
    .single();

  if (error) {
    throw new Error(formatAuthError(error.message));
  }

  return data as Todo;
}

export async function updateTodo(
  mode: AppMode,
  userId: string,
  id: string,
  patch: UpdateTodoInput
): Promise<Todo> {
  if (mode === 'demo') {
    return demoStore.updateTodo(userId, id, patch);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase 尚未配置');
  }

  const payload: UpdateTodoInput = {};
  if (patch.title !== undefined) payload.title = patch.title.trim();
  if (patch.notes !== undefined) payload.notes = patch.notes.trim();
  if (patch.completed !== undefined) payload.completed = patch.completed;
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.due_date !== undefined) payload.due_date = patch.due_date || null;

  const { data, error } = await client
    .from('todos')
    .update(payload)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(formatAuthError(error.message));
  }

  return data as Todo;
}

export async function deleteTodo(mode: AppMode, userId: string, id: string): Promise<void> {
  if (mode === 'demo') {
    demoStore.deleteTodo(userId, id);
    return;
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase 尚未配置');
  }

  const { error } = await client
    .from('todos')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    throw new Error(formatAuthError(error.message));
  }
}

export async function clearCompletedTodos(mode: AppMode, userId: string): Promise<void> {
  if (mode === 'demo') {
    demoStore.clearCompleted(userId);
    return;
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase 尚未配置');
  }

  const { error } = await client
    .from('todos')
    .delete()
    .eq('user_id', userId)
    .eq('completed', true);

  if (error) {
    throw new Error(formatAuthError(error.message));
  }
}
