import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { galleryItem } from "@/lib/db/schema";
import { getR2, getR2Config } from "@/lib/r2";

interface Props {
	params: Promise<{ id: string }>;
}

export async function DELETE(_: Request, { params }: Props) {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const { id } = await params;
	const [item] = await db
		.delete(galleryItem)
		.where(eq(galleryItem.id, id))
		.returning({ storageKey: galleryItem.storageKey });

	if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

	if (item.storageKey) {
		const r2 = getR2();
		await r2.send(new DeleteObjectCommand({ Bucket: getR2Config().bucket, Key: item.storageKey }));
	}

	return NextResponse.json({ success: true });
}
