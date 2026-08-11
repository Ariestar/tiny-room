import { headers } from "next/headers";
import { auth } from "@/lib/auth";

export async function getSession() {
	return auth.api.getSession({ headers: await headers() });
}

export async function requireAuth() {
	const session = await getSession();
	if (!session) {
		throw new Response("Unauthorized", { status: 401 });
	}
	return session;
}
