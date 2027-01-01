import { type RefObject, useLayoutEffect, useState } from "react";
import { type Box, placed } from "./placement.ts";

export type Place = Pick<Box, "left" | "top">;

/** How often it looks whether something came under the panel: no event tells where a page puts its message box. */
const LOOK_AGAIN_MS = 200;

/** What the panel never covers: where a message is written, and lists to choose from. */
const LEFT_FREE = "[data-composer], [role=menu], [role=listbox]";

/**
 * Where `panel`, drawn by the component that calls this, stands: at `wanted`, or in the lower right corner without one,
 * and beside what it must not cover. It stays where it is while it covers nothing, so that it never moves from under a
 * press. `isSmall`: whether it is the one line, which starts from `wanted` again.
 */
export function usePlace(
	panel: RefObject<HTMLElement | null>,
	wanted: Place | null,
	isSmall: boolean,
): Place | undefined {
	const [place, setPlace] = useState<Place>();
	const left = wanted?.left;
	const top = wanted?.top;
	// biome-ignore lint/correctness/useExhaustiveDependencies: isSmall changes its size
	useLayoutEffect(() => {
		let now: Place | undefined;
		const put = (): void => {
			const size = panel.current!.getBoundingClientRect();
			const window = { width: innerWidth, height: innerHeight };
			const free = leftFree(panel.current!);
			const stays = now && placed(size, now, window, free);
			if (stays && stays.left === now?.left && stays.top === now.top) return;
			now = placed(size, { left: left ?? window.width, top: top ?? window.height }, window, free);
			setPlace(now);
		};
		put();
		const timer = setInterval(put, LOOK_AGAIN_MS);
		return () => clearInterval(timer);
	}, [panel, left, top, isSmall]);
	return place;
}

function leftFree(panel: HTMLElement): readonly Box[] {
	const field = document.activeElement?.closest("input, textarea, [contenteditable]");
	return [...document.querySelectorAll(LEFT_FREE), ...(field ? [field] : [])]
		.filter((element) => !panel.contains(element))
		.map((element) => element.getBoundingClientRect())
		.filter(({ width, height }) => width > 0 && height > 0);
}
