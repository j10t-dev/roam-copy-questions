// Has Roam take a written answer to a question with choices: its check that an answer is one of them is the only thing
// that refuses one. Who may answer, the answer's length and the first answer winning are checked elsewhere and stay.
// And has it show a question's first line alone where it draws no form.

import { defineFacet, Question } from "@earendil-works/pi-roam/v1";
import { withFirstLine } from "./asked-words.ts";

export default defineFacet(() => {
	// Roam knows its question type by this very object, so a changed copy can't stand in for it.
	Question.validateAnswer = () => {};
	withFirstLine(Question);
});
