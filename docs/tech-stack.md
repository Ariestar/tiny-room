# Tiny Room 技术栈

## 定位

个人博客，每篇文章是可交互的视觉体验。滚动即叙事，文字即设计元素。

---

## 基础架构

| 层面 | 选型 | 说明 |
|------|------|------|
| 框架 | **Next.js 15 (App Router)** | RSC + SSR + ISR |
| 语言 | **TypeScript** | 全栈类型安全 |
| 样式 | **Tailwind CSS 4** | 原子化 CSS，CSS 变量驱动主题 |
| 包管理 | **Bun** | 包管理 + 脚本执行，安装速度比 pnpm 快 5x+ |
| 部署 | **Vercel** | 边缘部署 |

---

## 内容层

| 选型 | 说明 |
|------|------|
| **MDX** | 博客内容格式，可嵌入任意 React 组件（3D 场景、交互图表、动画） |
| **Velite** | MDX → 类型安全数据层，编译时处理，替代 Contentlayer（已停维） |
| **Frontmatter** | 元数据走 YAML（标题、日期、标签、封面、自定义布局） |
| **Git 驱动** | 内容即代码，提交即发布 |

---

## 数据库 & 存储

| 选型 | 用途 |
|------|------|
| **Neon (Postgres)** | Serverless Postgres，数据库分支便于开发，Postgres 全功能（全文搜索、JSONB） |
| **Drizzle ORM** | TypeScript-native，无代码生成，bundle 小（~50KB），性能优于 Prisma ~10x |
| **Cloudflare R2** | 图片 / 文件对象存储 |
| **Upstash Redis** | 缓存 + 速率限制 |

---

## 认证

| 选型 | 说明 |
|------|------|
| **Better Auth** | 轻量，单用户管理后台 |
| **GitHub OAuth** | 唯一登录方式 |

---

## 动效 & 视觉

### 滚动

| 工具 | 用途 |
|------|------|
| **Lenis** | 丝滑物理滚动（~3KB） |
| **GSAP ScrollTrigger** | 滚动驱动动画：pin、scrub、timeline 联动 |

### 动画

| 工具 | 用途 |
|------|------|
| **GSAP** | 复杂时间轴动画、页面转场、序列动画 |
| **Motion** | React UI 微交互、布局动画、手势 |
| **Theatre.js** | 可视化时间轴编辑器，GUI 调参导出到代码 |
| **Rive** | 矢量交互动画：loading、状态图标、微交互 |

### 3D / WebGL / Shader

| 工具 | 用途 |
|------|------|
| **React Three Fiber** | 声明式 3D 场景 |
| **Drei** | R3F 工具集：粒子、后处理、环境光、材质 |
| **r3f-scroll-rig** | 2D 页面与 3D 场景绑定同一滚动轴 |
| **自定义 GLSL Shader** | 背景流体、转场溶解、文字扭曲、噪声地形 |

### 创意排版

| 工具 | 用途 |
|------|------|
| **Pretext** | 纯算术文本测量与排版，15KB 零依赖 |
| 应用场景 | 文字环绕 3D 物体、杂志式分栏、创意 text-wrap、动态断行 |

---

## 交互叙事模型

```
用户滚动
  → Lenis 物理滚动手感
    → GSAP ScrollTrigger 锚定触发点
      → 文字淡入 / 3D 旋转 / Shader 渐变 / 图表绘制 / Pretext 重排
```

每篇 MDX 文章可声明自己的滚动脚本和嵌入组件，文章即作品。

---

## 项目结构

```
tiny-room/
├── content/
│   ├── posts/            # MDX 博客文章
│   └── pages/            # MDX 独立页面
├── src/
│   ├── app/              # Next.js App Router 路由
│   ├── components/
│   │   ├── ui/           # 基础 UI（按钮、卡片、对话框）
│   │   ├── animation/    # 动效封装（Lenis provider、GSAP hooks、转场）
│   │   ├── three/        # R3F 场景组件（hero、背景、交互物件）
│   │   ├── mdx/          # MDX 可嵌入组件（代码块、图表、交互演示）
│   │   └── layout/       # 页面布局骨架
│   ├── shaders/          # .glsl / .frag / .vert 文件
│   ├── lib/
│   │   ├── db/           # Drizzle schema + 查询
│   │   ├── auth/         # Better Auth 配置
│   │   ├── content/      # Velite 配置 + MDX 工具
│   │   └── utils/        # 通用工具函数
│   └── styles/           # Tailwind 配置 + CSS 变量 + 字体
├── drizzle/              # migrations
├── public/
│   ├── images/
│   ├── fonts/
│   └── models/           # .glb / .gltf 3D 模型
└── docs/
```

---

## 开发工具

| 工具 | 用途 |
|------|------|
| **Biome** | Lint + Format（替代 ESLint + Prettier，更快） |
| **Vitest** | 单元测试 |
| **Playwright** | E2E 测试 |
| **Lighthouse CI** | 性能回归监控 |
| **Vercel Analytics** | Core Web Vitals |

---

## 性能策略

- 3D 懒加载：R3F Canvas 仅在视口可见时挂载
- Shader 按路由 code-split：`next/dynamic` 动态导入
- 图片：Next.js Image + R2 CDN + AVIF 优先
- 字体：`next/font` 本地加载，可变字重
- Bundle：GSAP 按插件导入，tree-shake 未用模块
- 渲染：静态内容 ISR + 边缘缓存，动态数据 RSC streaming
- 移动端：3D 场景降级为 2D 动画或静态图，节省 GPU

---

## 参考

- [Awwwards Interactive Websites](https://www.awwwards.com/websites/web-interactive/)
- [Scrollytelling Developer Guide](https://www.denisbouquet.com/what-is-scrollytelling/)
- [Next.js + Lenis + GSAP 2026](https://devdreaming.com/blogs/nextjs-smooth-scrolling-with-lenis-gsap)
- [Pretext Demos](https://pretext.cool/)
- [Scroll-Driven Storytelling Tools](https://www.denisbouquet.com/tools-for-scroll-driven-storytelling/)
- [Lenis](https://github.com/darkroomengineering/lenis)
- [Theatre.js](https://github.com/theatre-js/theatre)
- [Rive](https://rive.app/)
- [React Three Fiber](https://docs.pmnd.rs/react-three-fiber)
- [Pretext](https://github.com/chenglou/pretext)
