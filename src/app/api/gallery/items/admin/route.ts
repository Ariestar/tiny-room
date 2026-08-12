import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { album, galleryItem } from "@/lib/db/schema";

export async function GET() {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const items = await db
		.select({
			id: galleryItem.id,
			title: galleryItem.title,
			description: galleryItem.description,
			imageUrl: galleryItem.imageUrl,
			storageKey: galleryItem.storageKey,
			format: galleryItem.format,
			size: galleryItem.size,
			published: galleryItem.published,
			albumId: galleryItem.albumId,
			albumName: album.name,
			createdAt: galleryItem.createdAt,
		})
		.from(galleryItem)
		.leftJoin(album, eq(galleryItem.albumId, album.id))
		.orderBy(desc(galleryItem.createdAt));

	return NextResponse.json(items);
}
