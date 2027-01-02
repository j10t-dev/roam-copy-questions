import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answerFrom } from "../page-answer.ts";

describe("the answer for what was said on a page", () => {
	for (const { title, choices, answer } of [
		{ title: "a choice of that name", choices: ["Oak (recommended)\nDear.", "Pine"], answer: "Oak" },
		{ title: "a choice that is just that, and another of its name", choices: ["Oak\nDear.", "Oak"], answer: "Oak" },
		{ title: "two choices of that name", choices: ["Oak\nDear.", "Oak\nCheap."], answer: "On the page: Oak" },
		{ title: "no such choice", choices: ["Pine"], answer: "On the page: Oak" },
		{ title: "no choices", choices: undefined, answer: "On the page: Oak" },
	])
		it(`GIVEN ${title} WHEN Oak is said THEN it is ${JSON.stringify(answer)}`, () => {
			assert.equal(answerFrom(choices, " Oak "), answer);
		});
});
