import type { Root } from "mdast";
import { visit } from "unist-util-visit";
import { renderLatexToSvg } from "./mathjax";

export interface MathSvgNode {
	type: "mdxJsxFlowElement" | "mdxJsxTextElement";
	name: "MathSvg";
	attributes: Array<{ type: "mdxJsxAttribute"; name: string; value: string | null }>;
	children: [];
}

interface MathNode {
	type: "inlineMath" | "math";
	value: string;
}

interface Job {
	node: MathNode;
	index: number;
	parent: { children: unknown[] };
	display: boolean;
}

function attr(name: string, value: string | null) {
	return { type: "mdxJsxAttribute" as const, name, value };
}

/**
 * Turn remark-math's inlineMath/math nodes into <MathSvg> MDX components.
 * The SVG is rendered once at build time; the client only writes the markup.
 */
export function remarkMathJax() {
	return async (tree: Root) => {
		const jobs: Job[] = [];
		visit(tree, "inlineMath", (node, index, parent) => {
			if (typeof index !== "number" || !parent) return;
			jobs.push({ node: node as unknown as MathNode, index, parent, display: false });
		});
		visit(tree, "math", (node, index, parent) => {
			if (typeof index !== "number" || !parent) return;
			jobs.push({ node: node as unknown as MathNode, index, parent, display: true });
		});
		for (const job of jobs) {
			let svg = "";
			try {
				svg = await renderLatexToSvg(job.node.value, job.display);
			} catch {
				svg = "";
			}
			const element: MathSvgNode = {
				type: job.display ? "mdxJsxFlowElement" : "mdxJsxTextElement",
				name: "MathSvg",
				attributes: job.display
					? [attr("tex", job.node.value), attr("svg", svg), attr("display", null)]
					: [attr("tex", job.node.value), attr("svg", svg)],
				children: [],
			};
			job.parent.children[job.index] = element;
		}
	};
}
