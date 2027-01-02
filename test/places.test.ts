// A question's text wherever it shows: in a chat, the Inbox and Your move, a plugin that draws questions in a frame of its
// own.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import type { KindName } from "@earendil-works/pi-roam/v1";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import {
	CARD,
	dragOver,
	FORM_REGISTERED_TWICE,
	INBOX,
	type QuestionPage,
	type QuestionRoam,
	questionRoam,
	REASON,
	untilStill,
} from "./question-page.ts";

const ADDRESS = "http://127.0.0.1:9/w/01a2d24a-434c-731b-915e-1252ae41bc8f/#a.1VC_b?app=pi.coding.app";
const STEP = `Open this on any device: ${ADDRESS}`;
const CHOICE = "B. Before every name";
const NOTE = "You know a thread by its face.";
const QUESTION = {
	question: `Where do the faces go?\n1. ${STEP}\n2. Look at \`docs/faces.md\` too.`,
	choices: [`${CHOICE} (recommended)\n${NOTE}\nThen: I build it.`, "A. Nowhere"],
};
const YOUR_MOVE = "[data-your-move-question]";

/** Your move as it runs beside this plugin, and Settled, which it needs. */
const BESIDE = [
	{ repository: "https://github.com/j10t-dev/roam-your-move", commit: "a3559e43f3598fcba306f40de1bf8e0a6efc9b24" },
	{ repository: "https://github.com/j10t-dev/roam-settled", commit: "c23842a9649f2b10005606bba62f8ef5a3d504be" },
];

describe("a question's text, wherever it shows", () => {
	let roam: QuestionRoam;
	let folders: readonly string[];
	let yourMove: string;

	before(async () => {
		folders = await Promise.all(BESIDE.map(fetched));
		roam = await questionRoam(folders);
		yourMove = await roam.add("j10t.your-move.list" as KindName);
	});
	after(async () => {
		await roam?.close();
		await Promise.all((folders ?? []).map((folder) => rm(folder, { recursive: true, force: true })));
	});
	for (const { place, viewport, within, go } of [
		{ place: "a chat", viewport: DESKTOP, within: CARD, go: async () => {} },
		{ place: "a chat on a phone", viewport: PHONE, within: CARD, go: async () => {} },
		{ place: "the Inbox", viewport: DESKTOP, within: INBOX, go: (page: QuestionPage) => page.openInbox() },
		{
			place: "Your move beside a chat",
			viewport: DESKTOP,
			within: YOUR_MOVE,
			go: (page: QuestionPage) => page.browser.click("[data-your-move-chip]"),
		},
		{
			place: "Your move as a page of its own",
			viewport: DESKTOP,
			within: YOUR_MOVE,
			go: (page: QuestionPage) => page.open(yourMove),
		},
	])
		describe(`in ${place}`, () => {
			let page: QuestionPage;
			const marked = () =>
				page.browser.evaluate<number>(`document.querySelectorAll("${within} [aria-checked=true]").length`);

			before(async () => {
				page = await roam.ask({ ...QUESTION, viewport });
				await go(page);
				if (within === YOUR_MOVE) await openNewest(page);
				await page.browser.wait(`document.querySelector("${within} form") !== null`);
				await page.browser.settled(`${within} form`);
			});
			after(async () => {
				// Ticks are kept in the browser, and Your move opens the questions of the places before.
				await page.browser.evaluate(
					`Object.keys(localStorage).filter((key) => key.includes("copy-questions.draft")).forEach((key) => localStorage.removeItem(key))`,
				);
				assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
			});

			it("GIVEN its words, an address among them WHEN dragged over THEN they are selected and nothing is ticked or picked", async () => {
				const selected: Record<string, string> = {};
				for (const text of ["Where do the faces go?", REASON, STEP, CHOICE, NOTE, "Then: I build it."])
					selected[text] = await dragOver(page, text, within);

				assert.deepEqual(
					Object.entries(selected).filter(([text, got]) => !got.startsWith(text.slice(0, -1))),
					[],
				);
				assert.equal(await marked(), 0);
			});

			it("GIVEN an address in a step WHEN its Copy is pressed THEN it alone is copied and the step isn't ticked", async () => {
				await page.browser.evaluate(
					`void Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (text) => { window.copied = text; } } })`,
				);

				await page.browser.click(`${within} [aria-label="Copy the address"]`);

				await page.browser.wait(`window.copied === ${JSON.stringify(ADDRESS)}`);
				assert.equal(await marked(), 0);
			});

			it("GIVEN an address in a step WHEN it is pressed THEN a new tab is asked for it and the step isn't ticked", async () => {
				await page.browser.evaluate(`void addEventListener("click", (event) => {
					const link = event.target.closest("a");
					window.opened = event.defaultPrevented ? "nothing" : link.target + " " + link.href;
					event.preventDefault();
				}, { once: true })`);

				await press(page, ADDRESS, within);

				assert.equal(await page.browser.evaluate("window.opened"), `_blank ${ADDRESS}`);
				assert.equal(await marked(), 0);
			});

			it("GIVEN a step and a choice WHEN their words are pressed THEN it is ticked and it is picked", async () => {
				await press(page, "Open this on any", within);
				await press(page, CHOICE, within);

				assert.equal(await marked(), 2);
				if (viewport === PHONE)
					assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
			});
		});
});

/** Opens the question's row in Your move where it doesn't stand open already. */
async function openNewest({ browser }: QuestionPage): Promise<void> {
	const row = "[data-your-move-part=yours] button[aria-expanded]";
	await browser.wait(`document.querySelector("${row}") !== null`);
	await browser.evaluate(
		`document.querySelector("${row}").ariaExpanded === "true" || document.querySelector("${row}").click()`,
	);
}

/** A press without a move on the first letters of `text`. */
async function press({ browser }: QuestionPage, text: string, within: string): Promise<void> {
	const at = await browser.evaluate<{ x: number; y: number }>(`(async () => {
		getSelection().removeAllRanges();
		const texts = document.createTreeWalker(document.querySelector("${within}"), NodeFilter.SHOW_TEXT);
		while (texts.nextNode()) {
			if (!texts.currentNode.data.startsWith(${JSON.stringify(text)})) continue;
			texts.currentNode.parentElement.scrollIntoView({ block: "center" });
			const letters = document.createRange();
			letters.setStart(texts.currentNode, 0);
			letters.setEnd(texts.currentNode, 3);
			${untilStill("letters")}
			const { left, top, bottom } = letters.getBoundingClientRect();
			return { x: left + 4, y: (top + bottom) / 2 };
		}
		throw new Error("Nothing begins with " + ${JSON.stringify(text)});
	})()`);
	for (const [type, buttons] of [
		["mousePressed", 1],
		["mouseReleased", 0],
	] as const)
		await browser.call("Input.dispatchMouseEvent", { type, ...at, button: "left", buttons, clickCount: 1 });
}

async function fetched({ repository, commit }: (typeof BESIDE)[number]): Promise<string> {
	const folder = await mkdtemp(join(tmpdir(), "roam-copy-questions-beside-"));
	const git = (...args: string[]) => execFileSync("git", ["-C", folder, ...args], { stdio: "pipe" });
	git("init", "--quiet");
	git("fetch", "--quiet", "--depth", "1", repository, commit);
	git("checkout", "--quiet", "FETCH_HEAD");
	return folder;
}
