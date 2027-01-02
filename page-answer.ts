// What a page an agent made (a widget) and this plugin say to each other about the question that shows it. The page posts
// to its parent window, as Roam's own `pi.send` does.

import { checkValue, lit, obj, opt, type RequestId, str } from "@earendil-works/pi-roam/v1";
import { answerFor, nameOf, readQuestion } from "./question-text.ts";

export const PAGE_CHANNEL = "j10t.copy-questions";

/** The page asks how its question stands, now and at each change. `request`: the one it was made for, if it knows. */
const Watch = obj({ channel: lit(PAGE_CHANNEL), kind: lit("watch"), request: opt(str()) });
/** The person finished on the page, and `text` is their answer to its question. `id`: the page's own, to know the reply. */
const Answer = obj({
	channel: lit(PAGE_CHANNEL),
	kind: lit("answer"),
	id: opt(str()),
	request: opt(str()),
	text: str(),
});

export type PageSays =
	| { readonly kind: "watch"; readonly request?: RequestId }
	| { readonly kind: "answer"; readonly id?: string; readonly request?: RequestId; readonly text: string };

/** What the page is told. `error`: why its answer wasn't taken; without one it was. */
export type PageHears =
	| { readonly kind: "question"; readonly state: "none" }
	| { readonly kind: "question"; readonly state: "open" | "over"; readonly request: RequestId }
	| { readonly kind: "question"; readonly state: "answered"; readonly request: RequestId; readonly said: string }
	| { readonly kind: "answered"; readonly id?: string; readonly error?: Refusal };
export type Refusal = "not-pressed" | "no-question" | "on-the-card" | "too-long" | "failed";

/** What a page said, if it is for this plugin. */
export function readPage(data: unknown): PageSays | undefined {
	// Casts: each is checked just before; `checkValue` doesn't narrow. Whether the request exists is asked where it is read.
	if (checkValue(Watch, data) === undefined) return data as Extract<PageSays, { kind: "watch" }>;
	return checkValue(Answer, data) === undefined ? (data as Extract<PageSays, { kind: "answer" }>) : undefined;
}

/** Whether `question` shows the page whose frame has this address: Roam puts the page's id in the path. */
export function showsPage(question: string, address: string): boolean {
	const path = new URL(address, "http://roam.invalid").pathname.split("/");
	return readQuestion(question).parts.some((part) => part.kind === "picture" && path.includes(part.thing));
}

const ON_THE_PAGE = "On the page: ";

/** The answer for what was said on the page: the only choice of that name, as from the card, or the words and where they were said. */
export function answerFrom(choices: readonly string[] = [], said: string): string {
	const words = said.trim();
	const named = choices.filter((choice) => nameOf(choice) === words);
	const choice = choices.find((choice) => choice.trim() === words) ?? (named.length === 1 ? named[0] : undefined);
	return choice === undefined ? `${ON_THE_PAGE}${words}` : answerFor(choice, choices);
}

/** What a page shows of an answer: its words, or the name of the choice. */
export function saidIn(answer: string): string {
	return answer.startsWith(ON_THE_PAGE) ? answer.slice(ON_THE_PAGE.length) : nameOf(answer);
}
