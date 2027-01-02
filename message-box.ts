/**
 * Puts the caret in the message box of the chat that `card` stands in, where a keyboard is at hand: on a touch screen it
 * would bring up the one on the screen. Elsewhere, such as in the Inbox, nothing happens: the box there, if there is one,
 * may be another chat's.
 */
export function toMessageBox(card: Element): void {
	if (isTouched()) return;
	let around = card.closest("[data-coding-app] [data-follows-end]")?.parentElement;
	while (around && around.querySelector(BOX) === null) around = around.parentElement;
	around?.querySelector<HTMLElement>(BOX)?.focus({ preventScroll: true });
}

/** Whether the page is worked by touch. */
export function isTouched(): boolean {
	return matchMedia("(pointer: coarse)").matches;
}

/** Roam's message box. It has no name for plugins. */
const BOX = "[data-message]";
