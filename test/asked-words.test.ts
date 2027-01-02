// What Roam shows of a question without its form, as under an answer: its first line, by a function of Roam's that server.ts
// puts another in place of.

import assert from "node:assert/strict";
import { it } from "node:test";
import { Question } from "@earendil-works/pi-roam/v1";
import { withFirstLine } from "../asked-words.ts";

const ASKED = {
	question: "Which shelf?\nBoth fit.\n1. Measure it.\npicture: 01a2d1af-1005-733b-8f3d-83c261b04cd8\nAsks for Send",
};

it("GIVEN this Roam WHEN it describes a question THEN it does so by the function that server.ts puts another in place of, with its whole text", () => {
	// Fails when a new Roam has changed this: then look whether it draws questions properly by itself.
	assert.equal(Question.describeInput(ASKED), ASKED.question);
});

it("GIVEN a question with steps, a picture and marks WHEN it is described THEN it is its first line", () => {
	const type = { describeInput: (_: unknown): string => ASKED.question };
	withFirstLine(type);
	assert.equal(type.describeInput(ASKED), "Which shelf?");
});

it("GIVEN a Roam without that function WHEN the plugin starts THEN it adds none", () => {
	const type: Parameters<typeof withFirstLine>[0] = {};
	withFirstLine(type);
	assert.deepEqual(type, {});
});

it("GIVEN an input of another form WHEN it is described THEN Roam's own words stand", () => {
	const type = { describeInput: (_: unknown): string => "Roam's words" };
	withFirstLine(type);
	assert.equal(type.describeInput({ ask: "Which shelf?" }), "Roam's words");
});
