"use client";

import { signIn } from "@/lib/auth/client";

export default function LoginPage() {
	return (
		<div className="flex min-h-dvh items-center justify-center">
			<div className="w-full max-w-sm space-y-6 rounded-lg border border-border p-8">
				<div className="text-center">
					<h1 className="text-2xl font-bold">Tiny Room</h1>
					<p className="mt-2 text-sm text-muted-foreground">登录管理后台</p>
				</div>
				<button
					type="button"
					onClick={() => signIn.social({ provider: "github", callbackURL: "/dashboard" })}
					className="w-full rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity hover:opacity-90"
				>
					使用 GitHub 登录
				</button>
			</div>
		</div>
	);
}
