import { questionsPlugin } from "./plugin.ts";

const WITH_WORDS = ", with your words";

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
		endAsk: "End this question?",
		endKeep: "Keep it",
		end: "End it",
		/** `hasReason`: the reason follows it. */
		myPick: (hasReason: boolean) => (hasReason ? "My pick. " : "My pick"),
		next: "Then:",
		copyCommand: "Copy the command",
		copyAddress: "Copy the address",
		copyPath: "Copy the path",
		pictureShown: "Shown with the question",
		pictureUnseen: "Something shown with the question",
		pin: "Pin",
		pinned: "Pinned",
		showAll: "Show all of it",
		showQuestion: "Show the question",
		showNextOnly: "Show only the next step",
		popOut: "Pop out",
		tryAgain: "Try again",
		close: "Close",
		toChat: "To where it was asked",
		pinHint: "Keeps these steps on screen while you go elsewhere",
		step: (at: number, of: number) => `Step ${at} of ${of}`,
		allDone: "All done. Open it to answer.",
		/** `choice`: the name of the one picked; empty for none and for words of one's own. */
		send: (choice: string, hasWords: boolean) =>
			choice === "" ? "Send" : `Send: ${choice}${hasWords ? WITH_WORDS : ""}`,
		/** The same where the choice's name says what is done, as "Send it to Ann". */
		doIt: (choice: string, hasWords: boolean) => (choice === "" ? "Send" : `${choice}${hasWords ? WITH_WORDS : ""}`),
		/** After a choice's name, while the person's own words go with it. */
		withWords: WITH_WORDS,
		sending: "Sending…",
		sendingChoice: (choice: string, hasWords: boolean) => `Sending: ${choice}${hasWords ? WITH_WORDS : ""}`,
		sentChoice: (choice: string, hasWords: boolean) => `Sent: ${choice}${hasWords ? WITH_WORDS : ""}`,
	},
});
