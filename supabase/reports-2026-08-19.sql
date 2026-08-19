-- 动态举报：post_reports 表 + posts.report_count 列
-- 在 Supabase SQL Editor 中执行一次即可

create table if not exists public.post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null,
  reason text not null default '其他',
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

alter table public.post_reports enable row level security;

-- 写入仅由云函数 content-check 通过 service key 执行（自动绕过 RLS），
-- anon/authenticated 不开放，防止刷举报

alter table public.posts add column if not exists report_count integer not null default 0;
