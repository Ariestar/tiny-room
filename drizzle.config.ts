import { loadEnvFile } from "node:process";
import type { Config } from "drizzle-kit";
import { requiredEnv } from "./src/lib/env";

try {
	loadEnvFile(".env.local");
} catch {
	// missing file — requiredEnv below reports the precise error
}

export default {
	schema: "./src/lib/db/schema.ts",
	out: "./drizzle",
	dialect: "postgresql",
	tablesFilter: [
		"user",
		"session",
		"account",
		"verification",
		"album",
		"gallery_item",
		"restaurant",
	],
	dbCredentials: {
		url: requiredEnv("DATABASE_URL"),
	},
} satisfies Config;
