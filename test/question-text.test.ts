import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readChoice, readQuestion } from "../question-text.ts";

describe("reading a question's text", () => {
	it("GIVEN plain words over several lines WHEN read THEN they are the question and nothing else", () => {
		assert.deepEqual(readQuestion("Which colour?\n\nIt is ordered tonight."), {
			question: "Which colour?\n\nIt is ordered tonight.",
			parts: [],
		});
	});

	it("GIVEN steps, commands, words between them and a picture WHEN read THEN each stands in its order", () => {
		const text = [
			"Does the new build start?",
			"",
			"1. Open a terminal.",
			"2. Run this on the laptop:",
			"$ pi-roam --version",
			"  $ echo done",
			"It should say 1.12.",
			"picture: 01a2d1af-1005-733b-8f3d-83c261b04cd8",
		].join("\n");

		assert.deepEqual(readQuestion(text), {
			question: "Does the new build start?",
			parts: [
				{ kind: "step", text: "Open a terminal." },
				{ kind: "step", text: "Run this on the laptop:" },
				{ kind: "command", text: "pi-roam --version" },
				{ kind: "command", text: "echo done" },
				{ kind: "words", text: "It should say 1.12." },
				{ kind: "picture", thing: "01a2d1af-1005-733b-8f3d-83c261b04cd8" },
			],
		});
	});

	for (const { what, line } of [
		{ what: "a price", line: "$5 or $10 a month?" },
		{ what: "a year that ends a sentence", line: "Was it in 2026. I forget." },
		{ what: "a picture that names nothing made in Roam", line: "picture: of the gate" },
	])
		it(`GIVEN ${what} WHEN read THEN it stays words`, () => {
			assert.deepEqual(readQuestion(line), { question: line, parts: [] });
		});

	it("GIVEN a text that begins with a step WHEN read THEN the step's words are the question too, so a list never shows an empty line", () => {
		assert.deepEqual(readQuestion("1. Close the door."), {
			question: "Close the door.",
			parts: [{ kind: "step", text: "Close the door." }],
		});
	});
});

describe("reading a choice", () => {
	for (const { choice, read } of [
		{ choice: "Green", read: { label: "Green", note: "", next: "", recommended: false } },
		{
			choice: "Green (recommended)\nAs the fence, but dearer.",
			read: { label: "Green", note: "As the fence, but dearer.", next: "", recommended: true },
		},
		{ choice: "Green (Recommended)", read: { label: "Green", note: "", next: "", recommended: true } },
		{
			choice: "Green\nAs the fence.\nThen: I order the paint. Nothing is paid yet.",
			read: {
				label: "Green",
				note: "As the fence.",
				next: "I order the paint. Nothing is paid yet.",
				recommended: false,
			},
		},
		{
			choice: "Green\nthen: I order the paint.\nNothing is paid yet.",
			read: { label: "Green", note: "", next: "I order the paint.\nNothing is paid yet.", recommended: false },
		},
		{
			choice: "Then: order it\nThen it dries for a day.",
			read: { label: "Then: order it", note: "Then it dries for a day.", next: "", recommended: false },
		},
	])
		it(`GIVEN ${JSON.stringify(choice)} WHEN read THEN its label, note, what comes next and mark come apart`, () => {
			assert.deepEqual(readChoice(choice), read);
		});
});
