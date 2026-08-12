# Tiny Room 技术栈

## 定位

个人博客 + 画廊 + 美食地图。每篇文章是可交互的视觉体验，博客首页是 canvas 绘制的"河流"。

---

## 基础架构

| 层面 | 选型 | 说明 |
|------|------|------|
| 框架 | **Next.js 16 (App Router)** | RSC + SSR，Turbopack dev |
| 语言 | **TypeScript** | 全栈类型安全 |
| 样式 | **Tailwind CSS 4** + 手写 CSS | globals.css 承载沉浸页视觉（暗房/河流） |
| 包管理 | **Bun** | `packageManager` 已锁定 |
| 部署 | Vercel | 见 `docs/` |

---

## 内容层

| 选型 | 说明 |
|------|------|
| **Markdown** | `content/posts/*.md`，文件名即 slug（小写、空格转连字符） |
| **Velite** | MD → 类型安全数据层，编译时生成 `.velite/` |
| **Frontmatter** | 标题、日期、标签、状态（publish/draft） |

---

## 数据 & 存储

| 选型 | 用途 |
|------|------|
| **Postgres (Neon)** | Serverless Postgres |
| **Drizzle ORM** | TypeScript-native，schema 在 `src/lib/db/schema.ts`，`db:push` 同步 |
| **Cloudflare R2** | 图片对象存储；上传走预签名 URL（尺寸/类型白名单限制） |
| **Better Auth** | GitHub OAuth 单用户登录，管理后台鉴权 |

---

## 动效 & 视觉

| 工具 | 用途 |
|------|------|
| **GSAP** | 河流相机 tween、暗房胶片 transport、文章入场/返回动画 |
| **Lenis** | 全局丝滑滚动 |
| **Canvas 2D** | 河流主渲染（相机变换 + 采样绘制，单 rAF 循环） |

---

## 路由结构

```
src/app/
├── (public)/
│   ├── blog/            # 河流首页 + 文章页（静态生成，slug 统一解码匹配）
│   ├── gallery/         # 暗房胶片浏览（开发环境空库时展示演示数据）
│   └── foodmap/         # 高德地图 + 餐厅列表
├── (admin)/             # 管理后台（客户端鉴权重定向 + API 服务端鉴权）
└── api/
    ├── auth/            # Better Auth
    ├── gallery/         # items（公开=已发布裁剪字段）、items/admin、albums、upload
    └── restaurants/     # CRUD
```

---

## 工程实践

| 项 | 现状 |
|------|------|
| Lint/Format | **Biome**（`bun run lint`），pre-commit 经 lint-staged 自动检查 |
| 类型 | `tsc --noEmit`（`bun run typecheck`） |
| 测试 | **Vitest** 纯函数单测（`bun run test`）：rolls 分组、slug 解码、fit 相机、工具函数 |
| CI | GitHub Actions：lint + typecheck + test（`.github/workflows/ci.yml`） |
| 环境变量 | `.env.local` 不入库（已从 git 移除跟踪），`requiredEnv` 启动即失败 |

---

## 性能要点

- 河流 canvas DPR 上限 1.25，tab 隐藏时跳过绘制
- 暗房每帧双图（mono + color）同 URL 并行加载，develop 波纹等颜色图层解码
- 图片一律 Next Image（R2/picsum 白名单 remotePatterns）
- 文章页静态生成，滚动驱动动画

---

## 参考

- [Next.js](https://nextjs.org)
- [Velite](https://velite.js.org)
- [Drizzle](https://orm.drizzle.team)
- [Better Auth](https://better-auth.com)
- [GSAP](https://gsap.com)
- [Lenis](https://github.com/darkroomengineering/lenis)
