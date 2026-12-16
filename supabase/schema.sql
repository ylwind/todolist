-- ============================================================================
-- Clearlist Pro · Supabase Schema & Row Level Security (RLS)
-- 支持：公开/私有清单、进度追踪、子任务、评论系统、Git 热力图活动日志
-- 幂等脚本：全新初始化或从旧版 todos 表平滑升级均可直接运行
-- ============================================================================

-- 通用 updated_at 触发器函数
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 1. 清单表 (todo_lists)：支持 private / public 可见性
-- ============================================================================
create table if not exists public.todo_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  owner_name text not null default '',
  title text not null check (char_length(trim(title)) > 0),
  description text not null default '',
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists todo_lists_owner_idx on public.todo_lists (owner_id, created_at desc);
create index if not exists todo_lists_visibility_idx on public.todo_lists (visibility, updated_at desc);

drop trigger if exists trg_todo_lists_updated_at on public.todo_lists;
create trigger trg_todo_lists_updated_at
  before update on public.todo_lists
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- 2. 待办事项表 (todos)：兼容旧版结构并新增 list_id / status / progress / completed_at
-- ============================================================================
create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  list_id uuid references public.todo_lists(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  notes text not null default '',
  completed boolean not null default false,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  start_date date,
  due_date date,
  is_mine boolean not null default true,
  assignee_name text not null default '',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 平滑升级旧表（如果之前已运行过旧版 schema.sql）
alter table public.todos add column if not exists list_id uuid references public.todo_lists(id) on delete cascade;
alter table public.todos add column if not exists status text not null default 'todo';
alter table public.todos add column if not exists progress integer not null default 0;
alter table public.todos add column if not exists start_date date;
alter table public.todos add column if not exists is_mine boolean not null default true;
alter table public.todos add column if not exists assignee_name text not null default '';
alter table public.todos add column if not exists completed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'todos_status_check'
  ) then
    alter table public.todos
      add constraint todos_status_check check (status in ('todo', 'in_progress', 'done'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'todos_progress_check'
  ) then
    alter table public.todos
      add constraint todos_progress_check check (progress >= 0 and progress <= 100);
  end if;
end;
$$;

-- 同步历史已完成记录的 status / progress / completed_at
update public.todos
set
  status = 'done',
  progress = 100,
  completed_at = coalesce(completed_at, updated_at, created_at)
where completed = true and (status <> 'done' or progress <> 100 or completed_at is null);

create index if not exists todos_user_created_idx on public.todos (user_id, created_at desc);
create index if not exists todos_list_created_idx on public.todos (list_id, created_at desc);
create index if not exists todos_due_date_idx on public.todos (due_date);
create index if not exists todos_start_date_idx on public.todos (start_date);

drop trigger if exists trg_todos_updated_at on public.todos;
create trigger trg_todos_updated_at
  before update on public.todos
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- 3. 子任务 / 里程碑表 (todo_subtasks)：与父任务字段对齐（最多一级拆分），支持对接人与依赖关系
-- ============================================================================
create table if not exists public.todo_subtasks (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.todos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (char_length(trim(title)) > 0),
  notes text not null default '',
  completed boolean not null default false,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  start_date date,
  due_date date,
  is_mine boolean not null default true,
  assignee_name text not null default '',
  depends_on_ids uuid[] not null default '{}',
  completed_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 平滑升级旧版 todo_subtasks 表
alter table public.todo_subtasks add column if not exists notes text not null default '';
alter table public.todo_subtasks add column if not exists status text not null default 'todo';
alter table public.todo_subtasks add column if not exists progress integer not null default 0;
alter table public.todo_subtasks add column if not exists priority text not null default 'medium';
alter table public.todo_subtasks add column if not exists start_date date;
alter table public.todo_subtasks add column if not exists due_date date;
alter table public.todo_subtasks add column if not exists is_mine boolean not null default true;
alter table public.todo_subtasks add column if not exists assignee_name text not null default '';
alter table public.todo_subtasks add column if not exists depends_on_ids uuid[] not null default '{}';
alter table public.todo_subtasks add column if not exists completed_at timestamptz;
alter table public.todo_subtasks add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'todo_subtasks_status_check'
  ) then
    alter table public.todo_subtasks
      add constraint todo_subtasks_status_check check (status in ('todo', 'in_progress', 'done'));
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'todo_subtasks_progress_check'
  ) then
    alter table public.todo_subtasks
      add constraint todo_subtasks_progress_check check (progress >= 0 and progress <= 100);
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'todo_subtasks_priority_check'
  ) then
    alter table public.todo_subtasks
      add constraint todo_subtasks_priority_check check (priority in ('low', 'medium', 'high'));
  end if;
