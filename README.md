# 🐾 它食日记（Pawtology）

> 给毛孩子的每顿饭把关 · 微信小程序

它食日记是一款宠物饮食安全小程序：**明确有害的食物直接拦，拿不准的交 AI 分析**。建好宠物档案后，选想喂的食物或拍下这顿饭，几秒内得到「🔴 不能吃 / 🟡 要谨慎 / 🟢 可以吃」三档结论，并自动存档。v1.1.0 起加入「萌小圈」邀请制圈子、宠物大事时间线、喂养周报与健康提醒；v1.2.0 起支持免建档极速查、拍配料表、专属忌口与误食急救指引。

当前版本：**1.2.0** ｜ 技术栈：Taro 4 + React 18 + 微信云开发 + Supabase

<p align="center">
  <img src="docs/screenshots/01-启动页.png" width="150" alt="启动页" />
  <img src="docs/screenshots/02-我的宝贝.png" width="150" alt="我的宝贝" />
  <img src="docs/screenshots/03-食物库.png" width="150" alt="食物库" />
  <img src="docs/screenshots/04-个人中心.png" width="150" alt="个人中心" />
  <img src="docs/screenshots/05-安检记录.png" width="150" alt="安检记录" />
  <img src="docs/screenshots/06-新建档案.png" width="150" alt="新建档案" />
</p>

> 截图为早期版本（v1.0.x），萌小圈、宠物大事等新页面尚未补图。

<p align="center">
  <img src="https://img.shields.io/badge/Taro-4.2-125656" alt="Taro" />
  <img src="https://img.shields.io/badge/React-18-blue" alt="React" />
  <img src="https://img.shields.io/badge/微信小程序-云开发-07c160" alt="微信小程序" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e" alt="Supabase" />
  <img src="https://img.shields.io/badge/version-1.2.0-E8722A" alt="version" />
</p>

<p align="center">
  <a href="https://lier128.github.io/pawtology-miniprogram/">🌐 在线体验（H5）</a> ·
  <a href="https://github.com/Lier128/pawtology-miniprogram">代码仓库</a> ·
  <a href="deliverables/提交材料.md">比赛提交材料</a>
</p>

> ✅ **后端服务状态（2026-11-30 已恢复）**：旧 Supabase 账号不可用，已用新账号在**新加坡区新建项目** `kvavcqttfbfmnhqijjoq`，库结构、118 条食物数据、6 个云函数均已重建并实测通过；客户端配置与云函数环境变量已切换。恢复过程记录见 **[docs/恢复方案.md](docs/恢复方案.md)**。
>
> ⚠️ 注意：微信云开发环境 `cloudbase-d8gvo1neqa0a6201f` 的**到期时间为 2026-12-10**，需在此前续费。

---

## ✨ 功能特性

### 宠物档案
- 9 步建档向导：名字 → 猫/狗 → 品种 → 年龄 → 体重 → 性别 → 健康情况 → 性格 → 头像
- 健康情况 12 项、性格 13 项多选（最多 6 项），支持随时编辑（首页卡片 / 操作台 / 拍照页快捷入口）
- 我的宝贝页：多宠折叠、今日概览、到期提醒徽标

### 饮食安检
- **18 项明确有害食物硬编码直接拦截**（葡萄、巧克力、木糖醇、洋葱、夏威夷果、牛油果、野生蘑菇等），不依赖 AI，稳定且免费
- 黑名单之外的食物由 **DeepSeek** 结合宠物档案（品种/体重/年龄/疾病/性格）给出分析与理由
- 柯利犬等特殊品种关键词命中时追加用药/喂食警示
- 结果弹层支持重试；手动「记饭」可跳过 AI，直接记一次喂食

### 拍照分析
- 拍下这顿饭，**千问 VL** 识别食物，再由 DeepSeek 输出整体营养建议
- 图片即传即删，不做长期留存；选图前先走隐私授权

### 安检记录 & 健康档案
- 每次安检自动存档，按天分组回看，支持按时间范围筛选
- **本周营养报告**：自然周聚合喂食次数/食物种类/红黄绿占比/高频食物/风险提醒，可展开与分享
- **健康提醒**：疫苗 / 驱虫 / 体检，记录上次日期与周期，自动标记 ok / soon / overdue

### 食物库
- 8 大分类（肉类、蔬菜、水果、调料、谷物、宠物主粮、高危特殊类、其他）+ 常用药品
- 支持名称与拼音首字母搜索，食物详情含风险说明与喂食建议

