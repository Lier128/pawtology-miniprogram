-- 动态点赞与评论
alter table public.posts
  add column if not exists like_count int not null default 0;
alter table public.posts
  add column if not exists comment_count int not null default 0;

create table if not exists public.post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);
alter table public.post_likes enable row level security;

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null,
  nickname text default '毛孩子家长',
  content text not null,
  created_at timestamptz not null default now()
);
alter table public.post_comments enable row level security;

-- 点赞/评论仅经云函数 content-check（service key + 内容安全）读写，不开放客户端直连
