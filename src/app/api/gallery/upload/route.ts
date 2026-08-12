import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getR2, getR2Config } from "@/lib/r2";

const IMAGE_TYPES = new Set(["image/avif", "image/jpeg", "image/png", "image/webp", "image/gif"]);

const MAX_BYTES = 20 * 1024 * 1024;

const schema = z.object({
	filename: z.string().min(1),
	contentType: z.string().refine((t) => IMAGE_TYPES.has(t), "unsupported image type"),
	size: z.number().int().positive().max(MAX_BYTES),
});

export async function POST(request: Request) {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const body = await request.json();
	const parsed = schema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const { bucket, publicUrl } = getR2Config();
	const r2 = getR2();

	const key = `gallery/${randomUUID()}`;
	const command = new PutObjectCommand({
		Bucket: bucket,
		Key: key,
		ContentType: parsed.data.contentType,
		ContentLength: parsed.data.size,
	});

	const uploadUrl = await getSignedUrl(r2, command, { expiresIn: 600 });
	const url = `${publicUrl}/${key}`;

	return NextResponse.json({ uploadUrl, publicUrl: url, key });
}
