import type { Config } from "drizzle-kit";

export default {
	schema: "./src/lib/db/schema.ts",
	out: "./drizzle",
	dialect: "postgresql",
	tablesFilter: ["user", "session", "account", "verification", "album", "gallery_item", "restaurant"],
	dbCredentials: {
		url: process.env.DATABASE_URL!,
	},
} satisfies Config;
