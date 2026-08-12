export interface PhotoSize {
	w: number;
	h: number;
}

/**
 * Fit the active photo to the stage, honoring its natural aspect ratio.
 * Scale keeps the gate inside both axes; dy centers it on the stage.
 */
export function computeZoomFit(
	stage: DOMRect,
	gate: HTMLElement,
	wrap: HTMLElement | null,
	size: PhotoSize | null,
): { scale: number; dy: number } {
	const gateW = gate.offsetWidth;
	const gateH = gate.offsetHeight;
	if (!gateW || !gateH) return { scale: 1.38, dy: 0 };
	const wrapW = wrap?.offsetWidth ?? gateW;
	const wrapH = wrap?.offsetHeight ?? gateH;
	if (!wrapW || !wrapH) return { scale: 1.38, dy: 0 };

	let dispW = wrapW;
	let dispH = wrapH;
	if (size?.w && size?.h) {
		const photoAspect = size.w / size.h;
		const wrapAspect = wrapW / wrapH;
		if (photoAspect >= wrapAspect) {
			dispH = wrapW / photoAspect;
		} else {
			dispW = wrapH * photoAspect;
		}
	}

	const totalW = dispW * (gateW / wrapW);
	const totalH = dispH * (gateH / wrapH);
	const scale = Math.max(1, Math.min(stage.width / totalW, stage.height / totalH) * 0.98);
	const gateRect = gate.getBoundingClientRect();
	const dy = stage.top + stage.height / 2 - (gateRect.top + gateRect.height / 2);
	return { scale, dy };
}
