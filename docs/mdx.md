# 笔记扩展格式

书室支持 Markdown 与 MDX。现有已发布文章已统一迁移为 `.mdx`，统一走同一套 MDX 管线（slug 仍是去掉扩展名的文件名）；`posts/**/*.md` 仍可被 Velite 收录为纯 Markdown，但只有 `.mdx` 支持直接写 React 组件与原生 SVG。

## 行内高亮

- Obsidian 风格：`==高亮文字==`
- 构建期转成原生 `<mark>`，可在其中嵌套行内代码、行内公式、强调与链接：`==``git add -A``==`、`==含 $\lambda$ 的高亮==`、`**==强调==**`
- 代码块、行内代码、数学公式里的 `==` 不会被误处理；不成对的 `==` 保持原样
- 样式使用 `--ember` 混合色，自动适配明暗主题

## 数学（MathJax 4）

- 行内：`$E = mc^2$`、`$\mathbb{R}^{m \times n}$`
- 块级：`$$ … $$`
- 代码围栏 ```` ```latex ```` / ```` ```tex ```` 渲染为独立公式（仅数学模式，不支持 `\documentclass` 等文档级 LaTeX；这类围栏保留为代码块）
- 构建期在 Velite 中直接调用 MathJax 4 的 TeX→SVG 实现，输出自包含 SVG，浏览器不加载 MathJax 运行时
- 已启用 TeX 包：`base` `ams` `mathtools` `newcommand` `configmacros` `autoload` `require` `textmacros` `textcomp` `mhchem` `physics` `cases` `cancel` `boldsymbol` `color` `html` `unicode` `upgreek` `gensymb` `units` `bbox` `centernot` `braket` `verb` `empheq` `enclose` `amscd` `bussproofs` `extpfeil` `action` `setoptions` `tagformat` `noundefined`
- 无法解析的公式回退显示原始 TeX；宽公式在 760px 破栏内横向滚动

## Mermaid（Pele）

````md
```mermaid caption="渲染管线"
flowchart LR
  A["MDX"] --> B["Velite"]
```
````

- 使用 [Pele](https://github.com/obsidianmd/pele)（`pele` 1.13）在 Velite 构建期把 Mermaid 语法同步渲染成 SVG；浏览器不加载 Mermaid 运行时
- Pele 输出使用 CSS 变量着色（`--pele-bg`、`--pele-fg`、`--pele-surface`、`--pele-accent` 等），在 `.reading-diagram-canvas` 上映射到阅读室 token，明暗主题切换时无需重新渲染
- 图表带 `− / 100% / +` 缩放控件，默认按原始宽度居中、超出视口可横向滚动；解析失败时保留源码代码块

## Sandbox（任意 HTML / SVG / JS）

````md
```sandbox title="SVG 滑块" caption="独立脚本" height=320
<svg viewBox="0 0 360 180">…</svg>
<input id="amp" type="range" min="8" max="70" value="42">
<script>…</script>
```
````

- 渲染在 `iframe srcdoc`，`sandbox="allow-scripts allow-forms allow-popups"`，无 `allow-same-origin`，脚本无法读取主页面
- iframe 内注入当前明暗主题的 token，内容可写任意 HTML/SVG/JS
- 通过 `postMessage` 汇报 `document.body.scrollHeight` 自动调整高度（120–1600px）；「重置」会重新载入示例
- 也可直接在 `.mdx` 中写 `<Sandbox code={String.raw`…`} title="…" caption="…" />`
- 代码围栏语言写 `html sandbox` 或 `sandbox` 都行；` ```html sandbox ` 中 `sandbox` 是 meta 标记

## 原生 React SVG 组件

在 `.mdx` 里直接写 `<VectorLab />`。组件写在自己的 `.tsx` 中（示例见 `src/components/blog/widgets.tsx`），导入后注册到 `src/components/blog/mdx-components.tsx` 的 `mdxComponents` 对象。适合和 prose 深度绑定的定制交互：滑块、状态切换、SVG 指针事件、图表等，和文章共用 SSR、配色与字体。

## HTML-in-Canvas

```mdx
<CanvasStage title="VectorLab in canvas" caption="Chrome 157+ 用 canvas 绘制，其余回退 DOM。" height={380}>
  <VectorLab />
</CanvasStage>
```

- 支持 HTML-in-Canvas API 的浏览器（Chrome 157+，`canvas.content === "drawable"` 且存在 `ctx.drawElementImage`）中，DOM 子树由 canvas 以 DPR 绘制，保留选择、命中测试与无障碍树
- 不支持的浏览器回退为普通 DOM 容器，交互不受影响；图框右上角显示当前渲染器
- 背景：WICG HTML-in-Canvas 规范；PixiJS 8.19 已内置 `HTMLSource`，本项目只用原生 2D context

## 直接写在 MDX 里的组件

| 组件 | 用途 | 属性 |
|---|---|---|
| `MathSvg` | 构建期公式 | 由 remark 插件生成，无需手写 |
| `Mermaid` | Mermaid 语法 / Pele SVG | `svg`、`caption`（由围栏插件生成，无需手写） |
| `Sandbox` | 隔离 HTML/SVG/JS | `code`、`title`、`caption`、`height` |
| `CanvasStage` | HTML-in-Canvas 渐进增强 | `children`、`title`、`caption`、`height` |
| `VectorLab` | 示例 React SVG 组件 | 无（可复制为自定义组件模板） |

## 排版约定

- 正文保持 `640px`、16px/28px；公式、Mermaid、Sandbox、CanvasStage 与代码/表格一起在 ≥900px 时破栏到 `760px`
- 图框只用上下两条 hairline，不使用玻璃卡片；工具栏为 mono 11px 小字与 28px 按钮
- `figcaption` 使用 mono 11.5px 的 `--ink-3`，居中小字
- 主题颜色全部走 `--page` / `--panel` / `--ink*` / `--ember` / `--hairline`
- 交互控件保留键盘焦点样式；缩放过渡在 `prefers-reduced-motion` 下关闭
- 表格超出容器宽度时可横向滚动（触摸 / 鼠标按住拖动 / 滚动条 / 聚焦后用方向键），两端渐隐提示；全站滚动条统一为细圆角 token 色（Firefox 走 `scrollbar-width: thin`，Chromium/Safari 走自定义 `::-webkit-scrollbar`）
