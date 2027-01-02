import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { ChoiceWords } from "./choice-words.tsx";
import { messages } from "./messages.ts";
import { readChoice, readLine } from "./question-text.ts";
import { isSelecting } from "./question-words.tsx";
import styles from "./web.module.css";

/** An answer that one press sends or, where its question asks for Send, only chooses. */
export function ChoiceBlock({
	choice,
	session,
	hasWords,
	isChosen,
	canPress,
	onPress,
}: {
	readonly choice: string;
	/** The session that asks; none for a plugin's own code. */
	readonly session: SessionId | undefined;
	/** Whether words of the person's own go with it. */
	readonly hasWords: boolean;
	/** Whether it is the one chosen; `undefined` where a press sends. */
	readonly isChosen: boolean | undefined;
	readonly canPress: boolean;
	readonly onPress: (block: Element) => void;
}): ReactNode {
	return (
		// biome-ignore lint/a11y/useSemanticElements: Firefox lets no text in a button be selected
		<div
			aria-disabled={!canPress}
			aria-pressed={isChosen}
			className={styles.block}
			data-coding-answer={choice}
			onClick={(event) => {
				if (canPress && !isForInside(event) && !isSelecting(event)) onPress(event.currentTarget);
			}}
			onKeyDown={(event) => {
				if (!canPress || isForInside(event) || !isPress(event)) return;
				event.preventDefault();
				onPress(event.currentTarget);
			}}
			role="button"
			tabIndex={canPress ? 0 : -1}
		>
			<ChoiceWords choice={choice} hasWords={hasWords} session={session} />
		</div>
	);
}

/** The answer that was pressed, in its place until its question goes. */
export function SentBlock({
	choice,
	hasWords,
	isThere,
}: {
	readonly choice: string;
	readonly hasWords: boolean;
	readonly isThere: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	return (
		<output className={styles.sent} data-question-sent="">
			{t(isThere ? "sentChoice" : "sendingChoice", readLine(readChoice(choice).label), hasWords)}
		</output>
	);
}

/** Whether a key presses a button: one held down since before, or part of a shortcut, doesn't. */
function isPress({ key, repeat, shiftKey, ctrlKey, altKey, metaKey }: KeyboardEvent): boolean {
	return (key === "Enter" || key === " ") && !(repeat || shiftKey || ctrlKey || altKey || metaKey);
}

/** Whether a press was for a link, a file's chip or a Copy button among the block's words. */
function isForInside({ target, currentTarget }: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>): boolean {
	return (target as Element).closest("a, button, [role=button]") !== currentTarget;
}
