"use client";

import { RotateCcw, Ruler, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";

const faces = ["无衬线", "宋体", "等宽"];
const defaults = { face: 0, size: 16, leading: 28, grid: false };

/** The article itself is the specimen. Keep the MDX mounted when adjusting its type. */
export function TypeProof({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const [type, setType] = useState(defaults);
	return (
		<div
			className="type-proof"
			data-face={type.face}
			data-grid={open && type.grid}
			style={
				{
					"--proof-size": `${type.size}px`,
					"--proof-leading": `${type.leading}px`,
				} as CSSProperties
			}
		>
			<div className="proof-tools">
				<button
					type="button"
					className="proof-toggle"
					aria-expanded={open}
					aria-controls="type-settings"
					onClick={() => setOpen(!open)}
				>
					{open ? <X size={15} /> : <Ruler size={15} />}
					{open ? "合上" : "试排这篇文章"}
				</button>
				<div hidden={!open} id="type-settings">
					<div className="face-options">
						{faces.map((name, i) => (
							<button
								key={name}
								type="button"
								aria-pressed={type.face === i}
								onClick={() => setType({ ...type, face: i })}
							>
								{name}
							</button>
						))}
						<button type="button" onClick={() => setType(defaults)}>
							<RotateCcw size={14} />
							还原
						</button>
					</div>
					<label>
						字号
						<input
							type="range"
							min={14}
							max={22}
							value={type.size}
							onChange={(e) =>
								setType({
									...type,
									size: e.target.valueAsNumber,
									leading: Math.max(type.leading, e.target.valueAsNumber + 6),
								})
							}
						/>
						<output>{type.size} px</output>
					</label>
					<label>
						行高
						<input
							type="range"
							min={type.size + 6}
							max={44}
							value={type.leading}
							onChange={(e) => setType({ ...type, leading: e.target.valueAsNumber })}
						/>
						<output>{type.leading} px</output>
					</label>
					<label>
						<input
							type="checkbox"
							checked={type.grid}
							onChange={(e) => setType({ ...type, grid: e.target.checked })}
						/>
						显示行距参考线
					</label>
				</div>
			</div>
			{children}
		</div>
	);
}