end;
$$;

update public.todo_subtasks
set
  status = 'done',
  progress = 100,
  completed_at = coalesce(completed_at, updated_at, created_at)
where completed = true and (status <> 'done' or progress <> 100 or completed_at is null);

create index if not exists todo_subtasks_todo_idx on public.todo_subtasks (todo_id, position, created_at);

drop trigger if exists trg_todo_subtasks_updated_at on public.todo_subtasks;
create trigger trg_todo_subtasks_updated_at
  before update on public.todo_subtasks
  for each row
  execute function public.set_updated_at();

-- ============================================================================
-- 4. 评论表 (todo_comments)：支持私有备注讨论与公开清单多人评论
-- ============================================================================
create table if not exists public.todo_comments (
  id uuid primary key default gen_random_uuid(),
  todo_id uuid not null references public.todos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  author_name text not null default '',
  content text not null check (char_length(trim(content)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists todo_comments_todo_idx on public.todo_comments (todo_id, created_at asc);

-- ============================================================================
-- 5. 活动日志表 (todo_activity_logs)：驱动 Git 风格贡献热力图
-- ============================================================================
create table if not exists public.todo_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  todo_id uuid references public.todos(id) on delete set null,
  action text not null check (action in ('created', 'progressed', 'completed', 'commented')),
  weight integer not null default 1 check (weight >= 1 and weight <= 5),
  activity_date date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists todo_activity_user_date_idx
  on public.todo_activity_logs (user_id, activity_date desc);

-- ============================================================================
-- 6. 行级安全策略 (Row Level Security)
-- ============================================================================
alter table public.todo_lists enable row level security;
alter table public.todos enable row level security;
alter table public.todo_subtasks enable row level security;
alter table public.todo_comments enable row level security;
alter table public.todo_activity_logs enable row level security;

-- ---- todo_lists policies ----
drop policy if exists "Read own or public lists" on public.todo_lists;
create policy "Read own or public lists"
  on public.todo_lists
  for select
  to anon, authenticated
  using (visibility = 'public' or auth.uid() = owner_id);

drop policy if exists "Insert own lists" on public.todo_lists;
create policy "Insert own lists"
  on public.todo_lists
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Update own lists" on public.todo_lists;
create policy "Update own lists"
  on public.todo_lists
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "Delete own lists" on public.todo_lists;
create policy "Delete own lists"
  on public.todo_lists
  for delete
  to authenticated
  using (auth.uid() = owner_id);

-- ---- todos policies ----
drop policy if exists "Users can view their own todos" on public.todos;
drop policy if exists "Read own or public list todos" on public.todos;
create policy "Read own or public list todos"
  on public.todos
  for select
  to anon, authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.todo_lists l
      where l.id = todos.list_id
        and l.visibility = 'public'
    )
  );

drop policy if exists "Users can insert their own todos" on public.todos;
create policy "Users can insert their own todos"
  on public.todos
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and (
      list_id is null
      or exists (
        select 1
        from public.todo_lists l
        where l.id = todos.list_id
          and l.owner_id = auth.uid()
      )
    )
  );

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

