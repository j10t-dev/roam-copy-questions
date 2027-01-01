import type { ThingId } from "@earendil-works/pi-roam/v1";

/** What stands under a question, in the order it was written. `thing`: a widget, document or board of the asking session. */
export type QuestionPart =
	| { readonly kind: "words" | "step" | "command"; readonly text: string }
	| { readonly kind: "picture"; readonly thing: ThingId };

/** Reads a question's text: its first words, then what its lines stand for. Lines of no known form stay words. */
export function readQuestion(text: string): { readonly question: string; readonly parts: readonly QuestionPart[] } {
	const read: QuestionPart[] = [];
	for (const line of text.split("\n")) {
		const part = partOf(line);
		const last = read.at(-1);
		if (part.kind === "words" && last?.kind === "words")
			read[read.length - 1] = { kind: "words", text: `${last.text}\n${part.text}` };
		else read.push(part);
	}
	const parts = read
		.map((part) => (part.kind === "words" ? { ...part, text: part.text.trim() } : part))
		.filter((part) => part.kind !== "words" || part.text !== "");
	const [first] = parts;
	if (first === undefined || first.kind === "picture") return { question: text, parts };
	return { question: first.text, parts: first.kind === "words" ? parts.slice(1) : parts };
}

const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

function partOf(line: string): QuestionPart {
	const step = /^\s*\d{1,2}[.)]\s+(.+)$/.exec(line)?.[1];
	if (step !== undefined) return { kind: "step", text: step.trim() };
	const command = /^\s*\$ (.+)$/.exec(line)?.[1];
	if (command !== undefined) return { kind: "command", text: command.trim() };
	const thing = new RegExp(`^\\s*picture:\\s*(${UUID})\\s*$`, "i").exec(line)?.[1];
	// Cast: the id's form is checked here; whether the reader may open it is asked where it is shown.
	if (thing !== undefined) return { kind: "picture", thing: thing as ThingId };
	return { kind: "words", text: line };
}

/** Reads a choice: its first line, its note, what the agent does once it is picked, and whether it recommends it. */
export function readChoice(choice: string): {
	readonly label: string;
	readonly note: string;
	/** From its line "Then: …"; empty without one. */
	readonly next: string;
	readonly recommended: boolean;
} {
	const [first = "", ...rest] = choice.split("\n");
	const label = first.replace(/\s*\(recommended\)\s*$/i, "");
	const next = rest.find((line) => NEXT.test(line));
	return {
		label,
		note: rest
			.filter((line) => line !== next)
			.join("\n")
			.trim(),
		next: next?.replace(NEXT, "").trim() ?? "",
		recommended: label !== first,
	};
}

const NEXT = /^\s*then:\s*(?=\S)/i;
