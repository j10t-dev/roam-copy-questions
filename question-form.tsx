import {
	Button,
	Field,
	Fieldset,
	Form,
	Notice,
	Radio,
	SelectionControlAndLabel,
	Separator,
	Stack,
	Text,
	TextArea,
} from "@earendil-works/elanor-react";
import { checkValue, Question, type RequestId, type SessionId, type Static } from "@earendil-works/pi-roam/v1";
import {
	plugin,
	type RequestFormProps,
	slotOf,
	useHost,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useEffect, useId, useState } from "react";
import { ChoiceBlock, SentBlock } from "./choice-block.tsx";
import { ChoiceWords } from "./choice-words.tsx";
import { DraftSlot, OWN } from "./draft.ts";
import { EndQuestion, isSecondOfDouble } from "./end-question.tsx";
import { isTouched, toMessageBox } from "./message-box.ts";
import { messages } from "./messages.ts";
import { PinButton, usePinned } from "./pinned.tsx";
import { QuestionParts } from "./question-parts.tsx";
import { answerFor, asksForSend, type QuestionPart, readChoice, readLine, readQuestion } from "./question-text.ts";
import { LeavesPage } from "./question-words.tsx";
import styles from "./web.module.css";

/** Puts the question off until a time. Your move keeps what is put off and draws this; without that plugin there is none. */
const Later = plugin("j10t.your-move").component<{ readonly session: SessionId; readonly request: RequestId }>("later");

type Props = RequestFormProps<Static<typeof Question.input>, Static<typeof Question.answer>>;

/** Roam's question form with a box for one's own words under the choices. */
export function QuestionForm(props: Props) {
	const { request, input, session, compact, status, mine, canAnswer, refreshing } = props;
	const { t } = useMessages(messages);
	const { parts } = readQuestion(input.question);
	const draft = slotOf(useHost(), DraftSlot, request);
	const isOver = status !== "open" || mine !== undefined;
	const [isUnfolded, setIsUnfolded] = useState(false);
	useEffect(() => {
		if (isOver) draft.remove();
	}, [isOver, draft]);
	// While Roam rereads the question the form stays, so the box keeps its caret.
	if (canAnswer || refreshing) return <AnswerForm key={request} {...props} />;
	// In the chat what was answered stands above it, so the rest is out of the way, but for a command still to be copied.
	const hasCommand = parts.some(({ kind }) => kind === "command");
	if (compact && status === "resolved" && !isUnfolded && parts.length > 0 && !hasCommand)
		return (
			<Stack align="start">
				<Button hierarchy="tertiary" onClick={() => setIsUnfolded(true)} type="button">
					{t("showQuestion")}
				</Button>
			</Stack>
		);
	// Before 0.16 the answer was the choice whole.
	const chosen = input.choices?.find(
		(choice, _, choices) => choice === mine?.text || answerFor(choice, choices) === mine?.text,
	);
	return (
		<Stack align="stretch" className={styles.form} data-question-form={request} gap="small">
			{/* Unfolded again, its page is there to go on with. */}
			<QuestionParts hasPages={isUnfolded} parts={parts} session={session} />
			{!compact &&
				status === "resolved" &&
				mine &&
				(hasBlocks(input, parts) && chosen !== undefined ? (
					<SentBlock choice={chosen} hasWords={false} isThere />
				) : (
					<>
						<Separator />
						<Text>{t("answer")}</Text>
						<Text className={styles.answer}>{mine.text}</Text>
					</>
				))}
		</Stack>
	);
}

