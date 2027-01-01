import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { CARD, FORM_REGISTERED_TWICE, INBOX, type QuestionRoam, questionRoam } from "./question-page.ts";

const STEPS = ["Does the new build start?", "1. Open a terminal.", "2. Run this:", "$ pi-roam --version"].join("\n");

describe("a question with steps", () => {
	let roam: QuestionRoam;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(await roam.leave(), [FORM_REGISTERED_TWICE]);
	});

	it("GIVEN steps and no choices WHEN a step is ticked in the chat and the question opened in the Inbox THEN the tick is there, and the agent is told of it", async () => {
		const page = await roam.ask({ question: STEPS, choices: null });
		const { browser } = page;
		assert.equal(
			await browser.evaluate(`document.querySelector("${CARD} h3").textContent`),
			"Does the new build start?",
		);
		await browser.click(`${CARD} [data-question-parts] [role=checkbox]`);

		await page.openInbox();

		assert.deepEqual(
			await browser.evaluate(
				`[...document.querySelectorAll("${INBOX} [data-question-parts] [role=checkbox]")].map((box) => box.ariaChecked)`,
			),
			["true", "false"],
		);
		await browser.click(`${INBOX} [data-coding-answer="It didn't work"]`);
		await browser.click(`${INBOX} button[type=submit]`);
		assert.equal(await page.answerToAgent(), "It didn't work\nTicked: Open a terminal.");
	});

	it("GIVEN no step ticked WHEN Done is sent THEN the agent is told just that, and the command still stands in the chat", async () => {
		const page = await roam.ask({ question: STEPS, choices: null });

		await page.browser.click(`${CARD} [data-coding-answer="Done"]`);
		await page.browser.click(`${CARD} button[type=submit]`);

		assert.equal(await page.answerToAgent(), "Done");
		await page.browser.wait(`document.querySelector("${CARD} form") === null
			&& document.querySelector("${CARD} [data-question-parts]")?.textContent.includes("pi-roam --version")`);
	});

	it("GIVEN steps a plugin's own code asked about without choices WHEN it is opened THEN it has a box for other words too", async () => {
		const page = await roam.ask();
		await page.askFromPluginCode({ question: STEPS });

		await page.openInbox();

		await page.browser.wait(`document.querySelector('${INBOX} [data-coding-answer="Done"]') !== null`);
		assert.equal(await page.browser.evaluate(`document.querySelectorAll("${INBOX} textarea").length`), 1);
	});

	it("GIVEN a command WHEN Copy is pressed on a phone THEN the command alone is copied and the page is no wider than the screen", async () => {
		const { browser } = await roam.ask({ question: STEPS, choices: null, viewport: PHONE });
		await browser.evaluate(
			`void Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => { window.copied = text; } } })`,
		);

		await browser.click(`${CARD} [aria-label="Copy the command"]`);

		await browser.wait(`window.copied === "pi-roam --version"`);
		assert.equal(await browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	});

	it("GIVEN a recommended choice with a note and what comes next WHEN it is picked THEN each is shown and the agent gets the choice as it wrote it", async () => {
		const choice = "Green (recommended)\nAs the fence.\nThen: I order the paint.";
		const page = await roam.ask({ choices: [choice, "Dark blue"] });

		await page.browser.wait(
			`document.querySelector("${CARD}").textContent.includes("GreenRecommendedAs the fence.Then: I order the paint.")`,
		);
		await page.browser.click(`${CARD} [data-coding-answer^="Green"]`);
		await page.browser.click(`${CARD} button[type=submit]`);

		assert.equal(await page.answerToAgent(), choice);
	});
});
