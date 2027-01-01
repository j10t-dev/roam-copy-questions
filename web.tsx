// Puts this plugin's question form in the place of Roam's, and turns text selection on for questions. Roam keeps the
// first registration of a request's form in plugin order, and this plugin comes before its own (`things`).

import { defineFacet, Question, Translations } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, pageHold, requestForm } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { messages } from "./messages.ts";
import { QuestionForm } from "./question-form.tsx";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	requestForm(self, Question, QuestionForm, {
		title: messages.message("question"),
		icon: ChatBubbleIcon,
		keepDraft: true,
	});
	pageHold(self, SelectableQuestions);
});

function SelectableQuestions() {
	useLayoutEffect(() => {
		const { classList } = document.documentElement;
		classList.add(styles.selectable);
		return () => classList.remove(styles.selectable);
	}, []);
	return null;
}
