-- 宠物大事：时间线记录（含配图）
create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets(id) on delete cascade,
  user_id uuid not null,
  title text not null,
  content text,
  image_url text,
  event_date date not null,
  created_at timestamptz not null default now()
);
alter table public.milestones enable row level security;

-- 仅经云函数 data（service key + 宠物归属校验）读写，不开放客户端直连
