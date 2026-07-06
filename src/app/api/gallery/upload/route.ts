import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { r2, R2_BUCKET, R2_PUBLIC_URL } from "@/lib/r2";
import { getSession } from "@/lib/auth/session";
import { z } from "zod";

const schema = z.object({
	filename: z.string().min(1),
	contentType: z.string().min(1),
});

export async function POST(request: Request) {
	const session = await getSession();
	if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

	const body = await request.json();
	const parsed = schema.safeParse(body);
	if (!parsed.success) {
		return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
	}

	const key = `gallery/${Date.now()}-${parsed.data.filename}`;
	const command = new PutObjectCommand({
		Bucket: R2_BUCKET,
		Key: key,
		ContentType: parsed.data.contentType,
	});

	const uploadUrl = await getSignedUrl(r2, command, { expiresIn: 600 });
	const publicUrl = `${R2_PUBLIC_URL}/${key}`;

	return NextResponse.json({ uploadUrl, publicUrl, key });
}
