export type HotkeyScope = "global" | "blog" | "post" | "foodmap" | "gallery" | "home" | "admin";

export interface HotkeyCommand {
	id: string;
	/** Display label, short */
	label: string;
	/** Keys shown in UI, e.g. ["↑", "↓"] or ["Ctrl", "Scroll"] */
	keys: string[];
	/** Scope this command belongs to */
	scope: HotkeyScope;
	/** Optional group heading in the overlay */
	group?: string;
	/** If true, only shown when that scope is active */
	when?: HotkeyScope | HotkeyScope[];
}

/** Canonical catalog — UI source of truth. Runtime handlers register separately. */
export const HOTKEY_CATALOG: HotkeyCommand[] = [
	// global
	{
		id: "hotkeys.toggle",
		label: "快捷键",
		keys: ["?"],
		scope: "global",
		group: "全局",
	},
	{
		id: "hotkeys.close",
		label: "关闭面板",
		keys: ["Esc"],
		scope: "global",
		group: "全局",
	},
	{
		id: "nav.home",
		label: "回到首页",
		keys: ["G", "H"],
		scope: "global",
		group: "导航",
	},
	{
		id: "nav.blog",
		label: "笔记河",
		keys: ["G", "B"],
		scope: "global",
		group: "导航",
	},
	{
		id: "nav.foodmap",
		label: "食物地图",
		keys: ["G", "F"],
		scope: "global",
		group: "导航",
	},
	{
		id: "nav.gallery",
		label: "相册",
		keys: ["G", "A"],
		scope: "global",
		group: "导航",
	},
	{
		id: "theme.toggle",
		label: "切换深浅色",
		keys: ["T"],
		scope: "global",
		group: "全局",
	},

	// blog river
	{
		id: "blog.pan",
		label: "自由浏览",
		keys: ["Scroll", "Drag"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.note.prev",
		label: "上一条笔记",
		keys: ["←"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.note.next",
		label: "下一条笔记",
		keys: ["→"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.zoom",
		label: "放大 / 缩小",
		keys: ["Ctrl+Scroll", "↑", "↓"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.zoom.fit",
		label: "显示全部笔记",
		keys: ["1"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.zoom.year",
		label: "定位当前年份",
		keys: ["2"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.zoom.reset",
		label: "默认缩放",
		keys: ["0"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.labels",
		label: "显示 / 隐藏标题",
		keys: ["L"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},
	{
		id: "blog.ends",
		label: "首条 / 末条",
		keys: ["Home", "End"],
		scope: "blog",
		group: "笔记河",
		when: "blog",
	},

	// post
	{
		id: "post.back",
		label: "回到河面",
		keys: ["Esc", "Backspace"],
		scope: "post",
		group: "阅读",
		when: "post",
	},
	{
		id: "post.top",
		label: "回到顶部",
		keys: ["T"],
		scope: "post",
		group: "阅读",
		when: "post",
	},

	// gallery darkroom
	{
		id: "gallery.prev",
		label: "上一格",
		keys: ["←"],
		scope: "gallery",
		group: "暗房",
		when: "gallery",
	},
	{
		id: "gallery.next",
		label: "下一格",
		keys: ["→"],
		scope: "gallery",
		group: "暗房",
		when: "gallery",
	},
	{
		id: "gallery.develop",
		label: "显影上色",
		keys: ["Space"],
		scope: "gallery",
		group: "暗房",
		when: "gallery",
	},
	{
		id: "gallery.ends",
		label: "首格 / 末格",
		keys: ["Home", "End"],
		scope: "gallery",
		group: "暗房",
		when: "gallery",
	},
	{
		id: "gallery.roll.prev",
		label: "上一卷",
		keys: ["[", "↑"],
		scope: "gallery",
		group: "暗房",
		when: "gallery",
	},
	{
		id: "gallery.roll.next",
		label: "下一卷",
		keys: ["]", "↓"],
		scope: "gallery",
		group: "暗房",
		when: "gallery",
	},
];

export function scopeFromPath(pathname: string): HotkeyScope {
	if (pathname === "/") return "home";
	if (pathname === "/blog") return "blog";
	if (pathname.startsWith("/blog/")) return "post";
	if (pathname.startsWith("/foodmap")) return "foodmap";
	if (pathname.startsWith("/gallery")) return "gallery";
	if (pathname.startsWith("/dashboard") || pathname.startsWith("/login")) return "admin";
	return "global";
}

export function commandsForScope(scope: HotkeyScope): HotkeyCommand[] {
	return HOTKEY_CATALOG.filter((c) => {
		if (c.scope === "global") return true;
		if (!c.when) return c.scope === scope;
		const when = Array.isArray(c.when) ? c.when : [c.when];
		return when.includes(scope);
	});
}
