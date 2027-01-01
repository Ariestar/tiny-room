export interface TocItem {
	id: string;
	text: string;
	level: 2 | 3;
}

export interface VeliteTocEntry {
	title: string;
	url: string;
	items: VeliteTocEntry[];
}

function walk(entries: VeliteTocEntry[], depth: number, out: TocItem[]) {
	for (const entry of entries) {
		const id = entry.url.replace(/^#/, "");
		const text = entry.title.replace(/==([^=\n]+?)==/g, "$1").trim();
		if (id && text && (depth === 1 || depth === 2)) {
			out.push({ id, text, level: depth === 1 ? 2 : 3 });
		}
		if (entry.items?.length && depth < 2) walk(entry.items, depth + 1, out);
	}
}

/** Flatten Velite's nested markdown TOC into the reading room's two levels. */
export function flattenToc(entries: VeliteTocEntry[] | undefined): TocItem[] {
	const out: TocItem[] = [];
	if (entries?.length) walk(entries, 1, out);
	return out;
}