### 萌小圈（UGC）
- 邀请制熟人圈子：6 位防枚举邀请码，单人最多 10 个圈、单圈最多 50 人、单码每日加入 20 次
- 圈内发布图文动态、点赞、评论，动态支持 `#话题#` 解析与聚合
- 仅成员可读圈内内容，圈外不可见；公共动态已下线，产品只保留萌小圈

### 宠物大事
- 时间线记录每个重要瞬间（标题 / 描述 / 配图），支持新增、编辑、删除

### 内容安全与举报
- 发布链路全部服务端强制检测：本地敏感词 → 微信 `msgSecCheck` v2 → 图片 `imgSecCheck` v1（≤1MB，客户端 Canvas 等比压缩）→ `mediaCheckAsync` 异步兜底 → **qwen-vl-max 视觉复核**
- 色情低俗 / 违法内容 / 算命迷信 / 抽奖诈骗四类硬拦截
- 非本人动态可举报（选择原因），同一用户去重，单条举报满 3 次自动从列表隐藏

### 基础能力
- 微信静默登录（OpenID → `wx_users` 映射），云开发未就绪时自动兜底游客模式
- 读接口 5 分钟本地缓存秒开 + 骨架屏，写操作自动失效缓存
- 分享（好友 / 朋友圈）、小程序码弹窗、版本更新提示与更新说明弹层
- 隐私保护指引授权（`__usePrivacyCheck__`）、隐私政策 / 用户协议页

---

## 🛠️ 技术栈

| 层 | 技术 |
| --- | --- |
| 框架 | Taro 4.2.1（React 18），构建微信小程序与 H5 |
| 平台 | 微信小程序 + 微信云开发（云函数 / 云存储 / 内容安全 openapi） |
| 数据库 | Supabase（PostgreSQL + PostgREST + RLS） |
| AI | DeepSeek（安检分析，默认 `deepseek-reasoner`）+ 阿里云百炼千问 VL（拍照识别，默认 `qwen3-vl-flash`；图片合规复核 `qwen-vl-max`） |
| 样式 | Sass，深青 `#125656` + 暖橙 `#E8722A` 品牌色 |

---

## 📁 项目结构

```text
├── src/                        # 小程序源码（Taro React）
│   ├── app.js                  # 入口：云开发初始化、登录、隐私授权、更新检查
│   ├── app.config.js           # 路由表（15 个页面）
│   ├── pages/
│   │   ├── index/              # 启动页（3 秒自动进入我的宝贝）
│   │   ├── pets/               # 我的宝贝（多宠、概览、提醒徽标）
│   │   ├── pet-form/           # 9 步建档 / 编辑
│   │   ├── console/            # 安检操作台（选食物、AI 安检、记饭）
│   │   ├── photo/              # 拍照分析
│   │   ├── history/            # 安检记录 + 健康档案（周报 / 提醒）
│   │   ├── foods/              # 食物库 + 药品
│   │   ├── moments/            # 萌小圈：我的圈子列表 / 建圈 / 邀请码加入
│   │   ├── circle/             # 圈子详情：圈内动态、发帖、邀请码、退出
│   │   ├── comments/           # 动态详情：点赞、评论
│   │   ├── milestones/         # 宠物大事时间线
│   │   ├── profile/            # 个人中心
│   │   ├── about/              # 关于
│   │   ├── legal/              # 隐私政策 / 用户协议
│   │   └── secdemo/            # 内容安全自检页（真实调用 content-check 并展示返回）
│   ├── components/             # AnalyzingOverlay / BrandLoading / BrandModal / PostCard /
│   │                           # PostEditor / ResultSheet / ShareSheet / SkeletonList /
│   │                           # UpdateDialog / WxacodeModal
│   ├── lib/                    # request / auth / api / ai / history / search / update /
│   │                           # share / privacy / phone / constants
│   ├── data/                   # foodDetails.js（食物详情文案）、medicines.js（常用药品）
│   └── config/                 # env.example.js（env.js 本地生成，不入库）
├── cloudfunctions/             # 云函数：login / data / check / analyze-photo / content-check / wxacode
├── supabase/                   # 数据库迁移脚本（按日期命名）
├── docs/                       # 截图、提审材料、设计稿、进度、恢复方案
├── config/                     # Taro 构建配置
└── dist/                       # 构建产物（微信开发者工具指向这里，不入库）
```

