import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { ChoiceWords } from "./choice-words.tsx";
import { messages } from "./messages.ts";
import { readChoice, readLine } from "./question-text.ts";
import { isSelecting } from "./question-words.tsx";
import styles from "./web.module.css";

/** An answer that one press sends. */
export function ChoiceBlock({
	choice,
	canSend,
	onSend,
}: {
	readonly choice: string;
	readonly canSend: boolean;
	readonly onSend: () => void;
}): ReactNode {
	return (
		// biome-ignore lint/a11y/useSemanticElements: Firefox lets no text in a button be selected
		<div
			aria-disabled={!canSend}
			className={styles.block}
			data-coding-answer={choice}
			onClick={(event) => {
				if (canSend && !isForInside(event) && !isSelecting(event)) onSend();
			}}
			onKeyDown={(event) => {
				if (!canSend || isForInside(event) || (event.key !== "Enter" && event.key !== " ")) return;
				event.preventDefault();
				onSend();
			}}
			role="button"
			tabIndex={canSend ? 0 : -1}
		>
			<ChoiceWords choice={choice} />
		</div>
	);
}

/** The answer that was pressed, in its place until its question goes. */
export function SentBlock({ choice, isThere }: { readonly choice: string; readonly isThere: boolean }): ReactNode {
	const { t } = useMessages(messages);
	return (
		<output className={styles.sent} data-question-sent="">
			{t(isThere ? "sentChoice" : "sendingChoice", readLine(readChoice(choice).label))}
		</output>
	);
}

/** Whether a press was for a link, a file's chip or a Copy button among the block's words. */
function isForInside({ target, currentTarget }: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>): boolean {
	return (target as Element).closest("a, button, [role=button]") !== currentTarget;
}
