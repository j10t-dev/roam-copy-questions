// Where a chat opens whose question waits, and what its button says.

import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { CARD, FORM_REGISTERED_TWICE, type QuestionPage, type QuestionRoam, questionRoam } from "./question-page.ts";

const LONG = {
	question: `Which ring fits?\n${Array.from({ length: 12 }, (_, at) => `${at + 1}. Put on ring ${at + 1} and bend the finger.`).join("\n")}`,
	choices: ["A: 1.6 mm wall (recommended)\nStiffer.\nThen: I print it.", "B"],
};

describe("a chat whose question waits", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
	});

	/** How far the question's heading is below the top of its chat, in CSS pixels. */
	const heading = () =>
		page.browser.evaluate<number>(
			`document.querySelector("${CARD} h3").getBoundingClientRect().top - document.querySelector("${CARD}").closest("[data-follows-end]").getBoundingClientRect().top`,
		);
	const button = () =>
		page.browser.evaluate<string>(`document.querySelector("${CARD} button[type=submit]").innerText`);
	const idle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	it("GIVEN a card taller than a phone WHEN its chat is opened THEN the heading is in the upper part of the screen", async () => {
		page = await roam.ask({ ...LONG, viewport: PHONE });

		await page.browser.wait(
			`document.querySelector("${CARD} h3").getBoundingClientRect().top >= document.querySelector("${CARD}").closest("[data-follows-end]").getBoundingClientRect().top`,
		);
		await idle(500);
		assert.ok((await heading()) < PHONE.height / 2);
	});

	it("GIVEN a card taller than a phone WHEN the person scrolls to its foot THEN it stays where they put it", async () => {
		page = await roam.ask({ ...LONG, viewport: PHONE });
		await page.browser.wait(
			`document.querySelector("${CARD} h3").getBoundingClientRect().top >= document.querySelector("${CARD}").closest("[data-follows-end]").getBoundingClientRect().top`,
		);
		await idle(500);

		await page.browser.swipe(180, 600, 180, 100);

		await idle(1500);
		assert.ok((await heading()) < 0);
	});

	it("GIVEN a card taller than the screen, scrolled to its foot WHEN something of the chat is opened beside it THEN that stays open, and the chat where it was", async () => {
		page = await roam.ask({
			...LONG,
			widget: "<!doctype html><p>Ring</p>",
		});
		await idle(1500);
		await page.browser.call("Input.dispatchMouseEvent", {
			type: "mouseWheel",
			...{ x: 590, y: 400, deltaX: 0, deltaY: 800 },
		});
		await idle(700);
		assert.ok((await heading()) < 0);

		await page.browser.click(`${CARD} [data-question-picture] > :last-child :is(a, button):last-of-type`);

		const thing = `location.pathname.includes("/~thing/")`;
		await page.browser.wait(thing);
		await idle(1000);
		assert.equal(await page.browser.evaluate(thing), true);
	});

	it("GIVEN a card that fits WHEN its chat is opened THEN the address stays the chat's own", async () => {
		page = await roam.ask();

		await idle(1500);
		assert.equal(await page.browser.evaluate(`location.pathname.endsWith("/${page.session}")`), true);
	});

	it("GIVEN choices WHEN one is picked, and then words are written THEN the button names what it sends, and is plain Send before", async () => {
		page = await roam.ask({ question: "Which ring?\n1. Put both on.", choices: LONG.choices });
		assert.equal(await button(), "Send");

		await page.browser.click(`${CARD} [data-coding-answer^="A:"]`);
		assert.equal(await button(), "Send: A: 1.6 mm wall");

		await page.browser.type(`${CARD} textarea`, "Sand it first");
		assert.equal(await button(), "Send: A: 1.6 mm wall, with your words");
	});

	it("GIVEN a choice with a long name on a phone WHEN it is picked THEN its name is cut and the page is no wider than the screen", async () => {
		const name = "The wall that holds twice the load and is a little stiffer to put on in the morning";
		page = await roam.ask({ question: "Which ring?\n1. Put both on.", choices: [name, "B"], viewport: PHONE });

		await page.browser.click(`${CARD} [data-coding-answer^="The wall"]`);

		const { height, lines } = await page.browser.evaluate<{ height: number; lines: number }>(`(() => {
			const button = document.querySelector("${CARD} button[type=submit]");
			return { height: button.offsetHeight, lines: Number.parseFloat(getComputedStyle(button).lineHeight) };
		})()`);
		assert.ok(height < 2 * lines + 8);
		assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	});
});
