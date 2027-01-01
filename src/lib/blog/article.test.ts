import { describe, expect, it } from "vitest";
import { flattenToc } from "./article";

describe("flattenToc", () => {
	it("flattens Velite's nested TOC into rendered heading levels", () => {
		const toc = flattenToc([
			{
				title: "总览",
				url: "#总览",
				items: [
					{ title: "安装", url: "#安装", items: [] },
					{ title: "细节", url: "#细节", items: [] },
				],
			},
			{ title: "Reference", url: "#reference", items: [] },
		]);
		expect(toc).toEqual([
			{ id: "总览", text: "总览", level: 2 },
			{ id: "安装", text: "安装", level: 3 },
			{ id: "细节", text: "细节", level: 3 },
			{ id: "reference", text: "Reference", level: 2 },
		]);
	});

	it("ignores entries without a title or anchor and tolerates missing toc", () => {
		expect(flattenToc(undefined)).toEqual([]);
		expect(
			flattenToc([
				{ title: "  ", url: "#x", items: [] },
				{ title: "ok", url: "", items: [] },
			]),
		).toEqual([]);
	});

	it("strips Obsidian highlight markers from toc labels", () => {
		expect(flattenToc([{ title: "==重点== 与 `code`", url: "#重点-与-code", items: [] }])).toEqual([
			{ id: "重点-与-code", text: "重点 与 `code`", level: 2 },
		]);
	});
});
