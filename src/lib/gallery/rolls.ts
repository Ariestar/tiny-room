export interface GalleryPhoto {
	id: string;
	title: string;
	imageUrl: string;
	description: string | null;
	createdAt: string;
	albumId?: string | null;
	albumName?: string | null;
}

export interface GalleryRoll {
	id: string;
	name: string;
	photos: GalleryPhoto[];
}

const LOOSE_ROLL_ID = "__loose__";
const LOOSE_ROLL_NAME = "散片";

/** Group flat photos into rolls by album. Loose shots form a trailing "散片" roll. */
export function groupPhotosIntoRolls(photos: GalleryPhoto[]): GalleryRoll[] {
	if (!photos.length) return [];

	const byAlbum = new Map<string, GalleryRoll>();
	const loose: GalleryPhoto[] = [];

	for (const photo of photos) {
		const albumId = photo.albumId ?? null;
		if (!albumId) {
			loose.push(photo);
			continue;
		}
		const existing = byAlbum.get(albumId);
		if (existing) {
			existing.photos.push(photo);
		} else {
			byAlbum.set(albumId, {
				id: albumId,
				name: photo.albumName?.trim() || "未命名卷",
				photos: [photo],
			});
		}
	}

	const rolls = Array.from(byAlbum.values()).map((roll) => ({
		...roll,
		photos: [...roll.photos].sort(
			(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
		),
	}));

	rolls.sort((a, b) => {
		const aTime = new Date(a.photos[0]?.createdAt ?? 0).getTime();
		const bTime = new Date(b.photos[0]?.createdAt ?? 0).getTime();
		return bTime - aTime;
	});

	if (loose.length) {
		rolls.push({
			id: LOOSE_ROLL_ID,
			name: LOOSE_ROLL_NAME,
			photos: [...loose].sort(
				(a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
			),
		});
	}

	return rolls;
}
