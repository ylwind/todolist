# Clearlist · Supabase 待办清单

基于 **React + TypeScript + Vite + Supabase** 构建的云端待办清单应用，内置用户登录/注册、行级安全数据隔离（RLS）与多端实时同步。

## 核心功能

- **用户认证（Supabase Auth）**：支持邮箱密码注册、登录、会话持久化与退出登录。
- **数据安全隔离（PostgreSQL RLS）**：每个用户仅可查询、创建、编辑、删除自己的待办事项。
- **实时同步（Supabase Realtime）**：同一账号在多标签页或多设备打开时，任务变动自动实时同步。
- **完整任务管理**：支持优先级（高/中/低）、截止日期与逾期提示、备注、双击行内编辑、状态/优先级筛选、关键词搜索、一键清理已完成与删除撤销。
- **零配置本地演示模式**：在填入 Supabase 密钥前，可一键进入本地演示模式体验完整交互。

## 快速开始（3 步接入 Supabase）

### 1. 初始化数据库表与安全策略

登录 [Supabase Dashboard](https://supabase.com/dashboard)，打开项目左侧的 **SQL Editor**，将 [`supabase/schema.sql`](./supabase/schema.sql) 的全部内容粘贴并点击 **Run** 执行。

> 提示：如果希望注册后无需验证邮箱即可直接登录，可在 Supabase Dashboard -> **Authentication -> Providers -> Email** 中关闭 **Confirm email**。

### 2. 配置环境变量

复制环境变量模板并填入你的 Project URL 与 Anon Public Key（位于 Supabase Dashboard -> **Project Settings -> API**）：

```bash
cp .env.example .env
```

编辑 `.env`：

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
```

> 也可以不创建 `.env`，直接启动应用后点击页面右上角的 **配置 Supabase** 按钮在浏览器中输入密钥。

### 3. 安装依赖并启动

```bash
npm install
npm run dev
```

## 项目结构

```text
├── supabase/
│   └── schema.sql              # 数据库表结构、触发器、RLS 策略与 Realtime 配置
├── src/
│   ├── components/
│   │   ├── AuthView.tsx        # 登录 / 注册界面
│   │   ├── TodoWorkspace.tsx   # 主工作区（列表、筛选、实时同步）
│   │   ├── TodoComposer.tsx    # 新建待办输入栏
│   │   ├── TodoItem.tsx        # 单个任务行与行内编辑
│   │   └── SupabaseConfigModal.tsx
│   ├── lib/
│   │   ├── supabase.ts         # Supabase 客户端初始化与配置管理
│   │   ├── todoService.ts      # Auth 与 CRUD 服务封装
│   │   └── demoStore.ts        # 本地演示存储
│   ├── types/todo.ts
│   ├── App.tsx
│   └── index.css
├── .env.example
└── package.json
```
