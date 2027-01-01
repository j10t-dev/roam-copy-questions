import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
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

	for (const { where, viewport } of [
		{ where: "desk", viewport: DESKTOP },
		{ where: "phone", viewport: PHONE },
	])
		it(`GIVEN a choice the agent picked, with its reason, on a ${where} WHEN it is shown THEN "My pick" ends its first line, and the reason stands right under the name`, async () => {
			const name = "A wall that holds twice the load and is a little stiffer to put on";
			const choice = `${name} (recommended)\nWhy: It won't crack.\nDearer.\nThen: I print it.`;
			const page = await roam.ask({ question: STEPS, choices: [choice, "Dark blue"], viewport });

			const at = (words: string) =>
				page.browser.evaluate<{ top: number; bottom: number; right: number; color: string }>(`(() => {
					const texts = document.createTreeWalker(document.querySelector("${CARD} form"), NodeFilter.SHOW_TEXT);
					while (texts.nextNode()) {
						if (!texts.currentNode.data.startsWith(${JSON.stringify(words)})) continue;
						const range = document.createRange();
						range.selectNodeContents(texts.currentNode);
						const { top, bottom, right } = range.getBoundingClientRect();
						return { top, bottom, right, color: getComputedStyle(texts.currentNode.parentElement).color };
					}
					throw new Error("Nothing reads " + ${JSON.stringify(words)});
				})()`);
			const [named, pick, why, note] = [
				await at("A wall"),
				await at("My pick"),
				await at("It won't"),
				await at("Dearer."),
			];
			const { right } = await page.browser.evaluate<{ right: number }>(
				`document.querySelector("${CARD} form").getBoundingClientRect().toJSON()`,
			);
			assert.ok(Math.abs(pick.top - named.top) < 2 && Math.abs(pick.right - right) < 2);
			assert.ok(why.top >= named.bottom - 1 && why.bottom <= note.top + 1);
			assert.deepEqual([pick.color, why.color], [named.color, named.color]);
			assert.notEqual(note.color, named.color);

			await page.browser.click(`${CARD} [data-coding-answer^="A wall"]`);
			await page.browser.click(`${CARD} button[type=submit]`);
			assert.equal(await page.answerToAgent(), choice);
		});
});
