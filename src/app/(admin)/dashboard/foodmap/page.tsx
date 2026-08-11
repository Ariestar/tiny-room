"use client";

import { useEffect, useState } from "react";

interface Restaurant {
	id: string;
	name: string;
	address: string;
	lat: number;
	lng: number;
	rating: number | null;
	visitStatus: string;
	tags: string[] | null;
}

export default function FoodMapAdminPage() {
	const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
	const [loading, setLoading] = useState(true);
	const [showForm, setShowForm] = useState(false);

	const loadData = () => {
		fetch("/api/restaurants")
			.then((r) => r.json())
			.then(setRestaurants)
			.finally(() => setLoading(false));
	};

	useEffect(loadData, []);

	const handleDelete = async (id: string) => {
		if (!confirm("确定删除？")) return;
		await fetch(`/api/restaurants/${id}`, { method: "DELETE" });
		setRestaurants((prev) => prev.filter((r) => r.id !== id));
	};

	const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const body = {
			name: form.get("name") as string,
			address: form.get("address") as string,
			lat: Number(form.get("lat")),
			lng: Number(form.get("lng")),
			rating: form.get("rating") ? Number(form.get("rating")) : undefined,
			visitStatus: (form.get("visitStatus") as string) || "未去",
			tags: (form.get("tags") as string)
				.split(",")
				.map((t) => t.trim())
				.filter(Boolean),
		};
		const res = await fetch("/api/restaurants", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
		if (res.ok) {
			setShowForm(false);
			loadData();
		}
	};

	if (loading) return <p className="text-muted-foreground">加载中...</p>;

	return (
		<div className="space-y-6">
			<div className="flex items-center justify-between">
				<h2 className="text-xl font-bold">食物地图管理</h2>
				<button
					type="button"
					onClick={() => setShowForm(!showForm)}
					className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground"
				>
					{showForm ? "取消" : "新增"}
				</button>
			</div>

			{showForm && (
				<form
					onSubmit={handleCreate}
					className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2"
				>
					<input
						name="name"
						placeholder="名称"
						required
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					/>
					<input
						name="address"
						placeholder="地址"
						required
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					/>
					<input
						name="lat"
						placeholder="纬度"
						type="number"
						step="any"
						required
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					/>
					<input
						name="lng"
						placeholder="经度"
						type="number"
						step="any"
						required
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					/>
					<input
						name="rating"
						placeholder="评分 (0-5)"
						type="number"
						step="0.1"
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					/>
					<input
						name="tags"
						placeholder="标签 (逗号分隔)"
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					/>
					<select
						name="visitStatus"
						className="rounded border border-border bg-background px-3 py-2 text-sm"
					>
						<option value="未去">未去</option>
						<option value="已去">已去</option>
						<option value="想去">想去</option>
					</select>
					<button
						type="submit"
						className="rounded bg-primary px-3 py-2 text-sm text-primary-foreground"
					>
						保存
					</button>
				</form>
			)}

			<table className="w-full text-sm">
				<thead>
					<tr className="border-b border-border text-left">
						<th className="py-2 font-medium">名称</th>
						<th className="py-2 font-medium">地址</th>
						<th className="py-2 font-medium">评分</th>
						<th className="py-2 font-medium">状态</th>
						<th className="py-2 font-medium">操作</th>
					</tr>
				</thead>
				<tbody>
					{restaurants.map((r) => (
						<tr key={r.id} className="border-b border-border">
							<td className="py-2">{r.name}</td>
							<td className="py-2 text-muted-foreground">{r.address}</td>
							<td className="py-2">{r.rating ?? "-"}</td>
							<td className="py-2">{r.visitStatus}</td>
							<td className="py-2">
								<button
									type="button"
									onClick={() => handleDelete(r.id)}
									className="text-red-500 hover:underline"
								>
									删除
								</button>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
