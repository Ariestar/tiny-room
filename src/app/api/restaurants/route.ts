import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { restaurant } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { eq } from "drizzle-orm";
import { z } from "zod";

const createSchema = z.object({
	name: z.string().min(1),
	address: z.string().min(1),
	lat: z.number(),
	lng: z.number(),
	rating: z.number().min(0).max(5).optional(),
	priceRange: z.string().optional(),
	description: z.string().optional(),
	tags: z.array(z.string()).optional(),
	phone: z.string().optional(),
	openingHours: z.string().optional(),
	website: z.string().optional(),
	visitStatus: z.string().optional(),
});

export async function GET() {
	const items = await db.select().from(restaurant);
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
		.insert(restaurant)
		.values({ ...parsed.data, authorId: session.user.id })
		.returning();

	return NextResponse.json(item, { status: 201 });
}
