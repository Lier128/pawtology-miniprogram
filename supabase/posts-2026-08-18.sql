-- UGC 宠物动态：posts 表 + RLS
-- 在 Supabase SQL Editor 中执行一次即可

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  nickname text default '毛孩子家长',
  content text not null,
  image_url text,
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;

drop policy if exists "posts_select_anon" on public.posts;
create policy "posts_select_anon" on public.posts
  for select to anon, authenticated
  using (true);

-- 写入仅由云函数 content-check 通过 service key 执行（自动绕过 RLS），
-- anon/authenticated 不开放 insert/update/delete，保证所有内容都经过内容安全检测。
