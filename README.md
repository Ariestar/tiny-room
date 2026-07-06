# Tiny Room

个人博客。文章用 MDX 编写，支持交互式视觉体验。

## 技术栈

- **框架** Next.js 16 (App Router, Turbopack)
- **语言** TypeScript 6
- **样式** Tailwind CSS 4
- **内容** Velite + Markdown
- **数据库** Neon Postgres + Drizzle ORM
- **认证** Better Auth + GitHub OAuth
- **存储** Cloudflare R2
- **动效** GSAP + ScrollTrigger + Lenis
- **地图** 高德 JS API
- **代码质量** Biome
- **部署** Vercel

## 启动

### 前置条件

- [Bun](https://bun.sh) >= 1.3
- [Neon](https://neon.tech) 数据库（或本地 Postgres）
- GitHub OAuth App（用于后台登录）

### 安装

```bash
bun install
```

### 配置环境变量

复制 `.env.example` 并填入实际值：

```bash
cp .env.example .env.local
```

必填项：

| 变量 | 说明 |
|------|------|
| `DATABASE_URL` | Neon Postgres 连接串 |
| `BETTER_AUTH_SECRET` | 随机字符串，`openssl rand -hex 32` 生成 |
| `BETTER_AUTH_URL` | 站点 URL，本地开发填 `http://localhost:3000` |
| `GITHUB_ID` | GitHub OAuth App Client ID |
| `GITHUB_SECRET` | GitHub OAuth App Client Secret |

可选项（按需填写）：

| 变量 | 说明 |
|------|------|
| `R2_ACCOUNT_ID` | Cloudflare R2 账户 ID |
| `R2_ACCESS_KEY_ID` | R2 Access Key |
| `R2_SECRET_ACCESS_KEY` | R2 Secret Key |
| `R2_BUCKET_NAME` | R2 Bucket 名称 |
| `R2_PUBLIC_URL` | R2 公开访问 URL |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis URL |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis Token |
| `NEXT_PUBLIC_AMAP_KEY` | 高德地图 JS API Key |

### 初始化数据库

```bash
bun db:push
```

### 开发

```bash
bun dev
```

访问 http://localhost:3000

### 构建

```bash
bun run build
bun start
```

## 命令

| 命令 | 说明 |
|------|------|
| `bun dev` | 启动开发服务器（Turbopack） |
| `bun run build` | 构建生产版本（Velite + Next.js） |
| `bun start` | 启动生产服务器 |
| `bun lint` | 代码检查 |
| `bun lint:fix` | 自动修复 |
| `bun db:push` | 推送 schema 到数据库 |
| `bun db:migrate` | 运行迁移 |
| `bun db:generate` | 生成迁移文件 |
| `bun db:studio` | 打开 Drizzle Studio |

## 项目结构

```
content/posts/       MDX/Markdown 博客文章
src/
├── app/             Next.js 路由
│   ├── (public)/    公开页面（博客、地图、相册）
│   ├── (admin)/     后台管理（认证保护）
│   └── api/         API 路由
├── components/
│   ├── animation/   动效（Lenis, GSAP, ScrollReveal）
│   ├── layout/      布局组件
│   └── ui/          基础 UI
├── lib/
│   ├── auth/        Better Auth 配置
│   ├── db/          Drizzle schema + 连接
│   └── utils/       工具函数
└── styles/          Tailwind 全局样式
```

## 写文章

在 `content/posts/` 下新建 `.md` 文件：

```markdown
---
tags:
  - 标签1
  - 标签2
created: 2026-01-01 12:00:00
status: publish
---

文章内容...
```

`status: publish` 的文章会出现在博客列表。标题取自文件名。

## License

MIT
