import Link from "next/link";

export default function DashboardPage() {
	return (
		<div className="space-y-8">
			<h2 className="text-2xl font-bold">概览</h2>
			<div className="grid gap-4 sm:grid-cols-3">
				<DashboardCard title="食物地图" href="/dashboard/foodmap" description="管理餐厅数据" />
				<DashboardCard title="相册" href="/dashboard/gallery" description="上传和管理照片" />
				<DashboardCard title="设置" href="/dashboard/settings" description="站点配置" />
			</div>
		</div>
	);
}

function DashboardCard({
	title,
	href,
	description,
}: {
	title: string;
	href: string;
	description: string;
}) {
	return (
		<Link
			href={href}
			className="block rounded-lg border border-border p-6 transition-colors hover:bg-accent"
		>
			<h3 className="font-medium">{title}</h3>
			<p className="mt-1 text-sm text-muted-foreground">{description}</p>
		</Link>
	);
}
