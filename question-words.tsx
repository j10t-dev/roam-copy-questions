import { Link } from "@earendil-works/elanor-react";
import { useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { PathChip } from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, type MouseEvent, type ReactNode, use } from "react";
import { Copy } from "./copy.tsx";
import { leadsAway } from "./leads-away.ts";
import { messages } from "./messages.ts";
import { type Run, readRuns } from "./question-text.ts";
import styles from "./web.module.css";

/** Called when a press on the question's words leads to another page of this Roam, away from the question. */
export const LeavesPage = createContext<() => void>(() => {});

/**
 * A line of a question. Web addresses open in a new tab, this Roam's own and the chats it names on the page itself, and
 * paths as in an answer. Addresses and paths can be copied.
 */
export function QuestionWords({ text }: { readonly text: string }) {
	// biome-ignore lint/suspicious/noArrayIndexKey: a question's text never changes
	return readRuns(text).map((run, at) => <RunView key={at} run={run} />);
}

function RunView({ run }: { readonly run: Run }): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const leave = use(LeavesPage);
	switch (run.kind) {
		case "words":
			return run.text;
		case "place": {
			const href = links.href({ kind: "workspace", workspace: run.place });
			return (
				<Link href={href} onClick={() => leadsAway(href, location.href) && leave()}>
					{run.text}
				</Link>
			);
		}
		case "path":
			return (
				<>
					<PathChip path={run.text} />
					<Copy aria-label={t("copyPath")} className={styles.copy} value={run.text} />
				</>
			);
		case "address": {
			const isOwn = isPageOfRoam(run.text);
			return (
				<>
					<Link
						// Not draggable: a drag over it selects its text.
						draggable={false}
						href={run.text}
						onClick={(event) => {
							stayAfterSelecting(event);
							if (isOwn && !event.defaultPrevented && leadsAway(run.text, location.href)) leave();
						}}
						{...(isOwn ? {} : { rel: "noreferrer", target: "_blank" })}
					>
						{run.text}
					</Link>
					<Copy aria-label={t("copyAddress")} className={styles.copy} value={run.text} />
				</>
			);
		}
	}
}

/** Whether `address` is a chat, a place or Roam's start page here, and no file or page a plugin serves. */
function isPageOfRoam(address: string): boolean {
	const url = URL.parse(address);
	return url?.origin === location.origin && /^\/(?:$|w\/|at\/)/.test(url.pathname);
}

/** A drag over the link that ends on it counts as a press too. */
function stayAfterSelecting(event: MouseEvent<HTMLElement>): void {
	if (isSelecting(event)) event.preventDefault();
}

/** Whether a click ends a drag that selected words of the element it is on. A key's click (`detail` 0) never does. */
export function isSelecting({ detail, currentTarget }: MouseEvent<HTMLElement>): boolean {
	const selection = currentTarget.ownerDocument.getSelection();
	return detail > 0 && selection?.isCollapsed === false && selection.containsNode(currentTarget, true);
}
