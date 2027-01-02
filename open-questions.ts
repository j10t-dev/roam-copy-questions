import { Question, RequestInbox, type RequestView, type Static } from "@earendil-works/pi-roam/v1";
import { PageConnection, useAction, useHeld, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";

/** A question an agent asked, open or over. */
export type AskedQuestion = RequestView & { readonly input: Static<typeof Question.input> };

const READ = ["revision"] as const;
const PAGE = 100;

/** The agents' questions that the reader may answer, newest first; `undefined` until they were read. */
export function useOpenQuestions(): readonly AskedQuestion[] | undefined {
	const hold = useHeld(RequestInbox, {}, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	// What was being read as the connection went is read again once it is back.
	const connection = useRegistry(PageConnection) ?? "connected";
	const [questions, setQuestions] = useState<readonly AskedQuestion[]>();
	// biome-ignore lint/correctness/useExhaustiveDependencies: a changed Inbox is read again
	useEffect(() => {
		if (held === undefined || connection !== "connected") return;
		let isCurrent = true;
		void overlap((ctx) => held.plain.actionablePage({ limit: PAGE }, ctx)).then((read) => {
			if (!isCurrent || read.kind !== "done") return;
			setQuestions(read.value.rows.filter(isAgentsQuestion).sort((a, b) => b.raisedAt - a.raisedAt));
		});
		return () => {
			isCurrent = false;
		};
	}, [held, connection, revision, overlap]);
	return questions;
}

/** A question without a session is a plugin's own code's, which may count on getting one of its choices. */
export function isAgentsQuestion(row: RequestView): row is AskedQuestion {
	return row.type === Question.name && row.conversation?.session !== undefined;
}
