/**
 * Puts the caret in the message box of the chat that `card` stands in, where a keyboard is at hand: on a touch screen it
 * would bring up the one on the screen. Elsewhere, such as in the Inbox, nothing happens: the box there, if there is one,
 * may be another chat's.
 */
export function toMessageBox(card: Element): void {
	if (isTouched()) return;
	let around = card.closest(CHAT)?.parentElement;
	while (around && around.querySelector(BOX) === null) around = around.parentElement;
	// Around more than one chat, whose box it is can't be told.
	if (around?.querySelectorAll(CHAT).length !== 1) return;
	around.querySelector<HTMLElement>(BOX)?.focus({ preventScroll: true });
}

/** Whether the page is worked by touch. */
export function isTouched(): boolean {
	return matchMedia("(pointer: coarse)").matches;
}

/** Roam's list of a chat's messages, and its message box. They have no names for plugins. */
const CHAT = "[data-coding-app] [data-follows-end]";
const BOX = "[data-message]";
