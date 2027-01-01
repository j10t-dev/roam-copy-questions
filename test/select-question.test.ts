import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const QUESTION = "Which colour for the gate?";
const REASON = "The paint is ordered tonight.";
const CHOICE = "Green, as the fence";
const INBOX = "[data-coding-inbox-detail]";

describe("selecting a question's text by dragging over it", () => {
	let folder: string;
	let page: OpenedPage;

	beforeEach(async () => {
		folder = await mkdtemp(join(tmpdir(), "roam-copy-questions-"));
		page = await openPage(
			{
				plugins: [await copyWithoutNodeModules(folder), TEST_MODEL_PROVIDER],
				leaveOut: ["onboarding"],
				as: owner,
				viewport: DESKTOP,
				colorScheme: "dark",
			},
			context,
		);
		await openSessionWithQuestion(page);
	});

	afterEach(async () => {
		const errors = page?.browser.errors;
		await page?.close(context);
		await rm(folder, { recursive: true, force: true });
		assert.deepEqual(errors, []);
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
		await page.browser.click("[data-coding-inbox-entry]");
		await page.browser.click("[data-coding-inbox-row]");
		await page.browser.settled(INBOX);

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
		await page.browser.click("form:has([data-coding-answer]) button[type=submit]");
		await page.browser.wait(`document.querySelector("[data-request-settled]") !== null`);
		const line = await page.browser.evaluate<string>(`document.querySelector("[data-request-settled]").textContent`);

		assert.match(line, new RegExp(`${CHOICE}$`));
		assert.equal(await dragOver(page, line), line);
	});
});

/** Drags the mouse over the one line that reads `text` inside `within`, and answers what the browser then has selected. */
async function dragOver({ browser }: OpenedPage, text: string, within = "[data-reveal-border]"): Promise<string> {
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

/** Makes a session whose scripted agent asks the question, and opens it on the page. */
async function openSessionWithQuestion({ server, browser, as, open }: OpenedPage): Promise<void> {
	const by = { kind: "person", person: as.person } as const;
	const ask = { question: QUESTION, choices: [CHOICE, "Dark blue"], why: REASON };
	const code = `return await tools.pi__things__workspace__ask(${JSON.stringify(ask)});`;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const provider = await testModelProvider(
		server,
		{ workspace: pi, by: as, script: [callAnswer("codemode", { code }), "I asked you.", "Understood."] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const session = await server.host.root(async (ctx) => {
		const made = await makeWorkspace(
			await ctx.get(Things, {}),
			SessionWorkspace,
			{ workspace: pi, name: "Gate", input: { model }, by },
			ctx,
		);
		return sessionOf(made.workspace);
	}, context);
	await (await server.client(as, context)).root(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
		const conversation = (await until(agent.main, (key) => key !== null, within("the conversation", ctx)))!;
		const feed = await ctx.get(AgentConversation, { session, conversation });
		await withTicks(feed, "send")!.submit(
			{ parts: ["Paint the gate."], whenBusy: "steer", requestId: uuidv7() },
			ctx,
		);
	}, context);
	await open(`/at/w/${session}`);
	await browser.wait(`document.body.textContent.includes("I asked you.")`);
	await browser.wait(`document.querySelector("[data-coding-answer]") !== null`);
	await browser.settled("[data-reveal-border]");
}

/**
 * Copies the plugin into `folder` and returns the copy's path. Roam 1.12.0's build refuses its own contracts when its
 * package lies inside the plugin's folder, as `npm install` puts it here. An installed plugin builds against the running
 * Roam's package, outside the plugin.
 */
async function copyWithoutNodeModules(folder: string): Promise<string> {
	const copy = join(folder, "copy-questions");
	await cp(ROOT, copy, { recursive: true, filter: (source) => basename(source) !== "node_modules" });
	return copy;
}
