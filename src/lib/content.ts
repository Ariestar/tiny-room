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

function normalizeSlug(slug: string) {
	try {
		return decodeURIComponent(slug);
	} catch {
		return slug;
	}
}

export function getPostBySlug(slug: string) {
	const raw = slug;
	const decoded = normalizeSlug(slug);
	const encoded = encodeURIComponent(decoded);

	return posts.find(
		(p) =>
			p.slug === raw ||
			p.slug === decoded ||
			p.slug === encoded ||
			normalizeSlug(p.slug) === decoded,
	);
}

export function getAllTags() {
	const tagSet = new Set<string>();
	for (const post of posts) {
		for (const tag of post.tags) {
			tagSet.add(tag);
		}
	}
	return Array.from(tagSet).sort();
}
