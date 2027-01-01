import { compile } from "@mdx-js/mdx";
import remarkMath from "remark-math";
import { describe, expect, it } from "vitest";
import { remarkHighlight } from "./remark-highlight";
import { remarkMathJax } from "./remark-mathjax";
import { remarkRichBlocks } from "./remark-rich-blocks";
import { buildSandboxDocument, SANDBOX_HEIGHT_MESSAGE, SANDBOX_THEME_LIGHT } from "./sandbox";

async function compileNote(source: string) {
	return String(
		await compile(
			{ value: source, path: "note.mdx" },
			{
				outputFormat: "function-body",
				remarkPlugins: [remarkMath, remarkHighlight, remarkMathJax, remarkRichBlocks],
			},
		),
	);
}

describe("MDX note pipeline", () => {
	it("renders inline and display math to build-time MathJax SVG components", async () => {
		const code = await compileNote(
			"Inline $x^2 + \\frac{1}{2}$ and block:\n\n$$\n\\begin{align}\na &= b + c \\\\\n&= d\n\\end{align}\n$$\n",
		);
		expect(code).toContain("MathSvg");
		expect(code).toContain("mjx-container");
		expect(code).toContain('tex: "x^2 + \\\\frac{1}{2}"');
		expect(code).toContain("display: true");
	});

	it("turns mermaid, sandbox, and latex fences into reading components", async () => {
		const code = await compileNote(
			'```mermaid caption="流程"\ngraph TD; A --> B\n```\n\n```sandbox title="演示" height=320\n<svg></svg>\n```\n\n```latex\n\\begin{pmatrix}a & b\\end{pmatrix}\n```\n\n<VectorLab />\n',
		);
		expect(code).toContain("Mermaid");
		expect(code).toContain('caption: "流程"');
		expect(code).toContain("pele");
		expect(code).toContain("Sandbox");
		expect(code).toContain('title: "演示"');
		expect(code).toContain('height: "320"');
		expect(code).toContain("MathSvg");
		expect(code).toContain("VectorLab");
	});

	it("keeps document-level LaTeX as a code block instead of MathJax", async () => {
		const code = await compileNote(
			"```latex\n\\documentclass{article}\n\\begin{document}x\n\\end{document}\n```\n",
		);
		expect(code).not.toContain("MathSvg");
		expect(code).toContain("language-latex");
	});

	it("turns Obsidian ==highlight== into mark, including inline code and math", async () => {
		const code = await compileNote("A ==plain== and ==`git add -A`== and ==含 $x^2$ 的高亮==.\n");
		expect(code).toContain('mark: "mark"');
		expect(code).toContain('children: "plain"');
		expect(code).toContain('children: "git add -A"');
		expect(code).toContain("MathSvg");
		expect(code).not.toContain("==plain==");
	});

	it("leaves unmatched == markers literal and ignores code fences", async () => {
		const code = await compileNote("A == b, still literal.\n\n```txt\na == b\n```\n");
		expect(code).toContain("== b, still literal.");
		expect(code).toContain("a == b");
	});
});

describe("sandbox document builder", () => {
	it("wraps snippets in an isolated document with theme tokens and height reporting", () => {
		const doc = buildSandboxDocument("<svg><circle r='4'/></svg>", SANDBOX_THEME_LIGHT, "tok-1");
		expect(doc).toContain("<!doctype html>");
		expect(doc).toContain("<circle r='4'/>");
		expect(doc).toContain("--ink:#193347");
		expect(doc).toContain(SANDBOX_HEIGHT_MESSAGE);
		expect(doc).toContain('"tok-1"');
		expect(doc).toContain("document.body.scrollHeight");
	});
});
