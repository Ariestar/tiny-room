"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/lib/auth/client";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
	const { data: session, isPending } = useSession();
	const router = useRouter();

	useEffect(() => {
		if (!isPending && !session) {
			router.replace("/login");
		}
	}, [session, isPending, router]);

	if (isPending) {
		return (
			<div className="flex min-h-dvh items-center justify-center text-muted-foreground">
				加载中...
			</div>
		);
	}

	if (!session) return null;

	return (
		<div className="min-h-dvh bg-muted/30">
			<header className="border-b border-border bg-background px-6 py-3">
				<div className="mx-auto flex max-w-6xl items-center justify-between">
					<h1 className="font-semibold">管理后台</h1>
					<span className="text-sm text-muted-foreground">{session.user.name}</span>
				</div>
			</header>
			<main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
		</div>
	);
}
