-- ============================================
-- Pawtology 微信小程序：openid → 内部 user_id 映射
-- 在 Supabase SQL Editor 执行一次（可重复执行）。
-- RLS 默认拒绝：客户端无法直连，只有云函数（service role）可访问。
-- ============================================

CREATE TABLE IF NOT EXISTS wx_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  openid text UNIQUE NOT NULL,
  nickname text NOT NULL DEFAULT '',
  avatar_url text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz NOT NULL DEFAULT now()
);

-- 已有库补充头像字段（可重复执行）
ALTER TABLE wx_users ADD COLUMN IF NOT EXISTS avatar_url text NOT NULL DEFAULT '';

ALTER TABLE wx_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wx_users_deny_all" ON wx_users;
CREATE POLICY "wx_users_deny_all" ON wx_users FOR ALL USING (false) WITH CHECK (false);

-- 示例：已有云开发环境后，把小程序用户迁到独立库（可选）
-- 说明：小程序登录后 pets/history 的 user_id 使用 wx_users.id
