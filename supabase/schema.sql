-- ============================================================================
-- Supabase TodoList Schema & Row Level Security (RLS)
-- 在 Supabase Dashboard -> SQL Editor 中直接运行此脚本即可完成初始化
-- ============================================================================

-- 1. 创建 todos 表
create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) > 0),
  notes text not null default '',
  completed boolean not null default false,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. 创建索引（加速按用户查询与排序）
create index if not exists todos_user_created_idx
  on public.todos (user_id, created_at desc);

-- 3. 自动更新 updated_at 字段
create or replace function public.set_todos_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_todos_updated_at on public.todos;
create trigger trg_todos_updated_at
  before update on public.todos
  for each row
  execute function public.set_todos_updated_at();

-- 4. 启用行级安全策略 (RLS)，确保每个用户只能读写自己的待办事项
alter table public.todos enable row level security;

drop policy if exists "Users can view their own todos" on public.todos;
create policy "Users can view their own todos"
  on public.todos
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own todos" on public.todos;
create policy "Users can insert their own todos"
  on public.todos
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own todos" on public.todos;
create policy "Users can update their own todos"
  on public.todos
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own todos" on public.todos;
create policy "Users can delete their own todos"
  on public.todos
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 5. 开启 Realtime（支持多端实时同步，重复执行安全幂等）
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'todos'
  ) then
    alter publication supabase_realtime add table public.todos;
  end if;
end;
$$;
