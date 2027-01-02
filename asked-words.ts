import { readQuestion } from "./question-text.ts";

/** What of Roam's question type says in plain text what was asked; a later Roam may have no such function. */
type Described = { describeInput?(input: unknown): string };

/** Roam's own function on the one put in its place, so that this plugin, started again, puts none in place of its own. */
const ROAMS = Symbol.for("j10t.copy-questions.roams-describe-input");

/**
 * Has `type` say a question's first line alone, where Roam shows what was asked without its form, as under an answer: the
 * other lines are steps, commands and the ids of pictures, which only the form draws. Roam's own words stand for an input
 * that can't be read.
 */
export function withFirstLine(type: Described): void {
	const now = type.describeInput;
	if (typeof now !== "function") return;
	const roams = (now as { readonly [ROAMS]?: typeof now })[ROAMS] ?? now;
	const describeInput = (input: unknown): string => {
		try {
			// Cast: another form of input throws, and is caught.
			return readQuestion((input as { readonly question: string }).question).question;
		} catch {
			return roams.call(type, input);
		}
	};
	type.describeInput = Object.assign(describeInput, { [ROAMS]: roams });
}