> 备注：`src/pages/topic/` 话题聚合页已从 `app.config.js` 路由中移除（公共动态下线后的遗留文件），后续迭代可清理或按需恢复。

---

## 🚀 本地开发

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp src/config/env.example.js src/config/env.js
```

在 `src/config/env.js` 中填写：

```js
export const SUPABASE_URL = 'https://<your-project-ref>.supabase.co'
export const SUPABASE_ANON_KEY = 'sb_publishable_...'   // Supabase 可公开的 publishable key
export const CLOUD_ENV = 'cloudbase-...'                // 微信云开发环境 ID
export const API_BASE = ''                              // 云函数可用后无需配置
```

该文件已列入 `.gitignore`，不会入库。云函数密钥写入 `cloudbaserc.json`（同样不入库，见下）。

### 3. 构建并运行

```bash
npm run build:weapp     # 构建微信小程序（产物在 dist/）
npm run dev:weapp       # 监听模式，改动自动重新编译
npm run build:h5        # 可选：构建 H5 版本
```

用**微信开发者工具**导入项目根目录即可预览（`project.config.json` 中 `miniprogramRoot` 已指向 `dist/`）。

### 4. 部署云函数

云函数环境变量统一在 `cloudbaserc.json` 的 `functions[].envVariables` 中维护：

| 云函数 | 需要的环境变量 |
| --- | --- |
| `login` / `data` | `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY` |
| `check` | `DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL` |
| `analyze-photo` | `DEEPSEEK_API_KEY`、`DEEPSEEK_MODEL`、`DASHSCOPE_API_KEY`、`DASHSCOPE_BASE_URL`、`VISION_PROVIDER`、`VISION_MODEL`、`VISION_TIMEOUT_MS` |
| `content-check` | `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`、`DASHSCOPE_API_KEY`、`DASHSCOPE_BASE_URL`、`VISION_MODEL` |
| `wxacode` | `WX_APPID`、`WX_APPSECRET`、`WXACODE_ENV_VERSION` |

```bash
tcb login
tcb fn deploy login          -e <云环境ID> --force
tcb fn deploy data           -e <云环境ID> --force
tcb fn deploy check          -e <云环境ID> --force
tcb fn deploy analyze-photo  -e <云环境ID> --force
tcb fn deploy content-check  -e <云环境ID> --force
tcb fn deploy wxacode        -e <云环境ID> --force
```

> `content-check` 依赖微信内容安全 openapi 权限（`security.msgSecCheck` / `security.imgSecCheck` / `security.mediaCheckAsync`），缺少权限会报 47001 等错误。

---

## ☁️ 云函数说明

| 函数 | 作用 |
| --- | --- |
| `login` | `wx.login` 的 OpenID → `wx_users` 用户映射，首次自动建档，返回昵称/头像 |
| `data` | 数据代理：宠物 / 食物 / 安检记录 / 个人资料 / 提醒 / 宠物大事，服务端取 `user_id`，客户端不传 |
| `check` | 食物安检：黑名单硬拦截 + DeepSeek 分析（组合宠物档案） |
| `analyze-photo` | 拍照分析：千问 VL 识别食物 + DeepSeek 营养报告 |
| `content-check` | UGC 全链路：文本/图片合规检测、动态/圈子/点赞/评论/举报、昵称与圈子名检测 |
| `wxacode` | 生成小程序码（分享 / 邀请入口） |

---

## 🗄️ 数据库（Supabase）

数据表：`pets`、`foods`、`history`、`wx_users`、`posts`、`post_likes`、`post_comments`、`post_reports`、`circles`、`circle_members`、`circle_join_logs`、`reminders`、`milestones`。

迁移脚本在 `supabase/`，按下列顺序执行（均为可重复执行写法）：

| 顺序 | 文件 | 内容 |
| --- | --- | --- |
| 1 | `000-base-schema.sql` | 基础表 `foods` / `pets` / `history` + RLS 策略 + 游客授权 |
| 2 | `wx-users.sql` | `wx_users` 表 + RLS 默认拒绝客户端直连 |
| 3 | `posts-2026-08-18.sql` | 动态表 `posts` + 匿名读策略 |
| 4 | `circles-2026-08-18.sql` | 圈子 / 成员 / 加入日志，`posts.circle_id` 与圈内 RLS |
| 5 | `tags-reminders-2026-08-18.sql` | `posts.tags` + `reminders` 表 |
| 6 | `likes-comments-2026-08-19.sql` | 点赞 / 评论表与计数列 |
| 7 | `milestones-2026-08-19.sql` | 宠物大事时间线 |
| 8 | `reports-2026-08-19.sql` | 举报表 + `posts.report_count` |
| 9 | `001-foods-seed.sql` | 食物库初始数据（118 条，含 18 项核心黑名单标记） |
| 10 | `002-grants.sql` | 为 anon / authenticated / service_role 补齐表权限（新项目必需） |
| 11 | `003-v1.2-upgrade.sql` | v1.2：`pets.allergies` 专属忌口 + 提醒推送字段与推送流水表 |

> 已实测：从空库按上述顺序执行后，游客可直连读写自己的档案，云函数可读写全部表（service_role）。

---

## 🛡️ 内容安全链路（发布类操作）

```text
客户端发布
  → 本地敏感词（sensitive.js：色情低俗 / 违法 / 算命迷信 / 抽奖诈骗）
  → 微信 msgSecCheck v2（scene=3 论坛，违规判定看 result.suggest 而非顶层 errcode）
  → 图片 imgSecCheck v1 同步（≤1MB 且 ≤750×1334，客户端 Canvas 等比压缩）
  → 同步检测不可用时 mediaCheckAsync 异步兜底，但**不因此放行**
  → qwen-vl-max 视觉复核（擦边 / 性暗示 / 低俗 / 违法 / 迷信 / 抽奖）
  → 通过后写入 Supabase；图片转存公共桶，返回永久 URL
