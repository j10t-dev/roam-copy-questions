import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";

/** What stands under a question, in the order it was written. `thing`: a widget, document or board of the asking session. */
export type QuestionPart =
	| { readonly kind: "words" | "step" | "command"; readonly text: string }
	| { readonly kind: "picture"; readonly thing: ThingId };

/**
 * Reads a question's text: its first line, then what its other lines stand for. Lines of no known form stay words. The
 * addresses and paths of the first line stand under it again, as where it is shown they can't be pressed.
 */
export function readQuestion(text: string): { readonly question: string; readonly parts: readonly QuestionPart[] } {
	const all = text.trim().split("\n");
	const shown = all.filter((line) => !ASKS_FOR_SEND.test(line));
	const lines = shown.length === 0 ? all : shown;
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
	return { question: first.kind === "picture" ? text : readLine(first.text).trim(), parts };
}

/**
 * Whether one of the question's lines says that a press on a choice must only choose, and Send send it: for an answer that
 * sends, buys, deletes or lets somebody in. Read loosely, as a mark that is missed would cost more than one too many.
 */
export function asksForSend(text: string): boolean {
	return text.split("\n").some((line) => ASKS_FOR_SEND.test(line));
}

const ASKS_FOR_SEND = /^\W*asks for send\W*$/i;

function addressesAndPaths(line: string): readonly string[] {
	return readRuns(line)
		.filter(({ kind }) => kind !== "words")
		.map(asWritten);
}

function asWritten(run: Run): string {
	switch (run.kind) {
		case "words":
		case "address":
			return run.text;
		case "path":
			return `\`${run.text}\``;
		case "place":
			return `[${run.text}](${run.place})`;
	}
}

/** A line where nothing can be pressed: the names of chats without their ids. */
export function readLine(line: string): string {
	return readRuns(line)
		.map((run) => (run.kind === "place" ? run.text : asWritten(run)))
		.join("");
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

/** Reads a choice: its first line, its note, what the agent does once it is picked, and whether and why it is its pick. */
export function readChoice(choice: string): {
	readonly label: string;
	/** What follows "Why:" at the start of a line; empty without one. */
	readonly why: string;
	readonly note: string;
	/** What follows "Then:" at the start of a line; empty without one. */
	readonly next: string;
	readonly recommended: boolean;
} {
	const [first = "", ...rest] = choice.split("\n");
	const label = first.replace(/\s*\(recommended\)\s*$/i, "");
	const why = rest.find((line) => WHY.test(line));
	const others = rest.filter((line) => line !== why).join("\n");
	const [note = "", next = ""] = others.split(/^\s*then:(.*)/ims);
	return {
		label,
		why: why?.replace(WHY, "").trim() ?? "",
		note: note.trim(),
		next: next.trim(),
		recommended: label !== first,
	};
}

const WHY = /^\s*why:/i;

/** A choice's name, as the card shows it. */
export function nameOf(choice: string): string {
	return readLine(readChoice(choice).label).trim();
}

/**
 * What the agent gets for `choice` of `choices`, and Roam shows as the person's answer: its name, and what comes next, as
 * some that read answers never see the choices. Whole, where its name alone wouldn't tell it from another.
 */
export function answerFor(choice: string, choices: readonly string[]): string {
	const name = nameOf(choice);
	const { next } = readChoice(choice);
	if (name === "" || choices.some((other) => other !== choice && nameOf(other) === name)) return choice;
	return next === "" ? name : `${name}\nThen: ${readLine(next)}`;
}

/**
 * A piece of a line: words, a web address, the path of a file or folder that stood in backticks, or the name of a chat
 * or workspace with its id, `[name](id)`.
 */
export type Run =
	| { readonly kind: "words" | "address" | "path"; readonly text: string }
	| { readonly kind: "place"; readonly text: string; readonly place: WorkspaceId };

/** Reads a line's addresses, paths and names of chats; all else stays words as written. */
export function readRuns(line: string): readonly Run[] {
	const runs: Run[] = [];
	let end = 0;
	for (const found of line.matchAll(LEADS_ELSEWHERE)) {
		const { path, name, place } = found.groups!;
		if (found.index > end) runs.push({ kind: "words", text: line.slice(end, found.index) });
		end = found.index + found[0].length;
		// Cast: the id's form is checked by the pattern; whether the reader may open it is asked where it leads.
		if (name !== undefined) runs.push({ kind: "place", text: name, place: place as WorkspaceId });
		else if (path !== undefined) runs.push({ kind: "path", text: path });
		else {
			const text = withoutSentenceEnd(found[0]);
			runs.push({ kind: "address", text });
			end = found.index + text.length;
		}
	}
	if (end < line.length) runs.push({ kind: "words", text: line.slice(end) });
	return runs;
}

const LEADS_ELSEWHERE = new RegExp(
	[
		`https?://[^\\s<>"\`]+`,
		"`(?<path>(?:~|\\.{0,2})/[^`\\n]+|[^\\s`:]+/[^\\s`]*)`",
		`\\[(?<name>[^\\]\\n]+)\\]\\((?<place>${UUID})\\)`,
	].join("|"),
	"gi",
);

/** An address without the marks that end the sentence around it; a bracket it opened itself stays. */
function withoutSentenceEnd(address: string): string {
	const trimmed = address.replace(/[.,;:!?'*]+$/, "");
	if (!trimmed.endsWith(")") || trimmed.split("(").length >= trimmed.split(")").length) return trimmed;
	return withoutSentenceEnd(trimmed.slice(0, -1));
}
