// Lets the person answer a question on the page it shows (`picture: <widget id>`): what they send there as their answer is
// given by them, as on the card, so the question is over everywhere at once and its agent hears it once. Only a page that
// its question names may, and only right after a press or a key: neither an agent nor the page's own script answers.

import { checkValue, Question, Request, type RequestId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useRequest } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import { type AskedQuestion, isAgentsQuestion, useOpenQuestions } from "./open-questions.ts";
import {
	answerFrom,
	PAGE_CHANNEL,
	type PageHears,
	type PageSays,
	type Refusal,
	readPage,
	saidIn,
	showsPage,
} from "./page-answer.ts";
import { asksForSend } from "./question-text.ts";

/** Something a page asked of this plugin. */
type Job = {
	readonly key: string;
	readonly frame: HTMLIFrameElement;
	readonly says: PageSays;
	/** Whether the person had just pressed something in this page. */
	readonly isPressed: boolean;
};

/** On every page, for as long as the page lives. */
export function PageAnswers(): ReactNode {
	const [jobs, setJobs] = useState<readonly Job[]>([]);
	const count = useRef(0);
	useEffect(() => {
		const heard = (event: MessageEvent<unknown>) => {
			const says = readPage(event.data);
			if (says === undefined) return;
			const frame = [...document.querySelectorAll<HTMLIFrameElement>("iframe[data-html-widgets-frame]")].find(
				({ contentWindow }) => contentWindow === event.source,
			);
			if (frame === undefined) return;
			const job = { key: String(count.current++), frame, says, isPressed: isPressedIn(frame) };
			setJobs((now) => [
				// A page that is loaded again watches anew.
				...now.filter(
					(one) => isThere(one) && !(says.kind === "watch" && one.says.kind === "watch" && one.frame === frame),
				),
				job,
			]);
		};
		addEventListener("message", heard);
		return () => removeEventListener("message", heard);
	}, []);
	const isWorking = jobs.length > 0;
	useEffect(() => {
		if (!isWorking) return;
		// No event tells that a page went with its tab or its card.
		const timer = setInterval(
			() => setJobs((now) => (now.every(isThere) ? now : now.filter(isThere))),
			LOOK_AGAIN_MS,
		);
		return () => clearInterval(timer);
	}, [isWorking]);
	if (!isWorking) return null;
	return <Jobs jobs={jobs} onDone={(done) => setJobs((now) => now.filter((job) => job !== done))} />;
}

const LOOK_AGAIN_MS = 5_000;
/** A page waits 10 seconds for a reply, and then sends its answer as a message: it mustn't be given after that. */
const GIVE_UP_MS = 8_000;

function isThere({ frame }: Job): boolean {
	return frame.isConnected;
}

/** A press anywhere counts for Roam's own window, so the page must also be where the person is. */
function isPressedIn(frame: HTMLIFrameElement): boolean {
	return navigator.userActivation.isActive && document.activeElement === frame;
}

function Jobs({ jobs, onDone }: { readonly jobs: readonly Job[]; readonly onDone: (job: Job) => void }): ReactNode {
	const questions = useOpenQuestions();
	return jobs.map(({ key, frame, says, isPressed }, at) =>
		says.kind === "watch" ? (
			<Watching frame={frame} key={key} questions={questions} request={says.request ?? askedAround(frame)} />
		) : (
			<Answering
				frame={frame}
				id={says.id}
				isPressed={isPressed}
				key={key}
				onDone={() => onDone(jobs[at]!)}
				questions={questions}
				request={says.request ?? askedAround(frame)}
				text={says.text}
			/>
		),
	);
}

/** Tells the page in `frame` how its question stands. */
function Watching({
	frame,
	request,
	questions,
}: {
	readonly frame: HTMLIFrameElement;
	/** The question it is for, where the page or its place says so; else the newest that shows the page. */
	readonly request: RequestId | undefined;
	readonly questions: readonly AskedQuestion[] | undefined;
}): ReactNode {
	const open = questionOf(frame, questions)?.request;
	// It stays the page's question once it is over, until the next is asked.
	const [last, setLast] = useState(request);
	if (request === undefined && open !== undefined && open !== last) setLast(open);
	const { shown, unavailable } = useRequest(last);
	const hears = questions === undefined ? undefined : howItStands(frame, unavailable ? undefined : last, shown);
	const told = hears && JSON.stringify(hears);
	useEffect(() => {
		// Cast: written just above.
		if (told !== undefined) tell(frame, JSON.parse(told) as PageHears);
	}, [frame, told]);
	return null;
}

