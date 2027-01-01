import { describe, expect, it } from "vitest";
import { estimateReadingMinutes, prepareArticle } from "./article";

describe("prepareArticle", () => {
	it("demotes note headings under the page title and keeps stable ids", () => {
		const { html, toc } = prepareArticle(
			'<h1>总览</h1><h2 id="setup">安装</h2><h3>细节</h3><h4>更深</h4>',
		);
		expect(html).toContain('<h2 id="sec-1">总览</h2>');
		expect(html).toContain('<h3 id="setup">安装</h3>');
		expect(html).toContain('<h4 id="sec-3">细节</h4>');
		expect(toc).toEqual([
			{ id: "sec-1", text: "总览", level: 2 },
			{ id: "setup", text: "安装", level: 3 },
		]);
	});

	it("wraps tables for keyboard scrolling and removes rule dividers", () => {
		const { html } = prepareArticle("<p>a</p><hr><table><tr><td>b</td></tr></table>");
		expect(html).not.toContain("<hr");
		expect(html).toContain(
			'<div class="reading-table" role="region" aria-label="表格" tabindex="0"><table>',
		);
	});

	it("adds safe target attributes to external links only", () => {
		const { html } = prepareArticle(
			'<a href="https://example.com">外链</a><a href="/blog">内链</a>',
		);
		expect(html).toContain('href="https://example.com" target="_blank" rel="noopener noreferrer"');
		expect(html).toContain('<a href="/blog">内链</a>');
	});
});

describe("estimateReadingMinutes", () => {
	it("counts Chinese characters and English words without markup", () => {
		expect(estimateReadingMinutes("<p>中文测试</p>")).toBe(1);
		expect(estimateReadingMinutes(`<p>${"字".repeat(420)}</p>`)).toBe(1);
		expect(estimateReadingMinutes(`<p>${"字".repeat(840)}</p>`)).toBe(2);
	});
});
