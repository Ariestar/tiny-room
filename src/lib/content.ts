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

export function getPostBySlug(slug: string) {
	return posts.find((p) => p.slug === slug);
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
