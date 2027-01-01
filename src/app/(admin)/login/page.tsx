"use client";

import Link from "next/link";
import { signIn } from "@/lib/auth/client";

export default function LoginPage() {
	return (
		<main className="signin">
			<div>
				<h1>登录 Tiny Room</h1>
				<button
					type="button"
					onClick={() => signIn.social({ provider: "github", callbackURL: "/dashboard" })}
				>
					使用 GitHub 登录
				</button>
				<Link href="/">返回首页</Link>
			</div>
		</main>
	);
}
