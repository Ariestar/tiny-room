import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { requiredEnv } from "@/lib/env";
import * as schema from "./schema";

const sql = postgres(requiredEnv("DATABASE_URL"));

export const db = drizzle({ client: sql, schema });
