import type { Code, Root } from "mdast";
import { render as renderPele } from "pele";
import { visit } from "unist-util-visit";
import { renderLatexToSvg } from "./mathjax";

interface MdxAttr {
	type: "mdxJsxAttribute";
	name: string;
	value: string | null;
}

interface MdxFlow {
	type: "mdxJsxFlowElement";
	name: string;
	attributes: MdxAttr[];
	children: [];
}

interface Job {
	node: Code;
	index: number;
	parent: { children: unknown[] };
	lang: string;
	meta: Record<string, string>;
	flags: Set<string>;
}

function attr(name: string, value: string | null): MdxAttr {
	return { type: "mdxJsxAttribute", name, value };
}

function flow(name: string, attributes: MdxAttr[]): MdxFlow {
	return { type: "mdxJsxFlowElement", name, attributes, children: [] };
}

/** Parse fence meta like `title="..." caption="..." height=320 sandbox`. */
function parseMeta(raw: string | null | undefined) {
	const meta: Record<string, string> = {};
	const flags = new Set<string>();
	if (!raw) return { meta, flags };
	for (const token of raw.matchAll(
		/([a-zA-Z][\w-]*)=("([^"]*)"|'([^']*)'|(\S+))|([a-zA-Z][\w-]*)/g,
	)) {
		if (token[1]) meta[token[1]] = token[3] ?? token[4] ?? token[5] ?? "";
		else if (token[6]) flags.add(token[6]);
	}
	return { meta, flags };
}

const LATEX_LANGS = new Set(["latex", "tex", "math"]);
const DOC_LEVEL = /\\(?:documentclass|usepackage|begin\s*\{\s*document\s*\})/;

/**
 * Turn rich fenced blocks into interactive reading components:
 *   ```mermaid          → <Mermaid svg="…" /> (Pele, build time)
 *   ```sandbox          → <Sandbox code="…" />
 *   ```html sandbox     → <Sandbox code="…" />
 *   ```latex            → build-time MathJax display formula
 */
export function remarkRichBlocks() {
	return async (tree: Root) => {
		const jobs: Job[] = [];
		visit(tree, "code", (node, index, parent) => {
			if (typeof index !== "number" || !parent) return;
			const lang = (node.lang ?? "").toLowerCase();
			const { meta, flags } = parseMeta(node.meta);
			const sandbox = lang === "sandbox" || lang === "playground" || flags.has("sandbox");
			if (lang === "mermaid" || sandbox || LATEX_LANGS.has(lang)) {
				jobs.push({ node, index, parent, lang, meta, flags });
			}
		});

		for (const job of jobs) {
			const value = job.node.value;
			if (job.lang === "mermaid") {
				try {
					const { svg } = renderPele(value);
					const attrs = [attr("svg", svg)];
					if (job.meta.caption) attrs.push(attr("caption", job.meta.caption));
					job.parent.children[job.index] = flow("Mermaid", attrs);
				} catch {
					// Keep the Mermaid source as a code block when Pele cannot parse it.
				}
				continue;
			}
			if (job.lang === "sandbox" || job.lang === "playground" || job.flags.has("sandbox")) {
				const attrs = [
					attr("code", value),
					attr("title", job.meta.title ?? job.meta.caption ?? "交互示例"),
				];
				if (job.meta.caption) attrs.push(attr("caption", job.meta.caption));
				if (job.meta.height) attrs.push(attr("height", job.meta.height));
				job.parent.children[job.index] = flow("Sandbox", attrs);
				continue;
			}
			if (LATEX_LANGS.has(job.lang)) {
				if (DOC_LEVEL.test(value)) continue;
				try {
					const svg = await renderLatexToSvg(value, true);
					job.parent.children[job.index] = flow("MathSvg", [
						attr("tex", value),
						attr("svg", svg),
						attr("display", null),
					]);
				} catch {
					// Keep the fenced source as a readable code block if MathJax rejects it.
				}
			}
		}
	};
}
