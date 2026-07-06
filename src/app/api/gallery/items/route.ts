import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { galleryItem } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { desc } from "drizzle-orm";
import { z } from "zod";

const createSchema = z.object({
	title: z.string().min(1),
	description: z.string().optional(),
	imageUrl: z.string().url(),
	format: z.string().optional(),
	size: z.number().optional(),
	albumId: z.string().optional(),
});

export async function GET() {
	const items = await db.select().from(galleryItem).orderBy(desc(galleryItem.createdAt));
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
