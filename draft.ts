import { arr, int, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { questionsWeb } from "./web-plugin.ts";

/**
 * What a person did with a question and hasn't sent. `picked`: a choice by its place, `OWN`, or nothing yet. `written`
 * stays when a choice is picked. `ticked`: the steps done, by their place in the question's parts.
 */
export type Draft = Static<typeof Draft>;
const Draft = obj({ picked: str(), written: str(), ticked: arr(int()) });

export const OWN = "own";

/** Each question's draft: one wherever the question is shown, and kept when the page is loaded again. */
export const DraftSlot = questionsWeb.pageSlot<Draft>("draft", {
	initial: { picked: "", written: "", ticked: [] },
	stored: { version: 1, schema: Draft, evict: "last" },
});
