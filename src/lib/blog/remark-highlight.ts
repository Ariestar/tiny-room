import type { Root } from "mdast";

interface TextNode {
	type: "text";
	value: string;
}

interface MarkNode {
	type: "mdxJsxTextElement";
	name: "mark";
	attributes: [];
	children: InlineNode[];
}

type InlineNode = { type: string; value?: string; children?: InlineNode[] } | MarkNode;

function countMarkers(nodes: InlineNode[]) {
	let count = 0;
	for (const node of nodes) {
		if (node.type === "text" && typeof (node as TextNode).value === "string") {
			count += (node as TextNode).value.split("==").length - 1;
		}
	}
	return count;
}

function pushText(target: InlineNode[], value: string) {
	if (!value) return;
	const last = target[target.length - 1];
	if (last && last.type === "text") {
		(last as TextNode).value += value;
		return;
	}
	target.push({ type: "text", value });
}

function transformChildren(parent: InlineNode) {
	if (!Array.isArray(parent.children)) return;
	// Process nested inline structures first so highlights can contain emphasis, links, code, math, etc.
	for (const child of parent.children) {
		if (child && Array.isArray((child as InlineNode).children)) {
			transformChildren(child as InlineNode);
		}
	}
	const children = parent.children;
	const markers = countMarkers(children);
	if (markers < 2 || markers % 2 !== 0) return;

	const out: InlineNode[] = [];
	let open: InlineNode[] | null = null;
	for (const child of children) {
		if (child.type !== "text" || typeof (child as TextNode).value !== "string") {
			(open ?? out).push(child);
			continue;
		}
		const parts = (child as TextNode).value.split("==");
		for (let i = 0; i < parts.length; i++) {
			if (i > 0) {
				if (open === null) {
					open = [];
				} else {
					const mark: MarkNode = {
						type: "mdxJsxTextElement",
						name: "mark",
						attributes: [],
						children: open,
					};
					if (open.length) out.push(mark);
					open = null;
				}
			}
			const piece = parts[i];
			if (!piece) continue;
			if (open === null) pushText(out, piece);
			else pushText(open, piece);
		}
	}
	if (open !== null) {
		// Defensive fallback; balanced counts make this unreachable.
		pushText(out, "==");
		out.push(...open);
	}
	parent.children = out;
}

/**
 * Convert Obsidian-style `==highlight==` runs into intrinsic <mark> elements.
 * Markers may wrap inline code, math, emphasis, or links within the same block.
 */
export function remarkHighlight() {
	return (tree: Root) => {
		transformChildren(tree as unknown as InlineNode);
	};
}
