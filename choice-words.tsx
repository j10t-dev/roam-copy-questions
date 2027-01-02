import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { readChoice } from "./question-text.ts";
import { QuestionWords } from "./question-words.tsx";
import styles from "./web.module.css";

/** A choice's name, whether and why it is the agent's pick, and under them its note and what comes next. */
export function ChoiceWords({
	choice,
	hasWords = false,
}: {
	readonly choice: string;
	/** Whether to say that words of the person's own go with it. */
	readonly hasWords?: boolean;
}) {
	const { t } = useMessages(messages);
	const { label, why, note, next, recommended } = readChoice(choice);
	return (
		<>
			<span className={styles.named}>
				<span>
					<QuestionWords text={label} />
					{hasWords && t("withWords")}
				</span>
				{recommended && <span className={styles.pick}>{t("myPick")}</span>}
			</span>
			{why !== "" && (
				<span className={styles.why}>
					<QuestionWords text={why} />
				</span>
			)}
			{note !== "" && (
				<span className={styles.note}>
					<QuestionWords text={note} />
				</span>
			)}
			{next !== "" && (
				<span className={styles.note}>
					<span className={styles.next}>{t("next")}</span> <QuestionWords text={next} />
				</span>
			)}
		</>
	);
}
