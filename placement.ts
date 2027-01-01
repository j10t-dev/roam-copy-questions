/** A rectangle in the window, in CSS pixels. */
export type Box = { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
type Size = Pick<Box, "width" | "height">;
type Place = Pick<Box, "left" | "top">;

const GAP = 12;

/**
 * Where a panel of that size stands: as near to `wanted` as it can inside the window without covering any of `free`. Where
 * there is no such place, `wanted` moved inside the window.
 */
export function placed({ width, height }: Size, wanted: Place, window: Size, free: readonly Box[]): Place {
	const inside = ({ left, top }: Place): Place => ({
		left: Math.max(GAP, Math.min(left, window.width - width - GAP)),
		top: Math.max(GAP, Math.min(top, window.height - height - GAP)),
	});
	const first = inside(wanted);
	const beside = free.flatMap((box) => [
		{ left: first.left, top: box.top - height - GAP },
		{ left: first.left, top: box.top + box.height + GAP },
		{ left: box.left - width - GAP, top: first.top },
		{ left: box.left + box.width + GAP, top: first.top },
	]);
	const far = ({ left, top }: Place): number => Math.hypot(left - first.left, top - first.top);
	return (
		[first, ...beside.map(inside)]
			.filter((place) => free.every((box) => !overlap({ ...place, width, height }, box)))
			.toSorted((a, b) => far(a) - far(b))[0] ?? first
	);
}

function overlap(a: Box, b: Box): boolean {
	return (
		a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height
	);
}
