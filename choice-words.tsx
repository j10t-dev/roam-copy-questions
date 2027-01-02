import type { SessionId } from "@earendil-works/pi-roam/v1";
import { plugin, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import { readChoice } from "./question-text.ts";
import { QuestionWords } from "./question-words.tsx";
import styles from "./web.module.css";

/** The droid of a session's workspace, as the sidebar has it. Your move draws it; without that plugin there is none. */
const Droid = plugin("j10t.your-move").component<{ readonly session: SessionId }>("droid");

/** A choice: its name, its note and what comes next, and apart from these facts whether and why it is the agent's pick. */
export function ChoiceWords({
	choice,
	session,
	hasWords = false,
}: {
	readonly choice: string;
	/** The session that asks; none for a plugin's own code. */
	readonly session: SessionId | undefined;
	/** Whether to say that words of the person's own go with it. */
	readonly hasWords?: boolean;
}) {
	const { t } = useMessages(messages);
	const { label, why, note, next, recommended } = readChoice(choice);
	return (
		<>
			<span className={styles.named}>
				<QuestionWords text={label} />
				{hasWords && t("withWords")}
			</span>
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
			{(recommended || why !== "") && (
				<span className={styles.opinion} data-question-opinion="">
					{session !== undefined && <Droid session={session} />}
					<span>
						{recommended && t("myPick", why !== "")}
						<QuestionWords text={why} />
					</span>
				</span>
			)}
		</>
	);
}
