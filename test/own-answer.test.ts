import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	CARD,
	CHOICE,
	FORM_REGISTERED_TWICE,
	INBOX,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
} from "./question-page.ts";

/** Something to do first, so that a choice is picked and then sent. */
const WITH_A_STEP = { question: "Which colour for the gate?\n1. Look at the fence." };
const WRITTEN = 'Neither: raw wood,\nwith "two" coats of oil.';

type Key = {
	readonly key: string;
	readonly windowsVirtualKeyCode: number;
	readonly modifiers?: number;
	readonly text?: string;
};
const ENTER: Key = { key: "Enter", windowsVirtualKeyCode: 13, text: "\r" };
const CTRL_ENTER: Key = { ...ENTER, modifiers: 2 };
const SHIFT_ENTER: Key = { ...ENTER, modifiers: 8 };

describe("answering a question in one's own words", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
	});

	it("GIVEN a question with choices WHEN an answer is written in the conversation THEN the agent gets it word for word", async () => {
		page = await roam.ask();

		await write(page, CARD, WRITTEN);
		await submit(page, CARD);

		assert.equal(await page.answerToAgent(), WRITTEN);
	});

	it("GIVEN an answer begun in the conversation WHEN the question is opened in the Inbox THEN it is still there, and the agent gets it", async () => {
		page = await roam.ask();
		await write(page, CARD, WRITTEN);

		await page.openInbox();

		assert.equal(await written(page, INBOX), WRITTEN);
		await submit(page, INBOX);
		assert.equal(await page.answerToAgent(), WRITTEN);
	});

	it("GIVEN a written answer WHEN a choice is picked too THEN Send says that both go, and the agent gets both", async () => {
		page = await roam.ask(WITH_A_STEP);
		await write(page, CARD, WRITTEN);

		await page.browser.click(`[data-coding-answer="${CHOICE}"]`);

		await page.browser.wait(
			`document.querySelector("${CARD} button[type=submit]").textContent.endsWith(", with your words")`,
		);
		await submit(page, CARD);
		assert.equal(await page.answerToAgent(), `${CHOICE}\nIn my words: ${WRITTEN}`);
	});

	it("GIVEN a picked choice WHEN words are written after it THEN it stays picked, and the agent gets both", async () => {
		page = await roam.ask(WITH_A_STEP);
		await page.browser.click(`[data-coding-answer="${CHOICE}"]`);

		await write(page, CARD, WRITTEN);

		await submit(page, CARD);
		assert.equal(await page.answerToAgent(), `${CHOICE}\nIn my words: ${WRITTEN}`);
	});

	it("GIVEN the caret in the box WHEN arrow keys are pressed and then Ctrl+Enter THEN the written answer is sent", async () => {
		page = await roam.ask();
		await write(page, CARD, WRITTEN);

		await press(page, { key: "ArrowUp", windowsVirtualKeyCode: 38 });
		await press(page, { key: "ArrowLeft", windowsVirtualKeyCode: 37 });
		await press(page, CTRL_ENTER);

		assert.equal(await page.answerToAgent(), WRITTEN);
	});

	for (const { name, key } of [
		{ name: "Enter", key: ENTER },
		{ name: "Ctrl+Enter", key: CTRL_ENTER },
	])
		it(`GIVEN written words and a picked choice WHEN ${name} is pressed in the box THEN both are sent, as Send says`, async () => {
			page = await roam.ask(WITH_A_STEP);
			await write(page, CARD, WRITTEN);
			await page.browser.click(`[data-coding-answer="${CHOICE}"]`);

			await page.browser.click(`${CARD} textarea`);
			await press(page, key);

			assert.equal(await page.answerToAgent(), `${CHOICE}\nIn my words: ${WRITTEN}`);
		});

	it("GIVEN an empty box and a picked choice WHEN Enter is pressed in the box THEN the choice is sent", async () => {
		page = await roam.ask(WITH_A_STEP);
		await page.browser.click(`[data-coding-answer="${CHOICE}"]`);

		await page.browser.click(`${CARD} textarea`);
		await press(page, ENTER);

		assert.equal(await page.answerToAgent(), CHOICE);
	});

	for (const { what, viewport, before, key, held } of [
		{ what: "Shift+Enter is pressed", viewport: DESKTOP, before: "One", key: SHIFT_ENTER, held: "One\n" },
		{ what: "Enter is pressed in an empty box", viewport: DESKTOP, before: "", key: ENTER, held: "" },
		{ what: "Enter is pressed on a phone", viewport: PHONE, before: "One", key: ENTER, held: "One\n" },
	])
		it(`GIVEN no choice picked WHEN ${what} THEN nothing is sent and the box holds ${JSON.stringify(held)}`, async () => {
			page = await roam.ask({ viewport });
			await write(page, CARD, before);

			await press(page, key);

			assert.equal(await written(page, CARD), held);
			await page.browser.call("Input.insertText", { text: "Two" });
			await chatAtItsEnd(page);
			await submit(page, CARD);
			assert.equal(await page.answerToAgent(), `${held}Two`);
		});

	// The second is how Safari reports the press that ends a composition.
	for (const composing of [{ isComposing: true }, { keyCode: 229 }])
		it(`GIVEN a word being composed WHEN Enter is pressed with ${JSON.stringify(composing)} THEN the key is the input method's and nothing is sent`, async () => {
			page = await roam.ask();
			await write(page, CARD, "One");

			const left = await page.browser.evaluate<boolean>(
				`document.querySelector("${CARD} textarea").dispatchEvent(new KeyboardEvent("keydown", ${JSON.stringify({
					key: "Enter",
					bubbles: true,
					cancelable: true,
					...composing,
				})}))`,
			);

			assert.equal(left, true);
			await page.browser.call("Input.insertText", { text: "Two" });
			await submit(page, CARD);
			assert.equal(await page.answerToAgent(), "OneTwo");
		});

	for (const { what, text, canSubmit } of [
		{ what: "nothing", text: "", canSubmit: false },
		{ what: "only spaces", text: "   ", canSubmit: false },
		{ what: "4,001 characters", text: "a".repeat(4001), canSubmit: false },
		{ what: "4,000 characters", text: "a".repeat(4000), canSubmit: true },
	])
		it(`GIVEN ${what} in the box WHEN the person looks at Submit THEN it is ${canSubmit ? "on" : "off"}`, async () => {
			page = await roam.ask();

			await write(page, CARD, text);

			assert.equal(
				await page.browser.evaluate(`document.querySelector("${CARD} button[type=submit]").disabled`),
				!canSubmit,
			);
		});

	it("GIVEN a question without choices WHEN it is answered THEN the agent gets the answer", async () => {
		page = await roam.ask({ choices: null });

		await write(page, CARD, WRITTEN);
		await submit(page, CARD);

		assert.equal(await page.answerToAgent(), WRITTEN);
	});

	it("GIVEN a written answer was sent WHEN the question is opened in the Inbox's history THEN the answer is shown", async () => {
		page = await roam.ask();
		// Its own words: the history also holds the answers of the cases before.
		const answer = `${WRITTEN} For the history.`;
		await write(page, CARD, answer);
		await submit(page, CARD);
		await page.answerToAgent();

		await page.openInbox("History");

		await page.browser.wait(`document.querySelector("${INBOX}").textContent.includes(${JSON.stringify(answer)})`);
	});

	it("GIVEN a question a plugin's own code asked WHEN it is opened THEN it has its choices and no box", async () => {
		page = await roam.ask();
		await page.askFromPluginCode();

		await page.openInbox();

		await page.browser.wait(`document.querySelector('${INBOX} [data-coding-answer="${CHOICE}"]') !== null`);
		assert.equal(await page.browser.evaluate(`document.querySelectorAll("${INBOX} textarea").length`), 0);
	});

	it("GIVEN a phone WHEN a long answer is written THEN the page is no wider than the screen", async () => {
		page = await roam.ask({ viewport: PHONE });

		await write(page, CARD, `${WRITTEN} The hinges stay black, as they are today, and the latch goes too.`);

		assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	});
});

async function write({ browser }: QuestionPage, place: string, text: string): Promise<void> {
	await browser.click(`${place} textarea`);
	await browser.call("Input.insertText", { text });
}

function written({ browser }: QuestionPage, place: string): Promise<string> {
	return browser.evaluate<string>(`document.querySelector("${place} textarea").value`);
}

/** Waits until the chat has scrolled to its end: on a phone it does so a moment after the box grew, and a press meanwhile lands beside the button. */
async function chatAtItsEnd({ browser }: QuestionPage): Promise<void> {
	await browser.wait(`(() => {
		for (let part = document.querySelector("${CARD}"); part !== null; part = part.parentElement)
			if (/auto|scroll/.test(getComputedStyle(part).overflowY) && part.scrollHeight > part.clientHeight)
				return part.scrollHeight - part.clientHeight - part.scrollTop < 1;
		return true;
	})()`);
}

async function submit({ browser }: QuestionPage, place: string): Promise<void> {
	await browser.click(`${place} button[type=submit]`);
}

async function press({ browser }: QuestionPage, key: Key): Promise<void> {
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", code: key.key, ...key });
	await browser.call("Input.dispatchKeyEvent", { type: "keyUp", code: key.key, ...key });
}
