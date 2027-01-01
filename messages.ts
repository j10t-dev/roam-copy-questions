import { questionsPlugin } from "./plugin.ts";

/** The plugin's texts people read, by key: Roam's own words for its question card, and the box's. */
export const messages = questionsPlugin.messages({
	en: {
		question: "Question",
		answer: "Your answer",
		ownAnswer: "Your own answer",
		ownAnswerPlaceholder: "Or write your own answer…",
		tooLong: "Enter an answer of at most 4,000 characters.",
		sendFailed: "Couldn't send your answer. Check the request and try again.",
		decline: "Not needed any more",
		recommended: "Recommended",
		next: "Then:",
		copyCommand: "Copy the command",
		copyAddress: "Copy the address",
		copyPath: "Copy the path",
		pictureShown: "Shown with the question",
		pictureUnseen: "Something shown with the question",
		keepInSight: "Keep in sight",
		inSight: "In sight",
		showAll: "Show all of it",
		showNextOnly: "Show only the next step",
		popOut: "Pop out",
		tryAgain: "Try again",
		close: "Close",
		toChat: "To where it was asked",
		step: (at: number, of: number) => `${at} of ${of}`,
		allDone: "All done. Open it to answer.",
		submit: "Submit",
		submitting: "Submitting…",
	},
});
