// Opens a chat at its waiting question where its card is taller than what shows: Roam opens every chat at its end, which
// can leave the question itself above the screen. The place is Roam's own for a message that a link names.

import type { RequestId } from "@earendil-works/pi-roam/v1";
import { redirect, useRequest, useScreenId } from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { whereAsked } from "./where-asked.ts";

/** How long after a page came a chat may still be opening, and how often it is looked at meanwhile. */
const OPENING_MS = 10_000;
const LOOK_AGAIN_MS = 100;

/** What a person does to a page. After it, the page is where they want it. */
const TAKEN_BY = ["pointerdown", "touchstart", "wheel", "keydown"] as const;

/** On every page, for as long as the page lives. */
export function QuestionFirst(): ReactNode {
	const screen = useScreenId();
	const place = placeShown();
	const [cutOff, setCutOff] = useState<RequestId>();
	// Back leads to a screen seen before, which Roam puts where the person left it.
	const seen = useRef(new Set<string>());
	// biome-ignore lint/correctness/useExhaustiveDependencies: by the place alone, as another tab of it is a screen too
	useEffect(() => {
		setCutOff(undefined);
		if (seen.current.has(screen)) return;
		const over = new AbortController();
		const from = Date.now();
		let before: string | undefined;
		const timer = setInterval(() => {
			const found = questionCutOff();
			// Twice at the same place: until then the chat is still being drawn.
			if (found !== undefined && found.at === before) {
				setCutOff(found.request);
				over.abort();
			} else if (Date.now() - from > OPENING_MS) over.abort();
			before = found?.at;
		}, LOOK_AGAIN_MS);
		over.signal.addEventListener("abort", () => clearInterval(timer));
		for (const type of TAKEN_BY)
			addEventListener(type, () => over.abort(), { capture: true, passive: true, signal: over.signal });
		return () => over.abort();
	}, [place]);
	useEffect(() => {
		seen.current.add(screen);
	}, [screen]);
	return cutOff === undefined ? null : <ToQuestion key={`${place}/${cutOff}`} request={cutOff} />;
}

/** The chat or workspace the address names, without which of its tabs is in front. */
function placeShown(): string | undefined {
	return location.pathname.split("/-/")[0]!.split("/").at(-1);
}

/** The newest waiting question of the chat open, where its heading is above what shows of that chat. */
function questionCutOff(): { readonly request: RequestId; readonly at: string } | undefined {
	// A link already led to a message.
	if (document.querySelector("[data-reveal-entry]") !== null) return undefined;
	const form = [
		...document.querySelectorAll<HTMLElement>("[data-coding-app] [data-follows-end] form[data-question-form]"),
	].at(-1);
	const heading = form?.closest("[data-reveal-border]")?.querySelector("h3")?.getBoundingClientRect().top;
	const top = form?.closest("[data-follows-end]")?.getBoundingClientRect().top;
	if (form === undefined || heading === undefined || top === undefined || heading >= top) return undefined;
	// Cast: what this plugin's form wrote there.
	const request = form.dataset.questionForm as RequestId;
	return { request, at: `${request} ${heading}` };
}

function ToQuestion({ request }: { readonly request: RequestId }): ReactNode {
	const { shown } = useRequest(request);
	const asked = shown && whereAsked(shown);
	return asked === undefined ? null : (
		<TranscriptEntryLink {...asked}>{(href) => <Redirect to={href} />}</TranscriptEntryLink>
	);
}

/** In place of the chat's own address, so that Back leads where it did. */
function Redirect({ to }: { readonly to: string }): ReactNode {
	useEffect(() => redirect(to), [to]);
	return null;
}
