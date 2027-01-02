// A question with steps pinned: its panel over Roam while a person goes where the steps lead.

import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	CARD,
	endQuestion,
	FORM_REGISTERED_TWICE,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
} from "./question-page.ts";

const PANEL = "[data-question-pinned]";
/** The document of the window a question was popped out to, as an expression in the page. */
const POPPED = "documentPictureInPicture.window?.document";
const STEPS = "Is the printer in Roam?\n1. Open the settings.\n2. Press Machines.\n3. Come back.";
const ASKED = { question: STEPS, choices: ["Yes", "No"] };

describe("a question pinned", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		// Kept for the page's next load, and so for the next case.
		await page.browser.evaluate(
			`Object.keys(localStorage).filter((key) => key.includes("copy-questions.pinned")).forEach((key) => localStorage.removeItem(key))`,
		);
		assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
	});

	const shown = (selector: string) =>
		page.browser.evaluate<boolean>(`document.querySelector(${JSON.stringify(selector)}) !== null`);
	const ticks = (within: string) =>
		page.browser.evaluate<string[]>(
			`[...document.querySelectorAll("${within} [data-question-parts] [role=checkbox]")].map((box) => box.ariaChecked)`,
		);
	const pin = async () => {
		await page.browser.click(`${CARD} [data-question-pin]`);
		await page.browser.wait(`document.querySelector("${PANEL} [data-question-parts]") !== null`);
	};
	const overMessageBox = () =>
		page.browser.evaluate<boolean>(`(() => {
			const [a, b] = ["${PANEL}", "[data-composer]"].map((e) => document.querySelector(e).getBoundingClientRect());
			return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
		})()`);
	const goHome = async () => {
		await page.browser.click("[data-coding-pi-mark]");
		await page.browser.wait(`document.querySelector("${CARD}") === null`);
	};

	it("GIVEN a step ticked in the chat WHEN the person goes elsewhere in Roam, ticks another there and loads the page again THEN panel and ticks are still there, in the chat too", async () => {
		page = await roam.ask(ASKED);
		await page.browser.click(`${CARD} [data-question-parts] [role=checkbox]`);
		await pin();
		await goHome();
		assert.deepEqual(await ticks(PANEL), ["true", "false", "false"]);

		await page.browser.click(`${PANEL} label:nth-child(2) [role=checkbox]`);
		await page.browser.reload();

		await page.browser.wait(`document.querySelector("${PANEL} [data-question-parts]") !== null`);
		assert.deepEqual(await ticks(PANEL), ["true", "true", "false"]);
		await page.open(`/at/w/${page.session}`);
		await page.browser.wait(`document.querySelector("${CARD} [data-question-parts]") !== null`);
		assert.deepEqual(await ticks(CARD), ["true", "true", "false"]);
	});

	for (const { how, press } of [
		{ how: "answered in the panel", press: ['[data-coding-answer="Yes"]', "button[type=submit]"] },
		{ how: "declined in the panel", press: ["[data-question-decline]"] },
	])
		it(`GIVEN a pinned question WHEN it is ${how} elsewhere in Roam THEN the panel goes`, async () => {
			page = await roam.ask(ASKED);
			await pin();
			await goHome();

			for (const part of press) await page.browser.click(`${PANEL} ${part}`);
			if (how === "declined in the panel") await endQuestion(page, PANEL);

			await page.browser.wait(`document.querySelector("${PANEL}") === null`);
			if (how === "answered in the panel") assert.equal(await page.answerToAgent(), "Yes");
		});

	it("GIVEN a pinned question WHEN it is made smaller THEN one line shows the next step, and ticking that leads to the one after", async () => {
		page = await roam.ask(ASKED);
		await pin();

		await page.browser.click(`${PANEL} [data-question-fold]`);

		const line = () =>
			page.browser.evaluate<string>(`document.querySelector("${PANEL}").innerText.replace(/\\s+/g, " ").trim()`);
		assert.equal(await line(), "Step 1 of 3 Open the settings.");
		await page.browser.click(`${PANEL} [role=checkbox]`);
		assert.equal(await line(), "Step 2 of 3 Press Machines.");
		assert.deepEqual(await ticks(CARD), ["true", "false", "false"]);
	});

	it("GIVEN the caret in the message box WHEN the panel is there and dragged onto the box THEN it stands beside it, and the caret stays", async () => {
		page = await roam.ask(ASKED);
		await pin();
		await page.browser.click("[data-message]");
		assert.equal(await overMessageBox(), false);

		const box = await page.browser.evaluate<{ x: number; y: number }>(
			`(({ left, top, width }) => ({ x: left + width / 2, y: top + 20 }))(document.querySelector("[data-composer]").getBoundingClientRect())`,
		);
		await page.browser.drag(`${PANEL} [data-question-handle]`, box.x, box.y);

		assert.equal(await overMessageBox(), false);
		assert.equal(await page.browser.evaluate("document.activeElement.matches('[data-message]')"), true);
	});

	it("GIVEN the panel above a message box WHEN the person goes to a page without one THEN it stays where it is", async () => {
		page = await roam.ask(ASKED);
		await pin();
		const top = () => page.browser.evaluate<number>(`document.querySelector("${PANEL}").getBoundingClientRect().top`);
		const before = await top();

		await goHome();

		// Longer than it takes to look again whether something is under it.
		await new Promise((resolve) => setTimeout(resolve, 500));
		assert.equal(await top(), before);
	});

	it("GIVEN a wide window WHEN a question is pinned THEN its panel is twice as wide as its one line, for reading", async () => {
		page = await roam.ask({ ...ASKED, viewport: { width: 2560, height: 1280, phone: false } });
		await pin();
		const width = () => page.browser.evaluate<number>(`document.querySelector("${PANEL}").offsetWidth`);
		const whole = await width();

		await page.browser.click(`${PANEL} [data-question-fold]`);

		assert.equal(whole, 2 * (await width()));
	});

	it("GIVEN a pinned question WHEN the person comes back to its own steps THEN the copy goes while they are on screen, and is there again elsewhere and over what covers them", async () => {
		page = await roam.ask(ASKED);
		await pin();
		await goHome();
		await page.browser.wait(`document.querySelector("${PANEL}") !== null`);

		await page.open(`/at/w/${page.session}`);

		await page.browser.wait(`document.querySelector("${CARD} [data-question-parts]") !== null`);
		await page.browser.wait(`document.querySelector("${PANEL}") === null`);
		assert.equal(
			await page.browser.evaluate(`document.querySelector("${CARD} [data-question-pin]").ariaPressed`),
			"true",
		);
		await page.browser.click("[data-account]");
		await page.browser.wait(`document.querySelector("[role=dialog]") !== null`);
		await page.browser.wait(`document.querySelector("${PANEL}") !== null`);
		await page.open("/");
		await page.browser.wait(`document.querySelector("${PANEL}") !== null`);
	});

	it("GIVEN one of Roam's dialogs open over the page WHEN a step is ticked and an answer written in the panel THEN both are there and the dialog stays open", async () => {
		page = await roam.ask(ASKED);
		await pin();
		await page.browser.click("[data-account]");
		await page.browser.wait(`document.querySelector("[role=dialog]") !== null`);
		await page.browser.settled("[role=dialog]");

		await page.browser.click(`${PANEL} [data-question-parts] [role=checkbox]`);

		await page.browser.type(`${PANEL} textarea`, "Nearly");

		assert.deepEqual(await ticks(PANEL), ["true", "false", "false"]);
		assert.equal(await page.browser.evaluate(`document.querySelector("${PANEL} textarea").value`), "Nearly");
		assert.equal(await shown("[role=dialog]"), true);
	});

	it("GIVEN a step that names another chat WHEN its name is pressed THEN that chat opens and the question is pinned", async () => {
		const other = (await roam.ask()).session;
		page = await roam.ask({ ...ASKED, question: `Which model is it?\n1. Open [Gate two](${other}).` });

		await page.browser.click(`${CARD} [data-question-parts] a`);

		await page.browser.wait(`location.pathname.endsWith("/${other}")`);
		await page.browser.wait(
			`document.querySelector("${PANEL} [data-question-parts]")?.innerText === "Open Gate two."`,
		);
	});

	it("GIVEN a pinned question WHEN it is popped out, a step ticked and a chat opened from there THEN Roam goes to that chat, and once the window is closed the panel has the tick", async () => {
		const other = (await roam.ask()).session;
		page = await roam.ask({ ...ASKED, question: `Which model is it?\n1. Open [Gate two](${other}).\n2. Come back.` });
		await pin();

		await page.browser.click(`${PANEL} [data-question-pop-out]`);

		await page.browser.wait(`${POPPED}?.querySelector("[data-question-parts]") != null`);
		assert.equal(await shown(PANEL), false);
		await page.browser.evaluate(`${POPPED}.querySelector("[role=checkbox]").click()`);
		await page.browser.evaluate(`${POPPED}.querySelector("[data-question-parts] a").click()`);
		await page.browser.wait(`location.pathname.endsWith("/${other}")`);
		await page.browser.evaluate("documentPictureInPicture.window.close()");
		await page.browser.wait(`document.querySelector("${PANEL} [data-question-parts]") !== null`);
		assert.deepEqual(await ticks(PANEL), ["true", "false"]);
	});

	it("GIVEN a question with a page of the agent's WHEN it is popped out THEN the page isn't drawn there, where it reaches nobody, and its card opens it in Roam", async () => {
		page = await roam.ask({ ...ASKED, widget: "<!doctype html><button>Here</button>" });
		// It moves the button down as it comes.
		await page.browser.settled(`${CARD} iframe`);
		await new Promise((resolve) => setTimeout(resolve, 500));
		await pin();

		await page.browser.click(`${PANEL} [data-question-pop-out]`);

		const picture = `${POPPED}?.querySelector("[data-question-picture]")`;
		await page.browser.wait(`${picture}?.textContent.includes("The page") === true`);
		assert.equal(await page.browser.evaluate(`${picture}.querySelector("iframe") === null`), true);
		await page.browser.evaluate(`[...${picture}.querySelectorAll("a, button")].at(-1).click()`);
		await page.browser.wait(`location.pathname.includes("/t/")`);
	});

	it("GIVEN a popped out question WHEN it is answered there THEN its window closes and the agent is told", async () => {
		page = await roam.ask(ASKED);
		await pin();
		await page.browser.click(`${PANEL} [data-question-pop-out]`);
		await page.browser.wait(`${POPPED}?.querySelector("[data-coding-answer]") != null`);

		await page.browser.evaluate(`${POPPED}.querySelector('[data-coding-answer="Yes"]').click()`);
		await page.browser.evaluate(`${POPPED}.querySelector("button[type=submit]").click()`);

		assert.equal(await page.answerToAgent(), "Yes");
		await page.browser.wait("documentPictureInPicture.window === null");
	});

	it("GIVEN a pinned question with a step ticked WHEN it is answered in the panel THEN nothing of it stays in the browser", async () => {
		page = await roam.ask(ASKED);
		await pin();
		await goHome();
		// Those of the cases before, which were never answered.
		const drafts = `Object.keys(localStorage).filter((key) => key.includes("copy-questions.draft")).length`;
		const others = await page.browser.evaluate<number>(drafts);
		await page.browser.click(`${PANEL} [data-question-parts] [role=checkbox]`);
		assert.equal(await page.browser.evaluate<number>(drafts), others + 1);

		await page.browser.click(`${PANEL} [data-coding-answer="Yes"]`);
		await page.browser.click(`${PANEL} button[type=submit]`);

		await page.browser.wait(`document.querySelector("${PANEL}") === null`);
		await page.browser.wait(`${drafts} === ${others}`);
	});

	it("GIVEN a pinned question and another without steps WHEN a chat named in that one is pressed THEN the first stays pinned", async () => {
		const other = (await roam.ask()).session;
		page = await roam.ask(ASKED);
		await pin();
		page = await roam.ask({ question: `Is [Gate two](${other}) right?` });

		await page.browser.click(`${CARD} [data-question-parts] a`);

		await page.browser.wait(`location.pathname.endsWith("/${other}")`);
		assert.match(
			await page.browser.evaluate(`document.querySelector("${PANEL}").innerText`),
			/Is the printer in Roam\?/,
		);
	});

	it("GIVEN a phone WHEN a question is pinned THEN it is one line beside the message box, whole with a tap, and one line again after a press that leads elsewhere", async () => {
		const other = (await roam.ask()).session;
		page = await roam.ask({
			...ASKED,
			question: `Which model is it?\n1. Open [Gate two](${other}).`,
			viewport: PHONE,
		});
		const isLine = () => shown(`${PANEL}[data-small]`);
		await page.browser.click(`${CARD} [data-question-pin]`);
		await page.browser.wait(`document.querySelector("${PANEL}[data-small]") !== null`);
		assert.equal(await overMessageBox(), false);

		await page.browser.click(`${PANEL} [data-question-handle]`);

		await page.browser.wait(`document.querySelector("${PANEL} [data-question-parts]") !== null`);
		assert.equal(await isLine(), false);
		await page.browser.click(`${PANEL} [data-question-parts] a`);
		await page.browser.wait(`location.pathname.endsWith("/${other}")`);
		assert.equal(await isLine(), true);
	});

	it("GIVEN a question without steps WHEN it is shown THEN it has no button to pin it", async () => {
		page = await roam.ask();

		assert.equal(await shown("[data-question-pin]"), false);
	});
});
