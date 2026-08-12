import { posts } from "#content";

export function getPublishedPosts() {
	return posts
		.filter((p) => p.status === "publish")
		.sort((a, b) => {
			const da = a.created ? new Date(a.created).getTime() : 0;
			const db = b.created ? new Date(b.created).getTime() : 0;
			return db - da;
		});
}

/** Next passes route params percent-encoded; decode to the canonical slug form. */
export function decodeSlug(raw: string) {
	try {
		return decodeURIComponent(raw);
	} catch {
		return raw;
	}
}

export function getPostBySlug(slug: string) {
	return posts.find((p) => p.slug === slug);
}
