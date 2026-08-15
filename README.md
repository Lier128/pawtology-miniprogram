# 🐾 它食日记（Pawtology）

> 给毛孩子的每顿饭把关 · 微信小程序

它食日记是一款宠物饮食安全查询小程序：**黑名单直接拦，拿不准的交 AI 帮你分析**。为宠物建立档案后，选想喂的食物或拍下一顿饭，几秒钟就能得到「能不能吃」的红黄绿三档结论，并自动保存安检记录。

<p align="center">
  <img src="docs/screenshots/01-启动页.png" width="150" alt="启动页" />
  <img src="docs/screenshots/02-我的宝贝.png" width="150" alt="我的宝贝" />
  <img src="docs/screenshots/03-食物库.png" width="150" alt="食物库" />
  <img src="docs/screenshots/04-个人中心.png" width="150" alt="个人中心" />
  <img src="docs/screenshots/05-安检记录.png" width="150" alt="安检记录" />
  <img src="docs/screenshots/06-新建档案.png" width="150" alt="新建档案" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Taro-4.x-125656" alt="Taro" />
  <img src="https://img.shields.io/badge/React-18-blue" alt="React" />
  <img src="https://img.shields.io/badge/微信小程序-云开发-07c160" alt="微信小程序" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e" alt="Supabase" />
</p>

---

## ✨ 功能特性

- **宠物档案**：9 步建档向导，记录品种、体重、健康情况与性格，支持头像上传
- **安检操作台**：选择想喂的食物，返回 🔴 不能吃 / 🟡 要谨慎 / 🟢 可以吃 三档结论
  - 18 项明确有害食物**硬编码直接拦截**，不依赖 AI，稳定又免费
  - 黑名单之外的食物交给 **DeepSeek** 结合宠物档案给出分析与理由
- **拍照分析**：拍下这顿饭，**千问 VL** 自动识别食物，再结合档案输出整体营养建议（照片即传即删）
- **历史记录**：每次安检自动保存，按天回看，随时复盘
- **食物库**：100+ 常见食物与常用药品分类查询
- **个人中心**：头像昵称、账号设置、隐私政策与用户协议入口
- **微信登录**：静默登录，每个用户数据独立；网络异常自动兜底游客模式

## 🛠️ 技术栈

| 层 | 技术 |
| --- | --- |
| 框架 | Taro 4（React 18）跨端框架 |
| 平台 | 微信小程序 + 微信云开发（云函数 / 云存储） |
| 数据库 | Supabase（PostgreSQL） |
| AI | DeepSeek（安检分析）+ 阿里云百炼·千问 VL（拍照识别） |
| 样式 | Sass，深青 `#125656` + 暖橙 `#E8722A` 品牌色 |

## 📁 项目结构

```text
├── src/                    # 小程序源码（Taro React）
│   ├── pages/              # 页面：启动、宝贝、操作台、建档、历史、拍照、食物库、个人中心、关于、协议
│   ├── components/         # 公共组件（安检结果弹层等）
│   ├── lib/                # 请求、登录、AI、历史、搜索等逻辑
│   ├── data/               # 食物详情、药品数据
│   └── config/             # 环境配置（本地文件，不入库）
├── cloudfunctions/         # 云函数：login / data / check / analyze-photo
├── supabase/               # 数据库迁移脚本
├── docs/                   # 提审材料、隐私政策、截图等
└── config/                 # Taro 构建配置
```

## 🚀 本地开发

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制 `src/config/env.example.js` 为 `src/config/env.js`，填入 Supabase 公钥与云环境 ID（该文件已被 `.gitignore` 排除，不会入库）。

云函数所需的密钥（Supabase Service Role Key、DeepSeek / 千问 API Key）写入 `cloudbaserc.json` 后部署到微信云开发（同样不入库）。

### 3. 构建并运行

```bash
npm run build:weapp     # 构建微信小程序（产物在 dist/）
npm run dev:weapp       # 监听模式，改动自动重新编译
```

用**微信开发者工具**导入项目根目录即可预览（`miniprogramRoot` 已指向 `dist/`）。

### 4. 部署云函数

```bash
tcb fn deploy login -e <云环境ID> --force
tcb fn deploy data -e <云环境ID> --force
tcb fn deploy check -e <云环境ID> --force
tcb fn deploy analyze-photo -e <云环境ID> --force
```

> 也支持构建 H5 版本：`npm run build:h5`

## ☁️ 云函数说明

| 函数 | 作用 |
| --- | --- |
| `login` | 微信 OpenID → 用户映射（首次自动建档） |
| `data` | 宠物 / 安检记录 / 食物库的数据代理（服务端取 user_id，客户端不传） |
| `check` | 食物安检：黑名单拦截 + DeepSeek 分析 |
| `analyze-photo` | 拍照分析：千问 VL 识别 + DeepSeek 营养报告 |

## ⚠️ 免责声明

AI 识别与分析结果仅供参考，不能替代兽医诊断。拿不准的食物请先查证再喂，出现异常请及时就医。

---

**Pawtology · 给毛孩子的每顿饭把关**
