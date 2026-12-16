export type Priority = 'low' | 'medium' | 'high';

export type TodoStatus = 'todo' | 'in_progress' | 'done';

export type FilterStatus = 'all' | 'todo' | 'in_progress' | 'done';

export type ListVisibility = 'private' | 'public';

export type WorkspaceTab = 'today' | 'lists' | 'journal' | 'calendar';

export type DailyMood = 'great' | 'focused' | 'normal' | 'tired';

export interface DailyLog {
  id: string;
  user_id: string;
  author_name: string;
  log_date: string;
  title: string;
  content: string;
  mood: DailyMood;
  visibility: ListVisibility;
  created_at: string;
  updated_at: string;
}

export interface UpsertDailyLogInput {
  log_date: string;
  title: string;
  content: string;
  mood: DailyMood;
  visibility: ListVisibility;
}

export interface TodoList {
  id: string;
  owner_id: string;
  owner_name: string;
  title: string;
  description: string;
  visibility: ListVisibility;
  created_at: string;
  updated_at: string;
}

export interface NewTodoListInput {
  title: string;
  description?: string;
  visibility: ListVisibility;
}

export interface UpdateTodoListInput {
  title?: string;
  description?: string;
  visibility?: ListVisibility;
}

export interface Todo {
  id: string;
  user_id: string;
  list_id: string | null;
  title: string;
  notes: string;
  completed: boolean;
  status: TodoStatus;
  progress: number;
  priority: Priority;
  start_date: string | null;
  due_date: string | null;
  is_mine: boolean;
  assignee_name: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NewTodoInput {
  list_id: string | null;
  title: string;
  notes?: string;
  priority?: Priority;
  start_date?: string | null;
  due_date?: string | null;
  progress?: number;
  is_mine?: boolean;
  assignee_name?: string;
}

export interface UpdateTodoInput {
  list_id?: string | null;
  title?: string;
  notes?: string;
  completed?: boolean;
  status?: TodoStatus;
  progress?: number;
  priority?: Priority;
  start_date?: string | null;
  due_date?: string | null;
  is_mine?: boolean;
  assignee_name?: string;
  completed_at?: string | null;
}

export interface TodoSubtask {
  id: string;
  todo_id: string;
  user_id: string;
  title: string;
  notes: string;
  completed: boolean;
  status: TodoStatus;
  progress: number;
  priority: Priority;
  start_date: string | null;
  due_date: string | null;
  is_mine: boolean;
  assignee_name: string;
  depends_on_ids: string[];
  completed_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface NewSubtaskInput {
  title: string;
  notes?: string;
  priority?: Priority;
  start_date?: string | null;
  due_date?: string | null;
  progress?: number;
  is_mine?: boolean;
  assignee_name?: string;
  depends_on_ids?: string[];
}

export interface UpdateSubtaskInput {
  title?: string;
  notes?: string;
  completed?: boolean;
  status?: TodoStatus;
  progress?: number;
  priority?: Priority;
  start_date?: string | null;
  due_date?: string | null;
  is_mine?: boolean;
  assignee_name?: string;
  depends_on_ids?: string[];
  completed_at?: string | null;
  position?: number;
}

export interface TodoComment {
  id: string;
  todo_id: string;
  user_id: string;
  author_name: string;
  content: string;
  created_at: string;
}

export type ActivityAction = 'created' | 'progressed' | 'completed' | 'commented';

export interface TodoActivityLog {
  id: string;
  user_id: string;
  todo_id: string | null;
  action: ActivityAction;
  weight: number;
  activity_date: string;
  created_at: string;
}

export interface AppUser {
  id: string;
  email: string;
  displayName: string;
  createdAt?: string;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'local';
}

export type AppMode = 'supabase' | 'demo';