```

举报：`post_reports` 去重记录，`posts.report_count` 累计，满 3 次自动隐藏。

---

## 📌 版本与已知状态

**v1.2.0 更新内容**（`src/lib/update.js`）：

- 免建档极速安检：首页可用「通用狗狗 / 通用猫咪」直接查食物或拍照，建完档自动补存这次记录
- 新增「🏷️ 拍配料表」模式：拍包装背面配料表，AI 扫木糖醇 / 洋葱粉 / 高钠等隐形雷区
- 结果页给「建议份量」，支持一键把某项设为毛孩子的专属忌口，下次安检本地直接标红
- 食物库没有的食物也能查：输入名字「直接安检」（单次最多 8 项）
- 红牌新增「已经误食了？」分级应急指引（本地确定性知识库）+ 一键复制就医信息卡
- 健康提醒支持「✓ 打卡」，打完全自动算下次到期，疫苗/体检可顺手记到宠物大事
- 本周营养报告可一键分享到萌小圈
- UI 升级：全局语义色令牌（18 个 CSS 变量）、按压反馈、弹层进场动效、结果条目错峰淡入

**v1.1.0 更新内容**（历史）：

- 新增「萌小圈」：邀请制熟人圈子，圈内动态仅成员可见
- 动态支持点赞、评论与 `#话题#`，发布内容自动安全检测
- 新增「宠物大事」时间线（支持配图）
- 每周营养报告 + 手动记饭
- 疫苗 / 驱虫 / 体检提醒
- 全面提速：页面秒开、骨架屏、切换更流畅

**已知问题 / 待办**：

- [x] ~~Supabase 项目不可用~~ → 已迁移到新项目 `kvavcqttfbfmnhqijjoq` 并验证
- [x] ~~云函数需重新部署~~ → 6 个云函数已用新配置重部署，check 函数实测通过
- [ ] **小程序需要重新上传并发布新版本**：`src/config/env.js` 是打包进客户端的，旧线上版本仍指向旧库（游客模式会失败）
- [ ] **微信云开发环境 2026-12-10 到期**，需续费
- [ ] 旧数据（用户/宠物/记录/动态）未迁移，新库从空数据开始
- [x] ~~GitHub 旧账号弃用~~ → 已新建公开仓库 [Lier128/pawtology-miniprogram](https://github.com/Lier128/pawtology-miniprogram)，完整提交历史已推送
- [ ] 提审材料：备案、服务类目、真机验收（见 `docs/提审材料.md`）
- [ ] `src/pages/topic/` 为已下线功能的遗留页面
- [ ] README 截图为早期版本

---

## ⚠️ 免责声明

AI 识别与分析结果仅供参考，不能替代兽医诊断。拿不准的食物请先查证再喂，出现异常请及时就医。

---

**Pawtology · 给毛孩子的每顿饭把关**
