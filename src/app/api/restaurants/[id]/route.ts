import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { restaurant } from "@/lib/db/schema";
import { getSession } from "@/lib/auth/session";
import { eq } from "drizzle-orm";
import { z } from "zod";

const updateSchema = z.object({
	name: z.string().min(1).optional(),
	address: z.string().min(1).optional(),
	lat: z.number().optional(),
	lng: z.number().optional(),
	rating: z.number().min(0).max(5).optional(),
	priceRange: z.string().optional(),
	description: z.string().optional(),
	tags: z.array(z.string()).optional(),
	phone: z.string().optional(),
	openingHours: z.string().optional(),
	website: z.string().optional(),
	visitStatus: z.string().optional(),
});

interface Props {
	params: Promise<{ id: string }>;
}

export async function GET(_: Request, { params }: Props) {
	const { id } = await params;
	const [item] = await db.select().from(restaurant).where(eq(restaurant.id, id));
	if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
	return NextResponse.json(item);
}

export async function PUT(request: Request, { params }: Props) {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const { id } = await params;
	const body = await request.json();
	const parsed = updateSchema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const [item] = await db
		.update(restaurant)
		.set({ ...parsed.data, updatedAt: new Date() })
		.where(eq(restaurant.id, id))
		.returning();

	if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
	return NextResponse.json(item);
}

export async function DELETE(_: Request, { params }: Props) {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const { id } = await params;
	const [item] = await db.delete(restaurant).where(eq(restaurant.id, id)).returning();
	if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
	return NextResponse.json({ success: true });
}
