import rehypeSlug from "rehype-slug";
import remarkMath from "remark-math";
import { defineConfig, s } from "velite";
import { remarkHighlight } from "./src/lib/blog/remark-highlight";
import { remarkMathJax } from "./src/lib/blog/remark-mathjax";
import { remarkRichBlocks } from "./src/lib/blog/remark-rich-blocks";

function slugify(name: string): string {
	return name.toLowerCase().replace(/\s+/g, "-");
}

export default defineConfig({
	root: "content",
	output: {
		data: ".velite",
		assets: "public/static",
		base: "/static/",
		clean: true,
	},
	collections: {
		posts: {
			name: "Post",
			pattern: "posts/**/*.{md,mdx}",
			schema: s
				.object({
					title: s.string().optional(),
					tags: s
						.union([s.array(s.string()), s.string().transform((t) => t.split(/\s+/))])
						.default([]),
					created: s.string().optional(),
					modified: s.string().optional(),
					status: s.string().default("draft"),
					description: s.string().optional(),
					cover: s.string().optional(),
					metadata: s.metadata(),
					toc: s.toc(),
					content: s.mdx({
						remarkPlugins: [remarkMath, remarkHighlight, remarkMathJax, remarkRichBlocks],
						rehypePlugins: [rehypeSlug],
					}),
				})
				.transform((data, { meta }) => {
					const filename = meta.path
						.replace(/\\/g, "/")
						.replace(/\.mdx?$/, "")
						.split("/")
						.pop();
					if (!filename) throw new Error(`Could not derive filename from ${meta.path}`);
					const slug = slugify(filename);
					return {
						...data,
						slug,
						title: data.title || filename,
						permalink: `/blog/${encodeURIComponent(slug)}`,
					};
				}),
		},
	},
});
