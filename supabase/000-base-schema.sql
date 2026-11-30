-- 000-base-schema.sql
-- 基础表：foods / pets / history
-- 说明：这三张表最初在 Supabase 控制台手工创建，仓库里一直没有建表脚本。
-- 2026-11-30 按客户端与云函数实际用到的字段反推补录，用于在全新 Supabase 项目上重建。
-- 执行顺序：本文件 → wx-users.sql → posts → circles → tags-reminders → likes-comments → milestones → reports → 001-foods-seed.sql
-- 本文件可重复执行（create ... if not exists / drop policy if exists）。

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- foods
create table if not exists public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default '其他',
  emoji text not null default '🍽️',
  is_core_blacklist boolean not null default false,
  pinyin text not null default '',
  pinyin_initial text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists foods_name_key on public.foods (name);
create index if not exists foods_category_idx on public.foods (category);

-- ---------------------------------------------------------------- pets
create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null default '',
  type text not null default 'dog',              -- dog / cat
  breed text not null default '',
  age text not null default '未知',
  weight text not null default '',
  gender text not null default '',
  diseases jsonb not null default '[]'::jsonb,   -- ["肠胃敏感", ...]
  personality jsonb not null default '[]'::jsonb, -- ["亲人粘人", ...]
  avatar_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pets_user_id_idx on public.pets (user_id, created_at desc);

-- ---------------------------------------------------------------- history
create table if not exists public.history (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets (id) on delete cascade,
  user_id uuid not null,
  food_names jsonb not null default '[]'::jsonb,
  results jsonb not null default '{}'::jsonb,
  kind text not null default 'check',            -- check / feeding
  checked_at timestamptz not null default now()
);

create index if not exists history_pet_time_idx on public.history (pet_id, checked_at desc);

-- ------------------------------------------------------- updated_at 触发器
create or replace function public.touch_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists pets_touch_updated_at on public.pets;
create trigger pets_touch_updated_at
  before update on public.pets
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- RLS
-- 设计：登录用户全部走云函数（service_role，绕过 RLS）；
--       游客模式用 anon/publishable key 直连 REST，只允许操作固定 guest user_id。
alter table public.foods enable row level security;
alter table public.pets enable row level security;
alter table public.history enable row level security;

-- foods：所有人可读（游客也能查食物库）
drop policy if exists foods_public_select on public.foods;
create policy foods_public_select on public.foods
  for select using (true);

-- pets：游客可读写自己的共享档案（固定 user_id）
drop policy if exists pets_guest_select on public.pets;
create policy pets_guest_select on public.pets
  for select using (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

drop policy if exists pets_guest_insert on public.pets;
create policy pets_guest_insert on public.pets
  for insert with check (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

drop policy if exists pets_guest_update on public.pets;
create policy pets_guest_update on public.pets
  for update using (user_id = '00000000-0000-0000-0000-000000000000'::uuid)
  with check (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

drop policy if exists pets_guest_delete on public.pets;
create policy pets_guest_delete on public.pets
  for delete using (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

-- history：游客可读写自己的记录
drop policy if exists history_guest_select on public.history;
create policy history_guest_select on public.history
  for select using (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

drop policy if exists history_guest_insert on public.history;
create policy history_guest_insert on public.history
  for insert with check (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

drop policy if exists history_guest_update on public.history;
create policy history_guest_update on public.history
  for update using (user_id = '00000000-0000-0000-0000-000000000000'::uuid)
  with check (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

drop policy if exists history_guest_delete on public.history;
create policy history_guest_delete on public.history
  for delete using (user_id = '00000000-0000-0000-0000-000000000000'::uuid);

-- ---------------------------------------------------------------- Grants
-- 显式授权（游客模式用 anon/publishable key 直连 REST；行级仍由上面的 RLS 限制）
grant usage on schema public to anon, authenticated;
grant select on public.foods to anon, authenticated;
grant select, insert, update, delete on public.pets to anon, authenticated;
grant select, insert, update, delete on public.history to anon, authenticated;
