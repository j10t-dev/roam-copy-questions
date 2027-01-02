import { Checkbox, CodeSnippet, SelectionControlAndLabel, Text } from "@earendil-works/elanor-react";
import type { SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { HostedView, useMessages } from "@earendil-works/pi-roam/v1/web";
import { ThingItem } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, use, useState } from "react";
import { Copy } from "./copy.tsx";
import { messages } from "./messages.ts";
import { InOwnWindow } from "./own-window.ts";
import type { QuestionPart } from "./question-text.ts";
import { QuestionWords } from "./question-words.tsx";
import styles from "./web.module.css";

/** What stands under a question: steps, commands to copy, pictures. Without `onTick` it is over: the steps are only read. */
export function QuestionParts({
	parts,
	session,
	ticked = NONE,
	onTick,
	hasPages = onTick !== undefined,
}: {
	readonly parts: readonly QuestionPart[];
	/** The session that asks, where the reader may open it: a picture is a thing in it. */
	readonly session: SessionId | undefined;
	/** The steps ticked, by their place in `parts`. */
	readonly ticked?: ReadonlySet<number>;
	readonly onTick?: (ticked: ReadonlySet<number>) => void;
	/** Whether a picture is drawn here; else only its card. */
	readonly hasPages?: boolean;
}) {
	if (parts.length === 0) return null;
	return (
		<div className={styles.parts} data-question-parts="">
			{parts.map((part, at) => (
				<Part
					done={ticked.has(at)}
					// biome-ignore lint/suspicious/noArrayIndexKey: a question's text never changes
					key={at}
					onDone={onTick && ((done) => onTick(withStep(ticked, at, done)))}
					hasPages={hasPages}
					part={part}
					session={session}
				/>
			))}
		</div>
	);
}

function Part({
	part,
	session,
	done,
	onDone,
	hasPages,
}: {
	readonly part: QuestionPart;
	readonly session: SessionId | undefined;
	readonly done: boolean;
	readonly onDone: ((done: boolean) => void) | undefined;
	readonly hasPages: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	switch (part.kind) {
		case "words":
			return <ReadWords text={part.text} />;
		case "step":
			if (onDone === undefined) return <ReadWords text={part.text} />;
			return (
				<SelectionControlAndLabel
					control={
						<Checkbox.Root checked={done} onCheckedChange={onDone}>
							<Checkbox.Indicator />
						</Checkbox.Root>
					}
				>
					<span className={styles.words}>
						<QuestionWords text={part.text} />
					</span>
				</SelectionControlAndLabel>
			);
		case "command":
			return (
				<CodeSnippet
					actions={<Copy aria-label={t("copyCommand")} value={part.text} />}
					className={styles.command}
					variant="line"
				>
					{part.text}
				</CodeSnippet>
			);
		case "picture":
			return session === undefined ? null : <Picture inside={hasPages} session={session} thing={part.thing} />;
	}
}

function ReadWords({ text }: { readonly text: string }) {
	return (
		<Text className={styles.words}>
			<QuestionWords text={text} />
		</Text>
	);
}

const NONE: ReadonlySet<number> = new Set();

function withStep(ticked: ReadonlySet<number>, step: number, done: boolean): ReadonlySet<number> {
	const next = new Set(ticked);
	if (done) next.add(step);
	else next.delete(step);
	return next;
}

/** A widget, document or board made in `session`, small enough to stand in a question, and its card that opens it. */
function Picture({
	session,
	thing,
	inside,
}: {
	readonly session: SessionId;
	readonly thing: ThingId;
	/** Whether it is drawn here; else only its card. */
	readonly inside: boolean;
}) {
	const { t } = useMessages(messages);
	const inOwnWindow = use(InOwnWindow);
	const [piece, setPiece] = useState<readonly string[]>([]);
	return (
		<div data-question-picture={thing}>
			{inside && !inOwnWindow && (
				<div className={styles.picture}>
					<HostedView onPiece={setPiece} piece={piece} target={{ kind: "thing", workspace: session, thing }} />
				</div>
			)}
			<ThingItem said={t("pictureShown")} session={session} thing={thing} unseen={t("pictureUnseen")} />
		</div>
	);
}
