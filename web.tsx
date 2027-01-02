// Puts this plugin's question form in the place of Roam's, and turns text selection on for questions. Roam keeps the
// first registration of a request's form in plugin order, and this plugin comes before its own (`things`).

import { defineFacet, Question, type Static, Translations } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, pageHold, requestForm } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { messages } from "./messages.ts";
import { PageAnswers } from "./page-answers.tsx";
import { PinnedPanel } from "./pinned.tsx";
import { QuestionFirst } from "./question-first.tsx";
import { QuestionForm } from "./question-form.tsx";
import { readQuestion } from "./question-text.ts";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	requestForm(self, Question, QuestionForm, {
		title: messages.message("question"),
		icon: ChatBubbleIcon,
		keepDraft: true,
		description: FirstLine,
	});
	pageHold(self, SelectableQuestions);
	pageHold(self, PinnedPanel);
	pageHold(self, QuestionFirst);
	pageHold(self, PageAnswers);
});

/** The question alone: its other lines stand in the form. */
function FirstLine({ input }: { readonly input: Static<typeof Question.input> }) {
	return readQuestion(input.question).question;
}

function SelectableQuestions() {
	useLayoutEffect(() => {
		const { classList } = document.documentElement;
		classList.add(styles.selectable);
		return () => classList.remove(styles.selectable);
	}, []);
	return null;
}
