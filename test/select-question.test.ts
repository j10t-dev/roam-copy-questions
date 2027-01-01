import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import {
	CARD,
	CHOICE,
	FORM_REGISTERED_TWICE,
	INBOX,
	QUESTION,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
	REASON,
} from "./question-page.ts";

describe("selecting a question's text by dragging over it", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	beforeEach(async () => {
		page = await roam.ask();
	});
	afterEach(async () => {
		assert.deepEqual(await roam.leave(), [FORM_REGISTERED_TWICE]);
	});

	it("GIVEN an open question in a conversation WHEN its words are dragged over THEN they are selected and no choice is marked", async () => {
		assert.deepEqual(
			{
				question: await dragOver(page, QUESTION),
				reason: await dragOver(page, REASON),
				choice: await dragOver(page, CHOICE),
				marked: await page.browser.evaluate(`document.querySelectorAll("[role=radio][aria-checked=true]").length`),
			},
			{ question: QUESTION, reason: REASON, choice: CHOICE, marked: 0 },
		);
	});

	it("GIVEN an open question in the Inbox WHEN its words are dragged over THEN they are selected", async () => {
		await page.openInbox();

		assert.deepEqual(
			{
				question: await dragOver(page, QUESTION, INBOX),
				reason: await dragOver(page, REASON, INBOX),
				choice: await dragOver(page, CHOICE, INBOX),
			},
			{ question: QUESTION, reason: REASON, choice: CHOICE },
		);
	});

	it("GIVEN an answered question WHEN the line with the answer is dragged over THEN it is selected", async () => {
		await page.browser.click(`[data-coding-answer="${CHOICE}"]`);
		await page.browser.click(`${CARD} button[type=submit]`);
		await page.browser.wait(`document.querySelector("[data-request-settled]") !== null`);
		const line = await page.browser.evaluate<string>(`document.querySelector("[data-request-settled]").textContent`);

		assert.match(line, new RegExp(`${CHOICE}$`));
		assert.equal(await dragOver(page, line), line);
	});
});

/** Drags the mouse over the one line that reads `text` inside `within`, and answers what the browser then has selected. */
async function dragOver({ browser }: QuestionPage, text: string, within = CARD): Promise<string> {
	const line = await browser.evaluate<{ left: number; right: number; middle: number }>(`(() => {
		getSelection().removeAllRanges();
		const texts = document.createTreeWalker(document.querySelector(${JSON.stringify(within)}), NodeFilter.SHOW_TEXT);
		while (texts.nextNode()) {
			const words = document.createRange();
			words.selectNodeContents(texts.currentNode.parentElement);
			if (words.toString() !== ${JSON.stringify(text)}) continue;
			const { left, right, top, bottom } = words.getBoundingClientRect();
			return { left, right, middle: (top + bottom) / 2 };
		}
		throw new Error("No line reads " + ${JSON.stringify(text)});
	})()`);
	const mouse = (type: string, x: number, buttons: number) =>
		browser.call("Input.dispatchMouseEvent", { type, x, y: line.middle, button: "left", buttons, clickCount: 1 });
	await mouse("mousePressed", line.left + 1, 1);
	await mouse("mouseMoved", (line.left + line.right) / 2, 1);
	await mouse("mouseMoved", line.right + 2, 1);
	await mouse("mouseReleased", line.right + 2, 0);
	return (await browser.evaluate<string>("getSelection().toString()")).trim();
}
