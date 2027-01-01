# Tiny Room · 河边的小屋

河岸不是首页顶部的一张插画，而是贯穿房间的同一处风景。天空和云在导航后面，房屋、码头和面摊接入页面，水面渐渐淡进正文；进入书室、笔记河和暗房后，河岸仍留在页尾或底边。亮色与暗色保持同一套构图，切换时房屋和水岸不移动。

## 首页：可玩的河岸

- 云层独立横向流动。水光缓慢闪烁，空船轻轻起伏，灯笼和窗灯在夜间亮起。`prefers-reduced-motion` 下停止环境动画，小船直接到达目标位置。
- 点击水面或聚焦后用左右键划船，依次拾起三颗浮光。每颗浮光收进船舱，水面上同时只出现下一颗；完成后直接通往笔记河，也可以重玩。
- 小屋连到暗房，面摊连到味觉图。桌面悬停或键盘聚焦物件时显示名称，触屏保留顶部文字导航和滑块操作。
- 插画下方直接延续真实已发布笔记，日期靠右。文字区与水面叠合，但链接只在文字本身接收点击，不会挡住划船。

## 风景层级

- `sky-*.png`：纯天空、日月底色。
- `clouds-*.png`：透明云层，慢速平移。
- `land-*.png`：电线、山、树林、房屋、面摊、码头和河面。
- `boat-*.png`：独立小船，由游戏状态驱动位置和船舱里的浮光。
- `bank-*.png`：合成好的完整背景，供其他房间的页尾、底边和味觉图页眉局部引用。

素材都在 `public/images/`，像素画以 512 宽度坐标绘制，运行时用 `image-rendering: pixelated` 保持硬边。小屋站标继续裁切同一张主图。

## 版式与颜色

- 首页导航和笔记本体最宽 1024px，笔记列表 760px，正文 640px。手机端优先保留月亮、小船和房子，430px 内站名和房间链接分成两行。
- 浅色用雾白 `#f8faf9`、墨蓝 `#193347` 和河蓝 `#146286`。深色用夜蓝 `#101c2c`、浅灰 `#edf1f6` 和窗灯黄 `#ffd58c`。暗房保持暗色环境。
- 导航与正文使用 Inter 和系统中文黑体；宋体用于照片、店名和河面便条；等宽字用于代码和刻度。
- 文章正文 16px / 28px，二级标题上方 64px、下方 12px；宽屏图表和代码可越出版心，窄屏独立横滚。

## 房间

- 笔记河保留年份、路径、缩放与点燃转场，底部叠一层淡河岸。
- 书室直接显示正文，长文提供目录与阅读进度，页尾接出河岸。
- 暗房保留胶片显影，`I` 打开当前卷印样，`Esc` 关闭；底部露出夜色河岸。
- 味觉图以店名、地址、评分和到访状态为主，列表与地图联动，页眉右侧保留河岸局部。开发环境空库显示示例店铺，生产环境显示空态。

## 参考与取舍

- [FIELD](https://dbb5eyzm3nnr2.ok.kimi.link/) 与 [Rainy Notes](https://woyeaq6rs2wvq.ok.kimi.link/) 让场景成为主体。这里改成可以参与的小游戏，取消长距离粘性滚动和参数面板。
- [Fondazione Lume](https://4qfyau2rmafti.ok.kimi.link/) 的图版与图注关系影响了像素风景、文字覆盖和日期的排布。[Atelier](https://f3ik6kqtqsf4o.ok.kimi.link/) 的快速浏览用于暗房印样。
- [cuvii 中文排版](https://cuvii.dev/notes/zh/typography/) 用距离分组，影响了正文宽度、标题留白与图表破栏。
- 也对照过 [Memory Lab](https://2azyyxcl5rxqk.ok.kimi.link/)、[Sunset Rail](https://s2vrjszanv5ia.ok.kimi.link/)、[Exploded View Studio](https://d5t6fcm6rl2fc.ok.kimi.link/) 和 [Moon Race](https://nrjx43j36adhu.ok.kimi.link/) 的界面或样式。字符雨、玻璃导航、参数表和仪表读数已移除。

## 维护

共享导航见 `src/components/ui/site-nav.tsx`，小游戏与分层见 `src/components/home/riverbank.tsx` 和 `src/styles/globals.css`。修改主图坐标时同步检查 `.waterside`、`.skiff`、`.paddle`、`.house`、`.stall` 与站标裁切。
