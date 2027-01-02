// A window of its own for the question, which the browser keeps above all others (Document Picture-in-Picture).

import { createContext, type MouseEvent } from "react";

const SIZE = { width: 640, height: 560 };

/** A name no other window has: a desktop that tiles windows can be told by it to float this one (README, "Limits"). */
const TITLE = "Roam pinned steps";

type WithOwnWindows = { readonly documentPictureInPicture?: { requestWindow(size: typeof SIZE): Promise<Window> } };

/** Whether what draws is in that window. A page an agent made reaches nobody from there: Roam listens in its own window. */
export const InOwnWindow = createContext(false);

/** Whether this browser has such windows: Firefox and Chrome on a computer do. */
export function canOpenOwnWindow(): boolean {
	return (window as WithOwnWindows).documentPictureInPicture !== undefined;
}

/**
 * Opens it, in Roam's look. Call it on a press: browsers open none unasked. It closes with Roam's page; `onClosed` runs
 * once it is closed.
 */
export async function openOwnWindow(onClosed: () => void): Promise<Window> {
	const own = await (window as Required<WithOwnWindows>).documentPictureInPicture.requestWindow(SIZE);
	own.document.title = TITLE;
	for (const { name, value } of document.documentElement.attributes)
		own.document.documentElement.setAttribute(name, value);
	for (const sheet of document.querySelectorAll("link[rel=stylesheet]"))
		own.document.head.append(own.document.importNode(sheet, true));
	own.addEventListener("pagehide", onClosed, { once: true });
	return own;
}

/** Follows a press on a link to this Roam in Roam's own window: this one has no pages. */
export function followInRoam(event: MouseEvent<HTMLElement>): void {
	const link = (event.target as Element).closest("a");
	if (link === null || link.target === "_blank" || event.defaultPrevented) return;
	event.preventDefault();
	const there = document.createElement("a");
	there.href = link.href;
	document.body.append(there);
	there.click();
	there.remove();
	window.focus();
}
