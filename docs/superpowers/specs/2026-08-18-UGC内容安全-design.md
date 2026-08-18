# UGC 宠物动态 + 内容安全 设计

> 日期：2026-08-18 · 状态：已确认（按推荐方案直接实现，用户自验）

## 1. 需求

1. 小程序具备 UGC 自定义发布内容能力（用户可发布图文动态）。
2. 接入微信公众平台内容安全 API（`msgSecCheck` / `imgSecCheck`），确保所有用户生成内容在展示前完成安全识别，满足平台审核规则。

## 2. 方案

### 2.1 功能形态：新增「宠物动态」页

- 页面 `pages/moments`：顶部发布区（文字输入 + 单张图片 + 发布按钮），下方动态列表（时间倒序）。
- 入口：「我的宝贝」首页快捷服务新增「宠物动态」卡片。
- 动态内容：昵称 + 正文（≤500 字，可选）+ 图片（可选）。

### 2.2 内容安全：服务端强制安检

写库**只允许**通过云函数 `content-check`（service key 写入），客户端无法绕过安检直接入库：

- `msgSecCheck` v2：`{ openid, scene: 3, version: 2, content }`，scene=3（论坛）。
- `imgSecCheck` v2：`{ openid, scene: 3, version: 2, media_url }`，media_url 必须为公网可访问 URL。
- 返回 `errCode`：`0` 通过；`87014` 违规；其余为接口异常。
- 安检结论：通过才写库；违规或接口异常都**拒绝发布**（异常按「稍后重试」提示，宁可错杀保证合规）。

云函数 `config.json` 需声明 openapi 权限：

```json
{ "permissions": { "openapi": ["security.msgSecCheck", "security.imgSecCheck"] } }
```

### 2.3 数据流

发布：
1. 客户端选择图片 → 上传云存储（`cloud.uploadFile`）→ `getTempFileURL` 取公网临时 URL；云存储不可用时回退上传 Supabase storage（public bucket）拿公网 URL。
2. 调用 `content-check.createPost`（content + imageUrl）。
3. 云函数先 `msgSecCheck` 文本 → 再 `imgSecCheck` 图片（如有）→ 全通过后 service key 写入 `posts` 表 → 返回动态。
4. 客户端刷新列表。

列表读取：
- 云模式：`content-check.getPosts`（service key 读取）。
- 游客降级：REST 直连 `posts`（RLS 仅开放 select，insert 仅云函数）。

### 2.4 数据表

```sql
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  nickname text default '毛孩子家长',
  content text not null,
  image_url text,
  created_at timestamptz not null default now()
);
alter table public.posts enable row level security;
create policy "posts_select_anon" on public.posts
  for select to anon, authenticated using (true);
```

另需 public 存储桶 `pet-images`（storage API 创建，用于图片上传/展示/安检）。

### 2.5 UI

- 延续品牌基调：深青 `#125656` 导航、米白背景、暖橙点缀（与「我的宝贝」页一致）。
- 发布卡片：圆角白卡 + 头像风格 emoji、textarea 输入框、图片预览（可删）、「发布」按钮（loading 态）。
- 列表卡片：昵称 + 相对时间 + 正文 + 图片；空态引导发布第一条动态。

## 3. 错误处理

| 场景 | 处理 |
| --- | --- |
| 文本/图片违规 | toast「内容包含敏感信息，请修改后重试」，不入库 |
| 安检接口异常/超时 | toast「检测服务繁忙，请稍后再试」，不入库 |
| 图片上传失败 | 提示重试，不影响纯文字发布 |
| 未登录（无 openid） | 提示先进入小程序完成登录 |

## 4. 验证

1. 云函数部署（tcb CLI）后直调：正常文本应通过（errCode 0）；官方违规样本应被拦截（87014）。
2. `npm run build:weapp` 构建通过。
3. 开发者工具模拟器：发布纯文字动态 → 列表展示；发布含图片动态 → 图片展示；违规文本 → 拦截提示。
4. 真机：相册选图需隐私指引已生效（当前已通过）。

