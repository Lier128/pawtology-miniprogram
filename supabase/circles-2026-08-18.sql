-- 萌小圈：圈子 + 成员关系 + posts.circle_id
-- 在 Supabase SQL Editor 中执行一次即可

create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique,
  owner_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.circles enable row level security;

create table if not exists public.circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  unique (circle_id, user_id)
);
alter table public.circle_members enable row level security;

-- 邀请码加入日志：用于单码每日加入次数限流（防枚举）
create table if not exists public.circle_join_logs (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id uuid not null,
  joined_at timestamptz not null default now()
);
alter table public.circle_join_logs enable row level security;

alter table public.posts
  add column if not exists circle_id uuid
  references public.circles(id) on delete cascade;

-- 公域动态（circle_id is null）对 anon/authenticated 开放读取；
-- 圈内动态只能通过云函数 content-check（service key + 成员校验）读取
drop policy if exists "posts_select_anon" on public.posts;
create policy "posts_select_anon" on public.posts
  for select to anon, authenticated
  using (circle_id is null);
