import { CopyButton, Link } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { PathChip } from "@earendil-works/pi-roam/v1/web/transcript";
import { Fragment, type MouseEvent } from "react";
import { messages } from "./messages.ts";
import { readRuns } from "./question-text.ts";
import styles from "./web.module.css";

/** A line of a question: its web addresses open in a new tab, its paths as in an answer, and both can be copied. */
export function QuestionWords({ text }: { readonly text: string }) {
	const { t } = useMessages(messages);
	return readRuns(text).map(({ kind, text: run }, at) => {
		// biome-ignore lint/suspicious/noArrayIndexKey: a question's text never changes
		if (kind === "words") return <Fragment key={at}>{run}</Fragment>;
		return (
			// biome-ignore lint/suspicious/noArrayIndexKey: a question's text never changes
			<Fragment key={at}>
				{kind === "path" ? (
					<PathChip path={run} />
				) : (
					// Not draggable: a drag over it selects its text.
					<Link draggable={false} href={run} onClick={stayAfterSelecting} rel="noreferrer" target="_blank">
						{run}
					</Link>
				)}
				<CopyButton
					aria-label={t(kind === "path" ? "copyPath" : "copyAddress")}
					className={styles.copy}
					type="button"
					value={run}
				/>
			</Fragment>
		);
	});
}

/** A drag over the link that ends on it counts as a press too; Enter on it (`detail` 0) never is one. */
function stayAfterSelecting(event: MouseEvent): void {
	const selection = getSelection();
	if (event.detail > 0 && selection?.isCollapsed === false && selection.containsNode(event.currentTarget, true))
		event.preventDefault();
}
