-- ① 动态话题标签：posts.tags
alter table public.posts
  add column if not exists tags text[] not null default '{}';

-- ② 疫苗/驱虫/体检提醒：reminders
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets(id) on delete cascade,
  user_id uuid not null,
  type text not null,
  name text not null,
  last_date date not null,
  period_days int not null default 30,
  created_at timestamptz not null default now()
);
alter table public.reminders enable row level security;

-- 提醒只经云函数 data（service key + 宠物归属校验）读写，不开放客户端直连
