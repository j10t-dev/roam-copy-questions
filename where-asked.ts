import { checkValue, type RequestView } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ComponentProps } from "react";

type Asked = ComponentProps<typeof TranscriptEntryLink>;

/** The message that asked, as links name it. */
export function whereAsked({ conversation: asked }: RequestView): Omit<Asked, "children"> | undefined {
	if (asked?.entry === undefined) return undefined;
	const { session, key: conversation } = asked;
	const entry = Number(asked.entry);
	if (checkValue(ConversationKey, conversation) !== undefined || !Number.isSafeInteger(entry)) return undefined;
	// Casts: both are checked just above.
	return { session, conversation: conversation as Asked["conversation"], entry: entry as Asked["entry"] };
}
