import { defineConfig, s } from "velite";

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
			pattern: "posts/**/*.md",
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
					content: s.markdown(),
				})
				.transform((data, { meta }) => {
					const filename = meta.path.replace(/\\/g, "/").replace(/\.md$/, "").split("/").pop();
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
