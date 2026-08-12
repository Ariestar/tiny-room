import { S3Client } from "@aws-sdk/client-s3";
import { requiredEnv } from "@/lib/env";

export function getR2() {
	return new S3Client({
		region: "auto",
		endpoint: `https://${requiredEnv("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`,
		credentials: {
			accessKeyId: requiredEnv("R2_ACCESS_KEY_ID"),
			secretAccessKey: requiredEnv("R2_SECRET_ACCESS_KEY"),
		},
	});
}

export function getR2Config() {
	return {
		bucket: requiredEnv("R2_BUCKET_NAME"),
		publicUrl: requiredEnv("R2_PUBLIC_URL"),
	};
}
