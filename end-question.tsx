import { Button, Stack } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

/** Asks, in place of a question's buttons, whether to end the question for good. Any other press keeps it. */
export function EndQuestion({
	canEnd,
	onEnd,
	onKeep,
}: {
	readonly canEnd: boolean;
	readonly onEnd: () => void;
	/** `how`: with the button, which had the focus, or by a press elsewhere. */
	readonly onKeep: (how: "button" | "elsewhere") => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const [askedAt] = useState(Date.now);
	const row = useRef<HTMLDivElement>(null);
	const keepUnlessInside = useEffectEvent(({ target }: MouseEvent) => {
		if (!row.current?.contains(target as Node)) onKeep("elsewhere");
	});
	useEffect(() => {
		// The popped out window has a document of its own.
		const { ownerDocument } = row.current!;
		const onClick = (event: MouseEvent) => keepUnlessInside(event);
		// On its way down: the press that made this ask has passed there already.
		ownerDocument.addEventListener("click", onClick, { capture: true });
		return () => ownerDocument.removeEventListener("click", onClick, { capture: true });
	}, []);
	return (
		<Stack align="center" className={styles.buttons} direction="row" gap="small" ref={row} wrap="wrap">
			<output>{t("endAsk")}</output>
			{/* The focus: a second Enter keeps the question, and it isn't lost with the button that had it. */}
			<Button autoFocus data-question-keep="" hierarchy="secondary" onClick={() => onKeep("button")} type="button">
				{t("endKeep")}
			</Button>
			<Button
				data-question-end=""
				disabled={!canEnd}
				hierarchy="secondary"
				onClick={() => {
					if (!isSecondOfDouble(askedAt)) onEnd();
				}}
				semantic="negative"
				type="button"
			>
				{t("end")}
			</Button>
		</Stack>
	);
}

/** Whether a press now is the second of a double one, where a press at `changedAt` put other buttons under the pointer. */
export function isSecondOfDouble(changedAt: number): boolean {
	return Date.now() - changedAt < 400;
}
