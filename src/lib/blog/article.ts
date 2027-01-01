export interface TocItem {
	id: string;
	text: string;
	level: 2 | 3;
}

function plainText(html: string) {
	return html
		.replace(/<[^>]+>/g, "")
		.replace(/&amp;/g, "&")
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&nbsp;/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

export function estimateReadingMinutes(html: string) {
	const text = plainText(html);
	const cjk = text.match(/[\u3400-\u9fff]/g)?.length ?? 0;
	const words = text
		.replace(/[\u3400-\u9fff]/g, " ")
		.split(/[^A-Za-z0-9_+-]+/)
		.filter(Boolean).length;
	return Math.max(1, Math.round(cjk / 420 + words / 230));
}

/** Normalize note markup for the reading page: one title in the page outline, stable section ids, scrollable tables. */
export function prepareArticle(html: string): { html: string; toc: TocItem[] } {
	const toc: TocItem[] = [];
	let headingCount = 0;
	const withHeadings = html.replace(
		/<h([1-5])(\b[^>]*)>([\s\S]*?)<\/h\1>/gi,
		(match: string, rawLevel: string, attrs: string, inner: string) => {
			const text = plainText(inner);
			if (!text) return match;
			headingCount++;
			const level = Math.min(6, Number(rawLevel) + 1);
			const existing = attrs.match(/\sid=["']([^"']+)["']/i)?.[1];
			const id = existing ?? `sec-${headingCount}`;
			if (level === 2 || level === 3) toc.push({ id, text, level });
			const cleanAttrs = existing ? attrs : `${attrs} id="${id}"`;
			return `<h${level}${cleanAttrs}>${inner}</h${level}>`;
		},
	);
	const withLinks = withHeadings
		.replace(/<hr\s*\/?>/gi, "")
		.replace(
			/<a href="(https?:[^"]+)"/gi,
			'<a href="$1" target="_blank" rel="noopener noreferrer"',
		);
	const prepared = withLinks.replace(
		/<table\b[\s\S]*?<\/table>/gi,
		(table) =>
			`<div class="reading-table" role="region" aria-label="表格" tabindex="0">${table}</div>`,
	);
	return { html: prepared, toc };
}
