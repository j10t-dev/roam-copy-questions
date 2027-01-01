import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import {
	CARD,
	CHOICE,
	dragOver,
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
				question: await dragOver(page, QUESTION, CARD),
				reason: await dragOver(page, REASON, CARD),
				choice: await dragOver(page, CHOICE, CARD),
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
		assert.equal(await dragOver(page, line, CARD), line);
	});
});
