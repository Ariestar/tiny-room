import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/lib/db";
import * as schema from "@/lib/db/schema";
import { requiredEnv } from "@/lib/env";

export const auth = betterAuth({
	database: drizzleAdapter(db, { provider: "pg", schema }),
	socialProviders: {
		github: {
			clientId: requiredEnv("GITHUB_ID"),
			clientSecret: requiredEnv("GITHUB_SECRET"),
		},
	},
});
