import Link from "next/link";

export default function DashboardPage() {
	return (
		<div className="space-y-8">
			<h2 className="text-2xl font-bold">概览</h2>
			<div className="divide-y divide-border">
				<DashboardCard title="味觉图" href="/dashboard/foodmap" description="管理餐厅数据" />
				<DashboardCard title="暗房" href="/dashboard/gallery" description="上传和管理照片" />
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
		<Link href={href} className="flex items-center justify-between py-5 hover:text-primary">
			<h3 className="font-medium">{title}</h3>
			<p className="mt-1 text-sm text-muted-foreground">{description}</p>
		</Link>
	);
}
