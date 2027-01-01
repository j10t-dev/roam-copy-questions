/** Whether `link` takes a person on the page `here` somewhere else: not where it names the chat they are in. */
export function leadsAway(link: string, here: string): boolean {
	const from = new URL(here).pathname;
	const to = new URL(link, here).pathname;
	// From the Inbox every chat is elsewhere, and a thing's own page isn't the chat.
	if (from.includes("/~inbox") || /\/t\/|\/~/.test(to)) return true;
	const place = placeOf(to);
	return place === undefined || place !== placeOf(from);
}

/** The id of the place a path of Roam's leads to: the last one before what it shows there. */
function placeOf(path: string): string | undefined {
	return path
		.split(/\/(?:~|t\/)/, 1)[0]
		?.split("/")
		.findLast((part) => /^[0-9a-f-]{36}$/.test(part));
}