-- ---- todo_subtasks policies ----
drop policy if exists "Read subtasks of accessible todos" on public.todo_subtasks;
create policy "Read subtasks of accessible todos"
  on public.todo_subtasks
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.todos t
      left join public.todo_lists l on l.id = t.list_id
      where t.id = todo_subtasks.todo_id
        and (t.user_id = auth.uid() or l.visibility = 'public')
    )
  );

drop policy if exists "Manage subtasks of own todos" on public.todo_subtasks;
create policy "Manage subtasks of own todos"
  on public.todo_subtasks
  for all
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.todos t where t.id = todo_subtasks.todo_id and t.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.todos t where t.id = todo_subtasks.todo_id and t.user_id = auth.uid()
    )
  );

-- ---- todo_comments policies ----
drop policy if exists "Read comments of accessible todos" on public.todo_comments;
create policy "Read comments of accessible todos"
  on public.todo_comments
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.todos t
      left join public.todo_lists l on l.id = t.list_id
      where t.id = todo_comments.todo_id
        and (t.user_id = auth.uid() or l.visibility = 'public')
    )
  );

drop policy if exists "Insert comments on own or public todos" on public.todo_comments;
create policy "Insert comments on own or public todos"
  on public.todo_comments
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.todos t
      left join public.todo_lists l on l.id = t.list_id
      where t.id = todo_comments.todo_id
        and (t.user_id = auth.uid() or l.visibility = 'public')
    )
  );

drop policy if exists "Delete own comments or moderate own todo comments" on public.todo_comments;
create policy "Delete own comments or moderate own todo comments"
  on public.todo_comments
  for delete
  to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.todos t where t.id = todo_comments.todo_id and t.user_id = auth.uid()
    )
  );

-- ---- todo_activity_logs policies ----
drop policy if exists "Read own activity logs" on public.todo_activity_logs;
create policy "Read own activity logs"
  on public.todo_activity_logs
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Insert own activity logs" on public.todo_activity_logs;
create policy "Insert own activity logs"
  on public.todo_activity_logs
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- ============================================================================
-- 7. 开启 Realtime（幂等）
-- ============================================================================
do $$
declare
  tbl text;
begin
  foreach tbl in array array['todo_lists', 'todos', 'todo_subtasks', 'todo_comments'] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end;
$$;

-- ============================================================================
-- 8. 每日进展 / 日报表 (daily_logs)：支持 Markdown、公开/私有权限与按日归档
-- ============================================================================
create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  author_name text not null default '',
  log_date date not null default current_date,
  title text not null default '',
  content text not null default '',
  mood text not null default 'focused' check (mood in ('great', 'focused', 'normal', 'tired')),
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index if not exists daily_logs_user_date_idx
  on public.daily_logs (user_id, log_date desc);
create index if not exists daily_logs_visibility_date_idx
  on public.daily_logs (visibility, log_date desc);

drop trigger if exists trg_daily_logs_updated_at on public.daily_logs;
create trigger trg_daily_logs_updated_at
  before update on public.daily_logs
  for each row
  execute function public.set_updated_at();

alter table public.daily_logs enable row level security;

drop policy if exists "Read own or public daily logs" on public.daily_logs;
create policy "Read own or public daily logs"
  on public.daily_logs
  for select
  to anon, authenticated
  using (visibility = 'public' or auth.uid() = user_id);

drop policy if exists "Insert own daily logs" on public.daily_logs;
create policy "Insert own daily logs"
  on public.daily_logs
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Update own daily logs" on public.daily_logs;
create policy "Update own daily logs"
  on public.daily_logs
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Delete own daily logs" on public.daily_logs;
create policy "Delete own daily logs"
  on public.daily_logs
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- 开启 daily_logs Realtime（幂等）
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'daily_logs'
  ) then
    alter publication supabase_realtime add table public.daily_logs;
  end if;
end;
$$;
