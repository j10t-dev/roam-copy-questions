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
import { checkValue, Question, type RequestId, type Static } from "@earendil-works/pi-roam/v1";
import { type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useId, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

type Props = RequestFormProps<Static<typeof Question.input>, Static<typeof Question.answer>>;

/** `picked`: a choice by its place, `OWN`, or nothing yet. `written` stays when a choice is picked. */
type Draft = { readonly picked: string; readonly written: string };

const OWN = "own";

/** Unsent answers, kept while the page stays open: also from a conversation to the Inbox. */
const drafts = new Map<RequestId, Draft>();

/** Roam's question form with a box for one's own words under the choices. */
export function QuestionForm(props: Props) {
	const { compact, status, mine, canAnswer, refreshing } = props;
	const { t } = useMessages(messages);
	if (!compact && !refreshing && status === "resolved" && mine)
		return (
			<Stack align="stretch" gap="small">
				<Separator />
				<Text>{t("answer")}</Text>
				<Text className={styles.answer}>{mine.text}</Text>
			</Stack>
		);
	// While Roam rereads the question the form stays, so the box keeps its caret.
	return canAnswer || refreshing ? <AnswerForm {...props} /> : null;
}

function AnswerForm({ request, input, session, compact, canAnswer, pending, failed, answer, decline }: Props) {
	const { t } = useMessages(messages);
	const errorId = useId();
	const choices = [...new Set(input.choices)];
	const [draft, setDraft] = useState(
		() => drafts.get(request) ?? { picked: choices.length > 0 ? "" : OWN, written: "" },
	);
	const change = (next: Draft) => {
		drafts.set(request, next);
		setDraft(next);
	};
	const text = draft.picked === OWN ? draft.written : (choices[Number(draft.picked || Number.NaN)] ?? "");
	const canSubmit = canAnswer && isAnswer(text);
	const tooLong = canAnswer && text.trim() !== "" && !canSubmit;
	// The draft stays: a send can fail, and an answered question no longer shows this form.
	const send = (text: string) => {
		if (canAnswer && !pending && isAnswer(text)) void answer({ text });
	};
	const error = tooLong ? t("tooLong") : canAnswer && failed ? t("sendFailed") : undefined;
	// A question without a session is a plugin's own code's, which may count on getting one of its choices.
	const takesOwnWords = choices.length === 0 || session !== undefined;
	const box = (
		<Field.Root className={styles.box} invalid={tooLong}>
			<TextArea
				aria-describedby={error && errorId}
				aria-label={t(choices.length > 0 ? "ownAnswer" : "answer")}
				disabled={pending}
				onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
					// The choices' group would take these keys to move between its choices.
					if (/^(Arrow|Home|End)/.test(event.key)) event.stopPropagation();
					if (!isSendKey(event.nativeEvent)) return;
					event.preventDefault();
					if (draft.written.trim() === "") {
						send(text);
						return;
					}
					change({ ...draft, picked: OWN });
					send(draft.written);
				}}
				onValueChange={(written) => change({ picked: OWN, written })}
				placeholder={t(choices.length > 0 ? "ownAnswerPlaceholder" : "answer")}
				rows={choices.length > 0 ? 1 : compact ? 2 : 4}
				value={draft.written}
			/>
		</Field.Root>
	);
	return (
		<Form onFormSubmit={() => send(text)}>
			<Stack align="stretch" gap={compact ? "small" : "medium"}>
				{choices.length === 0 ? (
					box
				) : (
					<Fieldset.Root
						disabled={pending}
						render={
							<Radio.Group
								aria-label={t("answer")}
								onValueChange={(picked: string) => change({ ...draft, picked })}
								value={draft.picked}
							/>
						}
					>
						<Stack align="stretch" gap={compact ? "xxSmall" : "small"}>
							{choices.map((choice, at) => (
								<SelectionControlAndLabel
									key={choice}
									className={canAnswer ? undefined : styles.rereading}
									control={
										<Radio.Root data-coding-answer={choice} value={String(at)}>
											<Radio.Indicator />
										</Radio.Root>
									}
								>
									{choice}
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
				<Stack align="center" direction="row" className={styles.buttons} gap="small" wrap="wrap">
					<Button
						disabled={pending || !canAnswer}
						hierarchy="tertiary"
						onClick={() => void decline()}
						type="button"
					>
						{t("decline")}
					</Button>
					<Button disabled={!canSubmit} pending={pending} type="submit">
						{t(pending ? "submitting" : "submit")}
					</Button>
				</Stack>
			</Stack>
		</Form>
	);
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
	return event.ctrlKey || event.metaKey || !matchMedia("(pointer: coarse)").matches;
}
