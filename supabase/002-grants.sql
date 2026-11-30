-- 002-grants.sql
-- 补授权：新建的 Supabase 项目没有自动为 anon/authenticated/service_role 授权，
-- 导致 PostgREST 返回 42501（permission denied），云函数（service_role）也会被拒。
-- 说明：授权只决定"角色能不能碰这张表"，行级可见性仍由各表的 RLS 策略控制。
-- 可重复执行。

grant usage on schema public to anon, authenticated, service_role;

grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;

-- 未来新建的表也自动授权（与 Supabase 默认行为保持一致）
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