function AnswerForm({ request, input, session, compact, canAnswer, pending, failed, answer, decline }: Props) {
	const { t } = useMessages(messages);
	const errorId = useId();
	const { parts } = readQuestion(input.question);
	const choices = offered(input.choices, parts);
	const [draft, change] = usePageSlot(DraftSlot, request);
	const asBlocks = hasBlocks(input, parts);
	const onePress = asBlocks && !asksForSend(input.question);
	const picked = onePress || (draft.picked === "" && choices.length === 0) ? OWN : draft.picked;
	// The block pressed last, unless something else was done since.
	const [pressed, setPressed] = useState<string>();
	// Whether it asks if the question is to end, or when Keep it was pressed, which the other buttons then took the place of.
	const [ending, setEnding] = useState<"asks" | { readonly keptAt: number }>();
	const sent = (pending || !canAnswer) && !failed ? pressed : undefined;
	const ticked = new Set(draft.ticked);
	const [, pin] = usePinned(request);
	const hasSteps = parts.some(({ kind }) => kind === "step");
	const choice = choices[Number(picked || Number.NaN)] ?? "";
	// A question without a session is a plugin's own code's, which may count on getting one of its choices.
	const isAgents = session !== undefined;
	const answerWith = (choice: string) => withWords(isAgents ? answerFor(choice, choices) : choice, draft.written);
	const hasWords = draft.written.trim() !== "";
	const text =
		picked === OWN
			? draft.written
			: input.choices === undefined
				? withWords(withTicked(choice, parts, ticked), draft.written)
				: answerWith(choice);
	const canSubmit = canAnswer && isAnswer(text);
	const isTooLong = (text: string) => text.trim() !== "" && !isAnswer(text);
	const tooLong = canAnswer && (isTooLong(text) || (pressed !== undefined && isTooLong(answerWith(pressed))));
	// The draft stays until the question is over: a send can fail.
	const send = (text: string, block?: string) => {
		setPressed(block);
		setEnding(undefined);
		if (canAnswer && !pending && isAnswer(text)) void answer({ text });
	};
	const error = tooLong ? t("tooLong") : canAnswer && failed ? t("sendFailed") : undefined;
	const takesOwnWords = input.choices === undefined || isAgents;
	const box = (
		<Field.Root className={styles.box} invalid={canAnswer && isTooLong(text)}>
			<TextArea
				aria-describedby={error && errorId}
				aria-label={t(choices.length > 0 ? "ownAnswer" : "answer")}
				className={choices.length > 0 ? styles.grows : undefined}
				disabled={pending}
				onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
					// The choices' group would take these keys to move between its choices.
					if (/^(Arrow|Home|End)/.test(event.key)) event.stopPropagation();
					if (!isSendKey(event.nativeEvent)) return;
					event.preventDefault();
					send(text);
				}}
				onValueChange={(written) => {
					setPressed(undefined);
					change({ ...draft, picked: picked || OWN, written });
				}}
				placeholder={t(choices.length > 0 ? "ownAnswerPlaceholder" : "answer")}
				rows={choices.length > 0 ? 1 : compact ? 2 : 4}
				value={draft.written}
			/>
		</Field.Root>
	);
	return (
		<LeavesPage value={() => hasSteps && pin(true)}>
			<Form
				className={styles.form}
				data-question-form={request}
				onFormSubmit={() => {
					if (typeof ending !== "object" || !isSecondOfDouble(ending.keptAt)) send(text);
				}}
			>
				<Stack align="stretch" gap={compact ? "small" : "medium"}>
					<QuestionParts
						onTick={(ticked) => change({ ...draft, ticked: [...ticked] })}
						parts={parts}
						session={session}
						ticked={ticked}
					/>
					{choices.length === 0 ? (
						box
					) : asBlocks ? (
						<Stack align="stretch" gap="small">
							{choices.map((choice, at) =>
								choice === sent ? (
									<SentBlock choice={choice} hasWords={hasWords} isThere={!pending} key={choice} />
								) : (
									<div className={canAnswer || sent !== undefined ? undefined : styles.rereading} key={choice}>
										<ChoiceBlock
											canPress={canAnswer && !pending}
											choice={choice}
											hasWords={onePress && hasWords}
											session={session}
											isChosen={onePress ? undefined : picked === String(at)}
											onPress={(block) => {
												if (!onePress) {
													change({ ...draft, picked: picked === String(at) ? OWN : String(at) });
													return;
												}
												const text = answerWith(choice);
												send(text, choice);
												if (isAnswer(text)) toMessageBox(block);
											}}
										/>
									</div>
								),
							)}
							{takesOwnWords && box}
						</Stack>
					) : (
						<Fieldset.Root
							disabled={pending}
							render={
								<Radio.Group
									aria-label={t("answer")}
									onValueChange={(picked: string) => change({ ...draft, picked })}
									value={picked}
								/>
							}
						>
							<Stack align="stretch" gap={compact ? "xxSmall" : "small"}>
								{choices.map((choice, at) => (
									<SelectionControlAndLabel
										key={choice}
										className={`${styles.choice} ${canAnswer ? "" : styles.rereading}`}
										control={
											<Radio.Root data-coding-answer={choice} value={String(at)}>
												<Radio.Indicator />
											</Radio.Root>
										}
									>
										<ChoiceWords choice={choice} session={session} />
									</SelectionControlAndLabel>
								))}
								{takesOwnWords && (
									<div className={styles.own}>
										<Radio.Root aria-label={t("ownAnswer")} value={OWN}>
											<Radio.Indicator />
										</Radio.Root>
										{box}
									</div>
								)}
							</Stack>
						</Fieldset.Root>
					)}
					{error && (
						<Notice.Root live={false} semantic="negative">
							<Notice.Icon />
							<Notice.Title id={errorId} role="alert">
								{error}
							</Notice.Title>
						</Notice.Root>
					)}
					{ending === "asks" ? (
						<EndQuestion
							canEnd={canAnswer && !pending}
							onEnd={() => {
								setEnding(undefined);
								setPressed(undefined);
								void decline();
							}}
							onKeep={(how) => setEnding(how === "button" ? { keptAt: Date.now() } : undefined)}
						/>
					) : (
						<Stack align="center" direction="row" className={styles.buttons} gap="small" wrap="wrap">
							{hasSteps && <PinButton request={request} />}
							{session !== undefined && <Later request={request} session={session} />}
							<Button
								autoFocus={ending !== undefined}
								data-question-decline=""
								disabled={pending || !canAnswer}
								hierarchy="tertiary"
								onClick={() => setEnding("asks")}
								type="button"
							>
								{t("decline")}
							</Button>
							<Button
								className={styles.send}
								disabled={!canSubmit}
								pending={pending && sent === undefined}
								type="submit"
							>
								<span>
									{pending && sent === undefined
										? t("sending")
										: t(
												asBlocks ? "doIt" : "send",
												readLine(readChoice(choice).label),
												choice !== "" && hasWords,
											)}
								</span>
							</Button>
						</Stack>
					)}
				</Stack>
			</Form>
		</LeavesPage>
	);
}

