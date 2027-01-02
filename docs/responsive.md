# Tiny Room · 响应式契约

目标：新页面只选布局积木，不重新发明断点和尺寸，移动端、平板、桌面一次适配。

## 令牌

| 令牌 | 值 | 用途 |
|---|---|---|
| `--gutter` | `clamp(16px, 5vw, 36px)` | 全站左右呼吸位 |
| `--folio-width` | `min(100% - 2*gutter, 1080px)` | 首页、索引、关于共用版心 |
| `--tap-size` | `44px` | 可点击区域最小高度 |
| `--chrome-height` | `clamp(64px, 5vw, 76px)` | 顶栏高度基准 |
| 正文 | 16px / 28px / 640px 版心 | 阅读室与说明文字 |
| 正文标题 | `text-wrap: balance` / `pretty` | 中文换行规则 |

## 三个断点

- `560px`：手机竖屏（单列、底部操作可拇指触达、常显关键标签）。
- `860px`：窄平板 / 横屏手机（双列压成单列，画布高度降低，取消精确定位交互）。
- `1100px`：桌面收窄（侧栏、目录、绘图面板收起或上下排列）。

超过 1100px 只做流式缩放，不再新增断点；确需局部调整时使用容器查询 `@container`，不写页面级媒体查询。

## 基础规则

- `html, body`, `main`, `article`, `section`, `aside` 设 `min-width: 0`；`html, body { overflow-x: clip }`，任何子元素都不允许造成整页横向滚动。
- 新组件宽度只用 `100%`、`var(--folio-width)` 或 CSS Grid `minmax(0, 1fr)`；禁止固定像素宽。
- 画布组件：父容器提供尺寸，`ResizeObserver` 重算，DPR 上限 2，`IntersectionObserver` 离屏暂停，`prefers-reduced-motion` 只画静态一帧。
- 触屏：可点击元素最小 44×44；悬停才出现的文字/操作必须有触屏替代；装饰画布 `pointer-events: none`，交互用 `window` 指针监听或显式按钮。
- 视口：`viewport-fit=cover` + 顶栏 `env(safe-area-inset-*)`，适配刘海与底部手势条。
- 字体：标题 `clamp()`，正文不随视口放大到超过 20px；中文标题必须 `text-wrap: balance`。

## 验证矩阵

每次改版至少过一遍：

| 宽度 | 设备 | 检查 |
|---|---|---|
| 320 | 小屏手机 | 无横向滚动、标题不溢出、按钮 ≥44px |
| 390 | 常见手机 | 首页折页、索引字阵、文章流场、关于树草 |
| 768 | 平板竖屏 | 单列切换、画布比例 |
| 1024 | 平板横屏 / 小笔记本 | 目录与侧栏收起 |
| 1440 | 桌面 | 1080 版心、画布清晰度 |

深浅主题 × 鼠标 / 触屏 × 减少动效十字交叉抽查；`document.documentElement.scrollWidth <= innerWidth` 为硬指标。