function howItStands(
	frame: HTMLIFrameElement,
	request: RequestId | undefined,
	shown: ReturnType<typeof useRequest>["shown"],
): PageHears | undefined {
	if (request === undefined) return { kind: "question", state: "none" };
	if (shown === undefined) return undefined;
	// The page named the request itself, so it may be another's.
	if (!isAgentsQuestion(shown) || !showsPage(shown.input.question, frame.src))
		return { kind: "question", state: "none" };
	if (isAnswerable(shown)) return { kind: "question", state: "open", request };
	const answer = shown.outcome?.kind === "resolved" ? shown.outcome.result : undefined;
	if (answer === undefined || checkValue(Question.answer, answer) !== undefined)
		return { kind: "question", state: "over", request };
	// Cast: checked just above; `checkValue` doesn't narrow.
	return { kind: "question", state: "answered", request, said: saidIn((answer as { readonly text: string }).text) };
}

/** Answers the question of the page in `frame` with `text`, once, and tells the page how that went. */
function Answering({
	frame,
	id,
	request,
	text,
	isPressed,
	questions,
	onDone,
}: {
	readonly frame: HTMLIFrameElement;
	readonly id: string | undefined;
	/** The question it is for, where the page or its place says so; else the newest that shows the page. */
	readonly request: RequestId | undefined;
	readonly text: string;
	readonly isPressed: boolean;
	readonly questions: readonly AskedQuestion[] | undefined;
	readonly onDone: () => void;
}): ReactNode {
	// Once found it stays: another question that shows the same page isn't the one that was answered.
	const [found, setFound] = useState(request);
	const newest = questionOf(frame, questions)?.request;
	if (found === undefined && newest !== undefined) setFound(newest);
	const { shown, unavailable, failed } = useRequest(found);
	const hold = useHeld(Request, found && { request: found }, []);
	const respond = hold.kind === "ready" ? hold.held.can.respond : undefined;
	const { run } = useAction(hold.kind === "ready" ? hold.held : undefined);
	const question = shown && isAgentsQuestion(shown) && showsPage(shown.input.question, frame.src) ? shown : undefined;
	const answer = question && { text: answerFrom(question.input.choices, text) };
	const refusal = ((): Refusal | undefined => {
		if (!isPressed) return "not-pressed";
		if (found === undefined) return questions === undefined ? undefined : "no-question";
		if (unavailable) return "no-question";
		if (failed) return "failed";
		if (shown === undefined) return undefined;
		if (question === undefined || !isAnswerable(question)) return "no-question";
		if (asksForSend(question.input.question)) return "on-the-card";
		return checkValue(Question.answer, answer) === undefined ? undefined : "too-long";
	})();
	const isBegun = useRef(false);
	const end = useEffectEvent((error: Refusal | undefined) => {
		tell(frame, { kind: "answered", ...(id === undefined ? {} : { id }), ...(error === undefined ? {} : { error }) });
		onDone();
	});
	useEffect(() => {
		if (isBegun.current) return;
		if (refusal !== undefined) {
			isBegun.current = true;
			end(refusal);
		} else if (respond !== undefined && answer !== undefined) {
			isBegun.current = true;
			void run((ctx) => respond.answer({ answer }, ctx)).then(({ kind }) =>
				end(kind === "done" ? undefined : "failed"),
			);
		}
	});
	useEffect(() => {
		const timer = setTimeout(() => {
			if (isBegun.current) return;
			isBegun.current = true;
			end("failed");
		}, GIVE_UP_MS);
		return () => clearTimeout(timer);
	}, []);
	return null;
}

/** The question whose card the page in `frame` stands in. */
function askedAround(frame: HTMLIFrameElement): RequestId | undefined {
	// Cast: what this plugin's form wrote there.
	return frame.closest<HTMLElement>("[data-question-form]")?.dataset.questionForm as RequestId | undefined;
}

/** Whether the reader may still answer it. */
function isAnswerable({ outcome, canAnswer, youAnswered }: AskedQuestion): boolean {
	return outcome === null && canAnswer && !youAnswered;
}

/** The newest open question that shows the page in `frame`. */
function questionOf(
	frame: HTMLIFrameElement,
	questions: readonly AskedQuestion[] | undefined,
): AskedQuestion | undefined {
	return questions?.find(({ input }) => showsPage(input.question, frame.src));
}

function tell(frame: HTMLIFrameElement, hears: PageHears): void {
	// "*": a page an agent made has no origin of its own. It goes to this frame's window alone.
	frame.contentWindow?.postMessage({ channel: PAGE_CHANNEL, ...hears }, "*");
}
