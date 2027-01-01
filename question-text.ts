import type { ThingId } from "@earendil-works/pi-roam/v1";

/** What stands under a question, in the order it was written. `thing`: a widget, document or board of the asking session. */
export type QuestionPart =
	| { readonly kind: "words" | "step" | "command"; readonly text: string }
	| { readonly kind: "picture"; readonly thing: ThingId };

/**
 * Reads a question's text: its first line, then what its other lines stand for. Lines of no known form stay words. The
 * addresses and paths of the first line stand under it again, as where it is shown they can't be pressed.
 */
export function readQuestion(text: string): { readonly question: string; readonly parts: readonly QuestionPart[] } {
	const lines = text.trim().split("\n");
	const at = Math.max(
		0,
		lines.findIndex((line) => partOf(line).kind !== "picture"),
	);
	const first = partOf(lines[at]!);
	const read: QuestionPart[] = [];
	for (const line of first.kind === "words" ? lines.toSpliced(at, 1, ...addressesAndPaths(first.text)) : lines) {
		const part = partOf(line);
		const last = read.at(-1);
		if (part.kind === "words" && last?.kind === "words")
			read[read.length - 1] = { kind: "words", text: `${last.text}\n${part.text}` };
		else read.push(part);
	}
	const parts = read
		.map((part) => (part.kind === "words" ? { ...part, text: part.text.trim() } : part))
		.filter((part) => part.kind !== "words" || part.text !== "");
	return { question: first.kind === "picture" ? text : first.text.trim(), parts };
}

function addressesAndPaths(line: string): readonly string[] {
	return readRuns(line).flatMap(({ kind, text }) =>
		kind === "words" ? [] : [kind === "path" ? `\`${text}\`` : text],
	);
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
	/** What follows "Then:" at the start of a line; empty without one. */
	readonly next: string;
	readonly recommended: boolean;
} {
	const [first = "", ...rest] = choice.split("\n");
	const label = first.replace(/\s*\(recommended\)\s*$/i, "");
	const [note = "", next = ""] = rest.join("\n").split(/^\s*then:(.*)/ims);
	return { label, note: note.trim(), next: next.trim(), recommended: label !== first };
}

/** A piece of a line: words, a web address, or the path of a file or folder that stood in backticks. */
export type Run = { readonly kind: "words" | "address" | "path"; readonly text: string };

/** Reads a line's web addresses and paths; all else stays words as written. */
export function readRuns(line: string): readonly Run[] {
	const runs: Run[] = [];
	let end = 0;
	for (const found of line.matchAll(ADDRESS_OR_PATH)) {
		const { path } = found.groups!;
		const text = path ?? withoutSentenceEnd(found[0]);
		if (found.index > end) runs.push({ kind: "words", text: line.slice(end, found.index) });
		runs.push({ kind: path === undefined ? "address" : "path", text });
		end = found.index + (path === undefined ? text.length : found[0].length);
	}
	if (end < line.length) runs.push({ kind: "words", text: line.slice(end) });
	return runs;
}

const ADDRESS_OR_PATH = /https?:\/\/[^\s<>"`]+|`(?<path>(?:~|\.{0,2})\/[^`\n]+|[^\s`:]+\/[^\s`]*)`/g;

/** An address without the marks that end the sentence around it; a bracket it opened itself stays. */
function withoutSentenceEnd(address: string): string {
	const trimmed = address.replace(/[.,;:!?'*]+$/, "");
	if (!trimmed.endsWith(")") || trimmed.split("(").length >= trimmed.split(")").length) return trimmed;
	return withoutSentenceEnd(trimmed.slice(0, -1));
}
