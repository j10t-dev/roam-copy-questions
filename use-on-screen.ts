import type { RequestId } from "@earendil-works/pi-roam/v1";
import { useEffect, useState } from "react";

/** How often it looks: no event tells that a page scrolled a question away or laid something over it. */
const LOOK_AGAIN_MS = 200;

/** Whether the steps of `request` stand on the page for the reader, somewhere else than in its pinned panel. */
export function useOnScreen(request: RequestId): boolean {
	const [is, setIs] = useState(() => isOnScreen(request));
	useEffect(() => {
		const timer = setInterval(() => setIs(isOnScreen(request)), LOOK_AGAIN_MS);
		return () => clearInterval(timer);
	}, [request]);
	return is;
}

/** Seen by the middle of the steps: in the window, and under nothing but the panel. */
function isOnScreen(request: RequestId): boolean {
	return [...document.querySelectorAll(`[data-question-form="${request}"] [data-question-parts]`)]
		.filter((steps) => !isInPanel(steps))
		.some((steps) => {
			const { left, top, width, height } = steps.getBoundingClientRect();
			const inFront = document
				.elementsFromPoint(left + width / 2, top + height / 2)
				.find((element) => !isInPanel(element));
			return inFront !== undefined && steps.contains(inFront);
		});
}

function isInPanel(element: Element): boolean {
	return element.closest("[data-question-pinned]") !== null;
}