/** Whether each choice is a block to press: the answer is one of a few, and nothing is to be done first. */
function hasBlocks({ choices }: Props["input"], parts: readonly QuestionPart[]): boolean {
	return choices !== undefined && parts.every(({ kind }) => kind !== "step");
}

/** The choices: the agent's, or for steps it offers none with, whether they worked. */
function offered(choices: readonly string[] | undefined, parts: readonly QuestionPart[]): readonly string[] {
	if (choices !== undefined) return [...new Set(choices)];
	return parts.some(({ kind }) => kind === "step") ? DONE_OR_NOT : [];
}

/** What the agent is told, so in its language. */
const DONE_OR_NOT = ["Done", "It didn't work"];

/** `choice` with the steps ticked, where only some are: how far the person got, or which one they meant. */
function withTicked(choice: string, parts: readonly QuestionPart[], ticked: ReadonlySet<number>): string {
	const steps = parts.flatMap((part, at) => (part.kind === "step" ? [{ text: part.text, done: ticked.has(at) }] : []));
	const done = steps.filter((step) => step.done);
	if (choice === "" || done.length === 0 || done.length === steps.length) return choice;
	return `${choice}\nTicked: ${done.map(({ text }) => text).join("; ")}`;
}

/** `choice` with what the person wrote beside it. The choice comes first, so that it is still found in it. */
function withWords(choice: string, written: string): string {
	const words = written.trim();
	return choice === "" || words === "" ? choice : `${choice}\nIn my words: ${words}`;
}

function isAnswer(text: string): boolean {
	return text.trim() !== "" && checkValue(Question.answer, { text }) === undefined;
}

/**
 * Whether a key pressed in the box sends, as in Roam's message box: Enter, but on a touch screen it adds a line. An
 * input method's keys are its own (229: Safari can report the one that ends a composition without `isComposing`).
 */
function isSendKey(event: globalThis.KeyboardEvent): boolean {
	if (event.key !== "Enter" || event.shiftKey || event.altKey) return false;
	if (event.isComposing || event.keyCode === 229) return false;
	return event.ctrlKey || event.metaKey || !isTouched();
}
