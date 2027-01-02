export const rooms = [
	{
		href: "/blog",
		title: "笔记河",
		caption: "River of Notes",
		action: "沿河航行，点船读一篇笔记",
		type: "交互",
		art: "river",
	},
	{
		href: "/gallery",
		title: "暗房",
		caption: "Darkroom",
		action: "拉动胶卷，等一张照片显影",
		type: "摄影",
		art: "film",
	},
	{
		href: "/foodmap",
		title: "味觉图",
		caption: "Taste Atlas",
		action: "在地图上找下一顿饭",
		type: "地图",
		art: "map",
	},
] as const;

export interface Exhibit {
	href: string;
	title: string;
	type: string;
	action: string;
	date?: string;
	art?: string;
}

// Only send the index, never compiled MDX or unpublished entries, to the browser.
export function getExhibits(
	posts: { permalink: string; title: string; created?: string; tags: string[] }[],
): Exhibit[] {
	return [
		{
			href: "/",
			title: "河边的小屋",
			action: "揭开画面，重组昼夜和风景",
			type: "交互",
			art: "house",
		},
		...rooms,
		{
			href: "/grove",
			title: "字林 · 字流 · 字阵",
			action: "随种子变化的生成艺术",
			type: "实验",
			art: "grove",
		},
		...posts.map(({ permalink, title, created, tags }) => ({
			href: permalink,
			title,
			date: created?.slice(0, 10),
			type: "笔记",
			action: tags.join(" · "),
		})),
	];
}
