import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { album, galleryItem } from "@/lib/db/schema";

const createSchema = z.object({
	title: z.string().min(1),
	description: z.string().optional(),
	imageUrl: z.string().url(),
	storageKey: z.string().optional(),
	format: z.string().optional(),
	size: z.number().optional(),
	albumId: z.string().optional(),
});

/** Public list — published only, no internal fields. */
export async function GET() {
	const items = await db
		.select({
			id: galleryItem.id,
			title: galleryItem.title,
			description: galleryItem.description,
			imageUrl: galleryItem.imageUrl,
			format: galleryItem.format,
			size: galleryItem.size,
			albumId: galleryItem.albumId,
			albumName: album.name,
			createdAt: galleryItem.createdAt,
		})
		.from(galleryItem)
		.leftJoin(album, eq(galleryItem.albumId, album.id))
		.where(eq(galleryItem.published, true))
		.orderBy(desc(galleryItem.createdAt));

	return NextResponse.json(items);
}

export async function POST(request: Request) {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const body = await request.json();
	const parsed = createSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const [item] = await db
		.insert(galleryItem)
		.values({ ...parsed.data, authorId: session.user.id, published: true })
		.returning();

	return NextResponse.json(item, { status: 201 });
}
