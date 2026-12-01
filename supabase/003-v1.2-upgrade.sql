-- 003-v1.2-upgrade.sql
-- v1.2-v1.3 数据升级：专属忌口（pets.allergies）+ 定时提醒推送（notify_enabled / last_notified_at / reminder_notifications）
-- 执行顺序：000-base-schema → wx-users → … → 002-grants → 本文件（在 Supabase SQL Editor 里执行一次即可）
-- 本文件可重复执行（add column if not exists / create ... if not exists / create index if not exists）。

-- ---------------------------------------------------------------- pets.allergies
-- 专属忌口：jsonb 字符串数组，例如 ["鸡肉","乳制品"]。与 diseases/personality 保持同一种存法。
alter table public.pets
  add column if not exists allergies jsonb not null default '[]'::jsonb;

-- ---------------------------------------------------------------- reminders 通知开关
-- notify_enabled：是否允许订阅消息推送（默认关，用户同意订阅后再打开）
-- last_notified_at：上一次成功推送的时间，用于「同一天不重复推」
alter table public.reminders
  add column if not exists notify_enabled boolean not null default false;
alter table public.reminders
  add column if not exists last_notified_at timestamptz;

-- 定时任务按 (notify_enabled, last_date) 扫待提醒记录
create index if not exists reminders_notify_due_idx
  on public.reminders (notify_enabled, last_date);

-- ---------------------------------------------------------------- reminder_notifications
-- 推送流水：一条提醒在一个自然日最多成功推一次（(reminder_id, notify_date) 唯一）
create table if not exists public.reminder_notifications (
  id uuid primary key default gen_random_uuid(),
  user_openid text not null default '',
  reminder_id uuid references public.reminders (id) on delete cascade,
  notify_date date not null default current_date,
  sent boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index if not exists reminder_notifications_reminder_date_key
  on public.reminder_notifications (reminder_id, notify_date);
create index if not exists reminder_notifications_user_date_idx
  on public.reminder_notifications (user_openid, notify_date desc);

-- 只允许云函数（service_role）读写：表里存了 openid，不开放客户端直连
alter table public.reminder_notifications enable row level security;

grant usage on schema public to service_role;
grant select, insert, update, delete on public.reminder_notifications to service_role;
