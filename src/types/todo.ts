export type Priority = 'low' | 'medium' | 'high';

export type FilterStatus = 'all' | 'active' | 'completed';

export interface Todo {
  id: string;
  user_id: string;
  title: string;
  notes: string;
  completed: boolean;
  priority: Priority;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface NewTodoInput {
  title: string;
  notes?: string;
  priority?: Priority;
  due_date?: string | null;
}

export interface UpdateTodoInput {
  title?: string;
  notes?: string;
  completed?: boolean;
  priority?: Priority;
  due_date?: string | null;
}

export interface AppUser {
  id: string;
  email: string;
  createdAt?: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'local';
}

export type AppMode = 'supabase' | 'demo';
