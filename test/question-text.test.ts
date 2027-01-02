import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { answerFor, asksForSend, readChoice, readQuestion, readRuns } from "../question-text.ts";

describe("reading a question's text", () => {
	it("GIVEN plain words over several lines WHEN read THEN the first line is the question and the others stand under it", () => {
		assert.deepEqual(readQuestion("Which colour?\n\nIt is ordered tonight.\nIt dries for a day."), {
			question: "Which colour?",
			parts: [{ kind: "words", text: "It is ordered tonight.\nIt dries for a day." }],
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

	for (const { line, asks } of [
		{ line: "Asks for Send", asks: true },
		{ line: " - asks for send. ", asks: true },
		{ line: "`Asks for Send`", asks: true },
		{ line: "He asks for Send in the evening", asks: false },
	])
		it(`GIVEN the line ${JSON.stringify(line)} WHEN read THEN it ${asks ? "asks for Send and isn't shown" : "is a line as any other"}`, () => {
			const text = `Send the mail?\n${line}\nIt goes to Ann.`;

			assert.equal(asksForSend(text), asks);
			const words = asks ? "It goes to Ann." : `${line}\nIt goes to Ann.`;
			assert.deepEqual(readQuestion(text), { question: "Send the mail?", parts: [{ kind: "words", text: words }] });
		});

	it("GIVEN an address and a path in the first line WHEN read THEN they stand under it too, where they can be pressed", () => {
		assert.deepEqual(readQuestion("Is https://a.org/b right, or `docs/a.md`?\nI wrote both."), {
			question: "Is https://a.org/b right, or `docs/a.md`?",
			parts: [{ kind: "words", text: "https://a.org/b\n`docs/a.md`\nI wrote both." }],
		});
	});

	it("GIVEN a chat's name in the first line WHEN read THEN the question has the name alone, and it can be pressed under it", () => {
		const gate = "[Gate](01a2d1af-1005-733b-8f3d-83c261b04cd8)";
		assert.deepEqual(readQuestion(`Is ${gate} done?`), {
			question: "Is Gate done?",
			parts: [{ kind: "words", text: gate }],
		});
	});

	it("GIVEN a picture before the words WHEN read THEN the first words are the question", () => {
		const thing = "01a2d1af-1005-733b-8f3d-83c261b04cd8";
		assert.deepEqual(readQuestion(`picture: ${thing}\nIs it right?\nIt is new.`), {
			question: "Is it right?",
			parts: [
				{ kind: "picture", thing },
				{ kind: "words", text: "It is new." },
			],
		});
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
		{ choice: "Green", read: { label: "Green", why: "", note: "", next: "", recommended: false } },
		{
			choice: "Green (recommended)\nAs the fence, but dearer.",
			read: { label: "Green", why: "", note: "As the fence, but dearer.", next: "", recommended: true },
		},
		{ choice: "Green (Recommended)", read: { label: "Green", why: "", note: "", next: "", recommended: true } },
		{
			choice: "Green\nAs the fence.\nThen: I order the paint. Nothing is paid yet.",
			read: {
				label: "Green",
				why: "",
				note: "As the fence.",
				next: "I order the paint. Nothing is paid yet.",
				recommended: false,
			},
		},
		{
			choice: "Green\nthen: I order the paint.\nNothing is paid yet.",
			read: {
				label: "Green",
				why: "",
				note: "",
				next: "I order the paint.\nNothing is paid yet.",
				recommended: false,
			},
		},
		{
			choice: "Green (recommended)\nWhy: It hides dirt. I haven't seen the gate.\nDearer.\nThen: I order it.",
			read: {
				label: "Green",
				why: "It hides dirt. I haven't seen the gate.",
				note: "Dearer.",
				next: "I order it.",
				recommended: true,
			},
		},
		{
			choice: "Green\nDearer.\nwhy: it hides dirt",
			read: { label: "Green", why: "it hides dirt", note: "Dearer.", next: "", recommended: false },
		},
		{
			choice: "Then: order it\nThen it dries for a day.",
			read: { label: "Then: order it", why: "", note: "Then it dries for a day.", next: "", recommended: false },
		},
	])
		it(`GIVEN ${JSON.stringify(choice)} WHEN read THEN its label, note, what comes next and mark come apart`, () => {
			assert.deepEqual(readChoice(choice), read);
		});
});

describe("what the agent gets for a choice", () => {
	const OAK = "Oak (recommended)\nWhy: It holds the vice.\nTwice the price.\nThen: I order it.\nThe wall stays.";
	for (const { title, choice, choices = [choice, "Pine"], answer } of [
		{ title: "a choice with all its lines", choice: OAK, answer: "Oak\nThen: I order it.\nThe wall stays." },
		{
			title: "its reason after what comes next",
			choice: "Oak\nThen: I order it.\nWhy: Strong.",
			answer: "Oak\nThen: I order it.",
		},
		{ title: "a name alone", choice: "Oak", answer: "Oak" },
		{ title: "a name and its costs", choice: "Oak (recommended)\nDear.", answer: "Oak" },
		{
			title: "another that begins alike",
			choice: OAK,
			choices: [OAK, "Oak, oiled"],
			answer: "Oak\nThen: I order it.\nThe wall stays.",
		},
		{
			title: "another of the same name",
			choice: "Oak\nDear.",
			choices: ["Oak\nDear.", "Oak (recommended)\nCheap."],
			answer: "Oak\nDear.",
		},
		{ title: "no name but the mark", choice: "(recommended)", answer: "(recommended)" },
		{
			title: "the name of a chat in it",
			choice: "Ask [3D printing](01a2d24a-434c-731b-915e-1252ae41bc8f)",
			answer: "Ask 3D printing",
		},
	])
		it(`GIVEN ${title} WHEN it is chosen THEN it is ${JSON.stringify(answer)}`, () => {
			assert.equal(answerFor(choice, choices), answer);
		});
});

describe("reading a line's addresses and paths", () => {
	for (const { line, runs } of [
		{ line: "Press A or B/C.", runs: [["words", "Press A or B/C."]] },
		{
			line: "Open https://a.ts.net:8444/w/#01a2.1VC_v?app=pi.app, then wait.",
			runs: [
				["words", "Open "],
				["address", "https://a.ts.net:8444/w/#01a2.1VC_v?app=pi.app"],
				["words", ", then wait."],
			],
		},
		{
			line: "(see https://a.org/b_(c)).",
			runs: [
				["words", "(see "],
				["address", "https://a.org/b_(c)"],
				["words", ")."],
			],
		},
		{
			line: "Look at `~/My prints/gate.3mf` and `docs/a.md`",
			runs: [
				["words", "Look at "],
				["path", "~/My prints/gate.3mf"],
				["words", " and "],
				["path", "docs/a.md"],
			],
		},
		{
			line: "Open [3D printing](01a2d24a-434c-731b-915e-1252ae41bc8f), not [this](that).",
			runs: [
				["words", "Open "],
				["place", "3D printing"],
				["words", ", not [this](that)."],
			],
		},
		{ line: "Run `npm run a/b` or `x`", runs: [["words", "Run `npm run a/b` or `x`"]] },
	])
		it(`GIVEN ${JSON.stringify(line)} WHEN read THEN each stands in its order`, () => {
			assert.deepEqual(
				readRuns(line).map(({ kind, text }) => [kind, text]),
				runs,
			);
		});
});
