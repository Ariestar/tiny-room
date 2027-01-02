# Tiny Room · 河边的小屋

河岸不是首页顶部的一张插画，而是贯穿房间的同一处风景。天空和云在导航后面，房屋、码头和面摊接入页面，水面渐渐淡进正文；进入书室和暗房后，河岸仍留在页尾或底边。亮色与暗色保持同一套构图，切换时房屋和水岸不移动。

## 首页：会动的河岸

- 云层独立横向流动，水光闪烁，空船轻轻起伏，灯笼和窗灯在夜间亮起。`prefers-reduced-motion` 下停止环境动画。
- 点击水面、拖动或聚焦后用左右键划船，小船平滑驶向目标位置，没有收集、计数或完成弹窗。
- 小屋连到暗房，面摊连到味觉图，水面通往笔记河。桌面悬停或键盘聚焦物件时显示名称，触屏保留顶部文字导航。
- 插画下方直接延续真实已发布笔记，日期靠右。文字区与水面叠合，链接只在文字本身接收点击，不会挡住划船。

## 风景与笔记河

- 天空、云、河岸、小船分别输出素材；首页像素画以 512 宽度坐标绘制，运行时使用 `image-rendering: pixelated`。
- 笔记河不再程序化拼装小图标，改为**真实图像 → 浏览器端索引像素画**，与首页插画并存为两种房间语言。
- 底图是固定打包的河岸摄影 `public/images/river-source.jpg`（Picsum #164 / Unsplash，作者 Linh Nguyen，Unsplash License），构建与运行均不调用生图服务。
- `src/components/river/photo-scene.ts` 把照片采样成 192×120 的索引底版：16 色主调色板由原图 median-cut 得到（保留真实色相，避免失真），最近邻映射后再做两遍孤立噪点清理。
- 浅色与深色共用同一张索引底版，只按槽位换色：深色每个槽位保持色相角色但压入月光石板 / 青色范围，构图和色块分区完全一致，不再有 Bayer 抖动。
- 不再区分字符 / 像素模式；画布缓冲宽度固定 192 格，直接逐格采样索引底版写入 `ImageData`，不做带缩放的 `drawImage`，再经 `image-rendering: pixelated` 放大到视口。船、水痕、倒影与水面闪点都落在同一像素网格。
- 船队共 7 种，按文章下标 `i % 7` 循环；同一时间最多出现 2 只，相邻文章总是不重复：
  - `boat-launch.png`、`boat-skiff.png`：从原照片抠出的红白敞篷船与白色小艇。
  - `boat-narrowboat.png`、`boat-rowboat.png`、`boat-taxi.png`、`boat-rescue.png`、`boat-fishing.png`：来自 [Mint CC0 透明 PNG 船库](https://mint.gg/free-3d-models/png/collection/boats-yachts-vessels) 的窄船、木划艇、水上出租车、救援艇和渔船；裁掉透明边并做纵向压缩以贴合原图透视。
  - 7 种船全部水平翻转成船头朝左，与河水流向一致。
  - 所有船与河面共用同一 16 色主调色板，不加墨色描边，靠色块、暗影与水痕从水面分离出来。
- 底图 `public/images/river-source.jpg` 已用泊松克隆去除原船，作为临时无船背景；如用外部生图模型得到更干净的版本，直接覆盖同名同尺寸图片即可，无需改代码。
- 可见窗口 `d ∈ [-0.8, 1.2)` 内最多 2 条船，深度从远端河道 `t = 0.04` 连续映射到近景 `t = 0.96`：滚动推进游标时，新船从河道尽头（右上远处）淡入，沿途驶向左下近景并放大，旧船在近景淡出。每条船按文章下标分配不同横向航道，并叠加各自的正弦漂移，不再共用一条固定轨迹。窗口两端各做 0.16 的透明度淡入淡出。
- 船的大小按原图透视关系统一计算：`width = 0.5 × (v − 0.396) × 画面宽度`，最小约 78px，并随页面缩放同步放大；保持船头朝左正立绘制，不旋转，保留船尾水痕、水面暗影、年份色反光和选中光晕。
## 书室：互动文章与扩展格式

以 [cuvii《字体排版》](https://cuvii.dev/notes/zh/typography/) 的实测尺度为准：

- 正文与标题统一为 Inter + 系统中文字体；正文 16px / 28px / 400，版心宽 640px。
- 页面标题 32px、600、行高约 1.15；正文里的小标题 20px / 28px、600、上方 64px 下方 12px；三级标题 18px / 28px，上方 40px。
- 左侧目录固定 184px，链接 13px，窄于 1080px 收起；无目录时版心居中。
- 代码块、表格、独立图片、公式、Mermaid、Sandbox 与 CanvasStage 在宽屏扩展至 760px，左右各破栏 60px；窄屏保持 100% 宽并自行横向滚动。
- 表格只有横向分隔线、表头浅底、左对齐；代码块深蓝底等宽；引用只保留左侧细线；Markdown 分隔线从渲染结果移除，用间距分组。
- 超出容器宽度的表格在自身区域横向滚动：支持触摸滑动、鼠标按住拖动、滚动条拖动与聚焦后的键盘滚动；两端有渐隐提示，滚动条统一为细圆角 token 色滚动条。全站滚动条（正文、代码块、表格、Mermaid 视口、目录、Sandbox 内嵌套滚动区）使用同一套明暗主题细滚动条样式。
- 文章内容统一走 MDX（Velite `s.mdx()`），现有已发布文章全部迁移为 `.mdx`；编译产物是 function-body JS，浏览器端用共享的 `mdxComponents` 注册表执行，不携带 MDX 编译器。
- 支持 Obsidian `==高亮==`：构建期 remark 插件转成原生 `<mark>`，可包住行内代码、公式、强调与链接，不误伤代码块/数学节点；样式取 `--ember` 混合底色，随明暗主题变化。
- 文章内容中的一级标题降为二级（其余顺延），`rehype-slug` 生成稳定 id，Velite `toc` 生成目录；页面只保留一个真正的 h1，目录收录二、三级标题。
- 数学公式用 MathJax 4 在 Velite 构建期转 SVG（支持 AMS、`mathtools`、`mhchem`、`physics` 等包）；Mermaid 语法用 Pele 在构建期同步转 SVG 并通过 CSS 变量继承明暗主题；任意 HTML/SVG/JS 放 `Sandbox` iframe（无 same-origin，postMessage 自动高度）；`CanvasStage` 在支持 HTML-in-Canvas 的浏览器用 `drawElementImage()` 绘制，其余回退 DOM；原生 React SVG 组件通过 `mdxComponents` 注册。详见 `docs/mdx.md`。
- 外链自动补全 `target="_blank"` 和 `rel="noopener noreferrer"`；表格由键盘可聚焦区域包裹。
- 页尾去掉分割线，以留白收束，再露出像素河岸。

## 其它房间

- 暗房保留胶片显影与印样，`I` 打开当前卷印样，`Esc` 关闭；底边露出夜色河岸。
- 味觉图以店名、地址、评分和到访状态为主，列表与地图联动。开发环境空库显示示例店铺，生产环境显示空态。
- 登录与后台共用同一组色值、站标和字体。

## 参考与取舍

- [ASCII Magic](https://www.ascii-magic.com/) 是早期字符模式的参考；最终保留它“低分辨率采样 + 限量调色板 + 实时浏览器渲染”的思路，但去掉字符网格与有序抖动，统一成一套索引像素画。
- [wet-pixels](https://github.com/DeadInternetStudios/wet-pixels) 把像素画面拆成底图、光照、倒影与天气层；河面的漂移闪点、灯标光晕和亮暗配色沿用这种分层思路，当前用 Canvas 2D 实现，不引入 Godot 运行时。
- [Nick 的 Jog 再设计](https://x.com/nickch/status/2130705280988061976) 强调大幅完整场景与干净文字覆盖，影响河面保留完整摄影构图、界面收缩到四角的留白策略。
- [FIELD](https://dbb5eyzm3nnr2.ok.kimi.link/) 与 [Rainy Notes](https://woyeaq6rs2wvq.ok.kimi.link/) 让场景成为主体；[Atelier](https://f3ik6kqtqsf4o.ok.kimi.link/) 的快速浏览用于暗房印样。
- [cuvii 中文排版](https://cuvii.dev/notes/zh/typography/) 提供正文尺度、间距分组、目录和图表破栏的具体数值。

## 维护

共享导航见 `src/components/ui/site-nav.tsx`，首页小船见 `src/components/home/riverbank.tsx`，笔记河渲染见 `src/components/river/river-scroll.tsx` 与 `photo-scene.ts`，底图见 `public/images/river-source.jpg`，书室样式见 `src/styles/reading.css`，河面界面见 `src/styles/river.css`。文章 MDX 管线见 `velite.config.ts` 与 `src/lib/blog/remark-mathjax.ts`、`remark-rich-blocks.ts`、`sandbox.ts`，交互组件见 `src/components/blog/`，格式说明见 `docs/mdx.md`。替换底图时需同步校准 `RIVER_PATH` 上的 28 个灯标与调色板。