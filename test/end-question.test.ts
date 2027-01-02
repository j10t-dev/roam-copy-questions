// "Not needed any more" ends a question for good, so a press on it only asks, and a second one elsewhere ends it.

import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	CARD,
	endQuestion,
	FORM_REGISTERED_TWICE,
	INBOX,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
} from "./question-page.ts";

const BUTTONS = "form button[type=button], form button[type=submit]";

describe("ending a question", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
	});

	const buttons = (within = CARD) =>
		page.browser.evaluate<string[]>(
			`[...document.querySelector("${within}").querySelectorAll("${BUTTONS}")].map((button) => button.textContent)`,
		);
	const askWhether = async (within = CARD) => {
		await page.browser.click(`${within} [data-question-decline]`);
		await page.browser.wait(`document.querySelector("${within} [data-question-end]") !== null`);
	};
	/** Presses twice, as fast as it goes, at the same place: `part` of the way over what `selector` names in the card. */
	const pressTwice = async (selector: string, part: number) => {
		const at = await page.browser.evaluate<{ x: number; y: number }>(`(() => {
			const { left, top, width, height } = document.querySelector("${CARD} ${selector}").getBoundingClientRect();
			return { x: left + width * ${part}, y: top + height / 2 };
		})()`);
		for (const clickCount of [1, 2])
			for (const type of ["mousePressed", "mouseReleased"])
				await page.browser.call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount });
	};
	const untilBack = () => page.browser.wait(`document.querySelector("${CARD} [data-question-decline]") !== null`);

	for (const { where, viewport } of [
		{ where: "at a desk", viewport: DESKTOP },
		{ where: "on a phone", viewport: PHONE },
	]) {
		it(`GIVEN a question ${where} WHEN Not needed any more is pressed THEN only End it and Keep it stand there, and End it ends it`, async () => {
			page = await roam.ask({ viewport });
			const height = () =>
				page.browser.evaluate<number>(`document.querySelector("${CARD} form").getBoundingClientRect().height`);
			const before = await height();

			await askWhether();

			assert.deepEqual(await buttons(), ["Keep it", "End it"]);
			assert.equal(await height(), before);
			await endQuestion(page, CARD);
			await page.browser.wait(`document.querySelector("${CARD} form") === null`);
		});

		for (const { asked, question } of [
			{ asked: "choices alone", question: "Which wall?" },
			{ asked: "steps", question: "Which wall?\n1. Put both on." },
		])
			it(`GIVEN ${asked} ${where} WHEN Not needed any more is pressed twice at once, anywhere on it, THEN the question stays`, async () => {
				for (const part of [0.05, 0.5, 0.95]) {
					page = await roam.ask({ question, viewport });
					await pressTwice("[data-question-decline]", part);

					await new Promise((resolve) => setTimeout(resolve, 500));
					assert.equal(await page.browser.evaluate(`document.querySelector("${CARD} form") !== null`), true);
				}
			});
	}

	for (const { how, goBack } of [
		{ how: "Keep it is pressed", goBack: () => page.browser.click(`${CARD} [data-question-keep]`) },
		{ how: "something else is pressed", goBack: () => page.browser.click(`${CARD} textarea`) },
	])
		it(`GIVEN it asks whether to end the question WHEN ${how} THEN the buttons are back, and the question is open with what was written`, async () => {
			page = await roam.ask();
			await page.browser.type(`${CARD} textarea`, "Grey");
			const before = await buttons();
			await askWhether();

			await goBack();

			await untilBack();
			assert.deepEqual(await buttons(), before);
			// Sooner, it would be the second press of a double one.
			await new Promise((resolve) => setTimeout(resolve, 500));
			await page.browser.click(`${CARD} button[type=submit]`);
			assert.equal(await page.answerToAgent(), "Grey");
		});

	it("GIVEN an answer picked and not sent WHEN Keep it is pressed twice at once THEN Send, which then stands there, sends nothing until it is pressed again", async () => {
		page = await roam.ask({ question: "Does it start?\n1. Press it.", choices: ["It starts", "It doesn't start"] });
		await page.browser.click(`${CARD} [data-coding-answer="It doesn't start"]`);
		await askWhether();

		await pressTwice("[data-question-keep]", 0.5);

		await new Promise((resolve) => setTimeout(resolve, 500));
		assert.equal(await page.browser.evaluate(`document.querySelector("${CARD} form") !== null`), true);
		await page.browser.click(`${CARD} button[type=submit]`);
		assert.equal(await page.answerToAgent(), "It doesn't start");
	});

	it("GIVEN it asks whether to end the question WHEN a choice is pressed THEN that choice is the answer", async () => {
		page = await roam.ask({ choices: ["Green", "Blue"] });
		await askWhether();

		await page.browser.click(`${CARD} [data-coding-answer="Blue"]`);

		assert.equal(await page.answerToAgent(), "Blue");
	});

	it("GIVEN the focus on Not needed any more WHEN Enter is pressed twice THEN the question stays and the focus is on that button again", async () => {
		page = await roam.ask();
		await page.browser.evaluate(`document.querySelector("${CARD} [data-question-decline]").focus()`);
		const enter = async () => {
			for (const type of ["keyDown", "keyUp"])
				await page.browser.call("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", text: "\r" });
		};

		await enter();
		await page.browser.wait(`document.activeElement.matches("[data-question-keep]")`);
		await enter();

		await page.browser.wait(`document.activeElement.matches("[data-question-decline]")`);
	});

	it("GIVEN a question opened in the Inbox WHEN Not needed any more is pressed THEN it asks there too, and End it ends it", async () => {
		page = await roam.ask();
		await page.openInbox();
		await askWhether(INBOX);
		assert.deepEqual(await buttons(INBOX), ["Keep it", "End it"]);

		await endQuestion(page, INBOX);

		await page.browser.wait(`document.querySelector("${INBOX} form") === null`);
	});
});
