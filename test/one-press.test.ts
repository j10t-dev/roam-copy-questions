// A question whose answer is one of a few, with nothing to do first: each answer is a block, and one press sends it.

import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	CARD,
	dragOver,
	FORM_REGISTERED_TWICE,
	INBOX,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
	untilStill,
} from "./question-page.ts";

const WALL = "1.6 mm wall (recommended)\nHolds twice the load.\nThen: I print it tonight.";
/** What the agent gets for it. */
const WALL_ANSWER = "1.6 mm wall\nThen: I print it tonight.";
const ASKED = { question: "Which wall for the ring?\nBoth fit your finger.", choices: [WALL, "1.2 mm wall\nSofter."] };
const BLOCK = `${CARD} [role=button][data-coding-answer^="1.6"]`;

describe("an answer that is one of a few", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
	});

	const isOpen = () => page.browser.evaluate<boolean>(`document.querySelector("${CARD} form") !== null`);
	const count = (selector: string) =>
		page.browser.evaluate<number>(`document.querySelectorAll(${JSON.stringify(selector)}).length`);

	it("GIVEN choices and no steps WHEN a block is pressed THEN the agent gets its name and what comes next, which the card and the message under it show, and nothing else of it", async () => {
		page = await roam.ask(ASKED);
		assert.equal(await count(`${CARD} [role=radio]`), 0);

		await page.browser.click(BLOCK);

		assert.equal(await page.answerToAgent(), WALL_ANSWER);
		// On the card, and as the person's message under it.
		await page.browser.wait(`document.body.innerText.split(${JSON.stringify(WALL_ANSWER)}).length === 3`);
		assert.doesNotMatch(await page.browser.evaluate<string>("document.body.innerText"), /recommended|Holds twice/);
	});

	for (const key of ["Enter", "Space"])
		it(`GIVEN the focus on a block WHEN ${key} is pressed THEN its choice is sent`, async () => {
			page = await roam.ask(ASKED);
			await page.browser.evaluate(`document.querySelector(${JSON.stringify(BLOCK)}).focus()`);

			const code = key === "Enter" ? { key, code: key } : { key: " ", code: key };
			for (const type of ["rawKeyDown", "keyUp"])
				await page.browser.call("Input.dispatchKeyEvent", { type, ...code });

			assert.equal(await page.answerToAgent(), WALL_ANSWER);
		});

	it("GIVEN a block WHEN its words are dragged over or the address in it is copied THEN nothing is sent", async () => {
		page = await roam.ask({ ...ASKED, choices: ["1.6 mm wall\nHolds twice the load: https://a.example/wall", "B"] });

		assert.equal(await dragOver(page, "Holds twice the load", CARD), "Holds twice the load");
		await page.browser.click(`${BLOCK} [aria-label="Copy the address"]`);

		await new Promise((resolve) => setTimeout(resolve, 500));
		assert.equal(await isOpen(), true);
	});

	it("GIVEN words of one's own beside the blocks WHEN they are sent THEN the agent gets them, and Send is off without any", async () => {
		page = await roam.ask(ASKED);
		const isOff = () =>
			page.browser.evaluate<boolean>(`document.querySelector("${CARD} button[type=submit]").disabled`);
		assert.equal(await isOff(), true);

		await page.browser.type(`${CARD} textarea`, "Neither");
		assert.equal(await isOff(), false);
		await page.browser.click(`${CARD} button[type=submit]`);

		assert.equal(await page.answerToAgent(), "Neither");
	});

	it("GIVEN words in the box WHEN a block is pressed THEN each block said that they go with it, and the agent gets the choice and the words", async () => {
		page = await roam.ask(ASKED);
		const saying = () =>
			page.browser.evaluate<number>(
				`[...document.querySelectorAll("${CARD} [role=button][data-coding-answer]")].filter((block) => block.innerText.includes(", with your words")).length`,
			);
		assert.equal(await saying(), 0);

		await page.browser.type(`${CARD} textarea`, "Sand it first ");
		assert.equal(await saying(), 2);
		await page.browser.click(BLOCK);

		assert.equal(await page.answerToAgent(), `${WALL_ANSWER}\nIn my words: Sand it first`);
	});

	it("GIVEN words that are too long together with a choice WHEN its block is pressed THEN the card says so, and nothing is lost", async () => {
		page = await roam.ask(ASKED);
		const long = "a".repeat(3_990);
		await page.browser.type(`${CARD} textarea`, long);
		// The box grew, and the chat scrolls to its end again: a press meanwhile lands beside the block.
		await page.browser.evaluate(`(async () => {
			const block = document.querySelector(${JSON.stringify(BLOCK)});
			${untilStill("block")}
		})()`);

		await page.browser.click(BLOCK);

		await page.browser.wait(`document.querySelector("${CARD} [role=alert]") !== null`);
		assert.equal(await page.browser.evaluate(`document.querySelector("${CARD} textarea").value`), long);
		assert.equal(await isOpen(), true);

		// The words alone are short enough, and then no block may say that it was sent.
		await page.browser.evaluate(`void new MutationObserver(() => {
			if (document.querySelector("[data-question-sent]")) window.saidSent = true;
		}).observe(document.body, { childList: true, subtree: true })`);
		await page.browser.click(`${CARD} button[type=submit]`);
		assert.equal(await page.answerToAgent(), long);
		assert.equal(await page.browser.evaluate("window.saidSent === true"), false);
	});

	it("GIVEN the focus on a block WHEN Shift+Space or a held Enter reaches it THEN nothing is sent", async () => {
		page = await roam.ask(ASKED);
		await page.browser.evaluate(`document.querySelector(${JSON.stringify(BLOCK)}).focus()`);

		await page.browser.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: " ", code: "Space", modifiers: 8 });
		await page.browser.call("Input.dispatchKeyEvent", {
			type: "rawKeyDown",
			key: "Enter",
			code: "Enter",
			autoRepeat: true,
		});

		await new Promise((resolve) => setTimeout(resolve, 500));
		assert.equal(await isOpen(), true);
	});

	it("GIVEN a block pressed in the Inbox WHEN the answer is there THEN the block says what was sent, and nothing else can be pressed", async () => {
		page = await roam.ask(ASKED);
		await page.openInbox();

		await page.browser.click(`${INBOX} [role=button][data-coding-answer^="1.6"]`);
		assert.equal(await page.answerToAgent(), WALL_ANSWER);
		assert.equal(await page.browser.evaluate(`document.activeElement.matches("[data-message]")`), false);

		await page.openInbox("History");
		await page.browser.wait(
			`[...document.querySelectorAll("${INBOX} [data-question-sent]")].some((block) => block.innerText.startsWith("Sent: 1.6 mm wall"))`,
		);
		assert.equal(await count(`${INBOX} [role=button][data-coding-answer]`), 0);
	});

	for (const { where, viewport, isInBox } of [
		{ where: "at a desk", viewport: DESKTOP, isInBox: true },
		{ where: "on a phone, where it would bring up the keyboard", viewport: PHONE, isInBox: false },
	])
		it(`GIVEN a chat ${where} WHEN a block is pressed THEN the caret ${isInBox ? "stands" : "doesn't stand"} in the chat's message box, for a word after it`, async () => {
			page = await roam.ask({ ...ASKED, viewport });
			await page.browser.evaluate("document.activeElement.blur()");

			await page.browser.click(BLOCK);
			await page.answerToAgent();

			assert.equal(await page.browser.evaluate(`document.activeElement.matches("[data-message]")`), isInBox);
		});

	describe("WHEN the question asks for Send", () => {
		const MAIL = "Send it to Ann\nShe gets it at once.";
		const TO_SEND = { question: "Send the mail?\nIt is two lines.\nAsks for Send", choices: [MAIL, "Not yet"] };
		const block = (name: string) => `${CARD} [role=button][data-coding-answer^="${name}"]`;
		const button = () =>
			page.browser.evaluate<string>(`document.querySelector("${CARD} button[type=submit]").textContent`);
		const chosen = () =>
			page.browser.evaluate<string[]>(
				`[...document.querySelectorAll("${CARD} [role=button][aria-pressed=true]")].map((block) => block.dataset.codingAnswer)`,
			);

		it("THEN a press only chooses, the button names the choice, and sends it", async () => {
			page = await roam.ask(TO_SEND);
			assert.equal(
				await page.browser.evaluate(`document.querySelector("${CARD}").textContent.includes("Asks for Send")`),
				false,
			);

			await page.browser.click(block("Send it"));

			await new Promise((resolve) => setTimeout(resolve, 500));
			assert.equal(await isOpen(), true);
			assert.deepEqual(await chosen(), [MAIL]);
			assert.equal(await button(), "Send it to Ann");

			await page.browser.click(block("Not yet"));
			assert.deepEqual(await chosen(), ["Not yet"]);
			await page.browser.click(block("Send it"));
			await page.browser.click(`${CARD} button[type=submit]`);
			assert.equal(await page.answerToAgent(), "Send it to Ann");
		});

		it("THEN a second press takes the choice back, and the words alone can be sent", async () => {
			page = await roam.ask(TO_SEND);
			await page.browser.click(block("Send it"));
			await page.browser.type(`${CARD} textarea`, "Add Ben");
			assert.equal(await button(), "Send it to Ann, with your words");

			await page.browser.click(block("Send it"));

			assert.deepEqual(await chosen(), []);
			assert.equal(await button(), "Send");
			await page.browser.click(`${CARD} button[type=submit]`);
			assert.equal(await page.answerToAgent(), "Add Ben");
		});

		it("THEN Enter on a block only chooses", async () => {
			page = await roam.ask(TO_SEND);
			await page.browser.evaluate(`document.querySelector(${JSON.stringify(block("Send it"))}).focus()`);

			for (const type of ["rawKeyDown", "keyUp"])
				await page.browser.call("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter" });

			await new Promise((resolve) => setTimeout(resolve, 500));
			assert.deepEqual(await chosen(), [MAIL]);
			assert.equal(await isOpen(), true);
		});
	});

	it("GIVEN a question with steps WHEN it has choices THEN they are picked first and sent with the button", async () => {
		page = await roam.ask({ ...ASKED, question: "Which wall?\n1. Put both on." });

		await page.browser.click(`${CARD} [data-coding-answer^="1.6"]`);
		assert.equal(await isOpen(), true);
		await page.browser.click(`${CARD} button[type=submit]`);

		assert.equal(await page.answerToAgent(), WALL_ANSWER);
	});

	it("GIVEN a phone WHEN the blocks are shown THEN each is as wide as the card's text and high enough for a thumb", async () => {
		page = await roam.ask({ ...ASKED, viewport: PHONE });

		const { block, form } = await page.browser.evaluate<Record<"block" | "form", { width: number; height: number }>>(
			`({ block: document.querySelector(${JSON.stringify(BLOCK)}).getBoundingClientRect().toJSON(), form: document.querySelector("${CARD} form").getBoundingClientRect().toJSON() })`,
		);
		assert.equal(block.width, form.width);
		assert.ok(block.height >= 44);
		assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	});
});
