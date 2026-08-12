import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { album } from "@/lib/db/schema";

const createSchema = z.object({
	name: z.string().min(1),
	description: z.string().optional(),
});

export async function GET() {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const albums = await db.select().from(album).orderBy(album.createdAt);
	return NextResponse.json(albums);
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
		.insert(album)
		.values({ ...parsed.data, authorId: session.user.id })
		.returning();

	return NextResponse.json(item, { status: 201 });
}
