import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	CARD,
	CHOICE,
	FORM_REGISTERED_TWICE,
	INBOX,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
} from "./question-page.ts";

const WRITTEN = 'Neither: raw wood,\nwith "two" coats of oil.';

describe("answering a question in one's own words", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(await roam.leave(), [FORM_REGISTERED_TWICE]);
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

	it("GIVEN a written answer WHEN a choice is picked instead THEN the words stay and the agent gets the choice", async () => {
		page = await roam.ask();
		await write(page, CARD, WRITTEN);

		await page.browser.click(`[data-coding-answer="${CHOICE}"]`);

		assert.equal(await written(page, CARD), WRITTEN);
		await submit(page, CARD);
		assert.equal(await page.answerToAgent(), CHOICE);
	});

	it("GIVEN the caret in the box WHEN arrow keys are pressed and then Ctrl+Enter THEN the written answer is sent", async () => {
		page = await roam.ask();
		await write(page, CARD, WRITTEN);

		await press(page, { key: "ArrowUp", windowsVirtualKeyCode: 38 });
		await press(page, { key: "ArrowLeft", windowsVirtualKeyCode: 37 });
		await press(page, { key: "Enter", windowsVirtualKeyCode: 13, modifiers: 2 });

		assert.equal(await page.answerToAgent(), WRITTEN);
	});

	it("GIVEN written words and a picked choice WHEN Ctrl+Enter is pressed in the box THEN the words are sent, not the choice", async () => {
		page = await roam.ask();
		await write(page, CARD, WRITTEN);
		await page.browser.click(`[data-coding-answer="${CHOICE}"]`);

		await page.browser.click(`${CARD} textarea`);
		await press(page, { key: "Enter", windowsVirtualKeyCode: 13, modifiers: 2 });

		assert.equal(await page.answerToAgent(), WRITTEN);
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

async function submit({ browser }: QuestionPage, place: string): Promise<void> {
	await browser.click(`${place} button[type=submit]`);
}

async function press(
	{ browser }: QuestionPage,
	key: { readonly key: string; readonly windowsVirtualKeyCode: number; readonly modifiers?: number },
): Promise<void> {
	for (const type of ["rawKeyDown", "keyUp"])
		await browser.call("Input.dispatchKeyEvent", { type, code: key.key, ...key });
}
