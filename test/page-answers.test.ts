// A page shown with a question, which the person answers there: the question is answered by it, once, and the page hears
// when it was answered elsewhere.

import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";
import { CARD, FORM_REGISTERED_TWICE, type QuestionPage, type QuestionRoam, questionRoam } from "./question-page.ts";

/** A page that is one button, which runs `onPress`; what Roam's page tells it, it hands back to the test. */
const pageThat = (
	onPress: string,
	atOnce = "",
) => `<!doctype html><button style="position:fixed;inset:0">Here</button><script>
const tell = (message) => parent.postMessage({ channel: "j10t.copy-questions", ...message }, "*");
addEventListener("message", ({ data }) => {
	if (data?.channel === "j10t.copy-questions") parent.postMessage({ heard: data }, "*");
});
document.querySelector("button").addEventListener("click", () => { ${onPress} });
${atOnce}
</script>`;
const ANSWERS = 'tell({ kind: "answer", id: "1", text: "21 cm ish" })';
const STEPS = "How far is it round your hand?\n1. Measure it.";

describe("a page that is shown with a question", () => {
	let roam: QuestionRoam;
	let page: QuestionPage;

	before(async () => {
		roam = await questionRoam();
	});
	after(() => roam?.close());
	afterEach(async () => {
		assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
	});

	const isOpen = () => page.browser.evaluate<boolean>(`document.querySelector("${CARD} form") !== null`);
	/** The page's messages of `kind` so far. */
	const heard = (kind: string) =>
		page.browser.evaluate<{ state?: string; said?: string; error?: string }[]>(
			`window.heard.filter(({ kind }) => kind === "${kind}")`,
		);
	const ask = async (options: Parameters<QuestionRoam["ask"]>[0]) => {
		page = await roam.ask({ question: STEPS, choices: null, ...options });
		await listen(`${CARD} iframe`);
	};
	const listen = async (frame: string) => {
		await page.browser.evaluate(
			`void (window.heard = [], addEventListener("message", ({ data }) => { if (data?.heard) window.heard.push(data.heard); }))`,
		);
		await page.browser.wait(`document.querySelector("${frame}") !== null`);
		await page.browser.settled(frame);
		await new Promise((resolve) => setTimeout(resolve, 500));
	};
	/** Asks with a page that runs `onPress`, by default watches its question, opens that page by itself, and answers its id. */
	const openAlone = async (onPress = 'tell({ kind: "watch" })') => {
		await ask({ widget: pageThat(onPress) });
		const widget = await page.browser.evaluate<string>(
			`new URL(document.querySelector("${CARD} iframe").src).pathname.split("/").at(-2)`,
		);
		await page.open(`/at/w/${page.session}/t/${widget}`);
		await listen("iframe");
		return widget;
	};
	const pressPage = () => page.browser.click(`${CARD} iframe`);

	it("WHEN the person answers on it THEN the agent gets that as the answer, and the card folds", async () => {
		await ask({ widget: pageThat(ANSWERS) });

		await pressPage();

		assert.equal(await page.answerToAgent(), "On the page: 21 cm ish");
		await page.browser.wait(`document.querySelector("${CARD} form") === null`);
		assert.equal(await page.browser.evaluate(`document.querySelector("${CARD} iframe") === null`), true);
		// Under the person's message stands what was asked: its first line, not its steps or the line that names the page.
		await page.browser.wait(`document.body.innerText.split("How far is it round your hand?").length === 3`);
		assert.doesNotMatch(await page.browser.evaluate<string>("document.body.innerText"), /picture:|Measure it/);
		// The page may be gone with the card before it hears that its answer was taken.
		assert.ok((await heard("answered")).every(({ error }) => error === undefined));
	});

	it("WHEN the answer there is the name of a choice THEN the agent gets what a press on that choice sends", async () => {
		const choice = "It stayed put (recommended)\nThen: I print the next.";
		await ask({
			question: "Did it stay?",
			choices: [choice, "It slid"],
			widget: pageThat('tell({ kind: "answer", id: "1", text: "It stayed put" })'),
		});

		await pressPage();

		assert.equal(await page.answerToAgent(), "It stayed put\nThen: I print the next.");
	});

	it("WHEN it answers by itself, without a press THEN it is refused and the question stays", async () => {
		await ask({ widget: pageThat("", `setInterval(() => { ${ANSWERS} }, 400)`) });

		await new Promise((resolve) => setTimeout(resolve, 1_500));

		assert.equal(await isOpen(), true);
		const refusals = await heard("answered");
		assert.ok(refusals.length > 0 && refusals.every(({ error }) => error === "not-pressed"));
	});

	it("WHEN it answers by itself after a press somewhere else THEN it is refused too", async () => {
		await ask({ widget: pageThat("", `setInterval(() => { ${ANSWERS} }, 400)`) });

		await page.browser.click("[data-message]");
		await new Promise((resolve) => setTimeout(resolve, 1_500));

		const refusals = await heard("answered");
		assert.ok(refusals.length > 1 && refusals.every(({ error }) => error === "not-pressed"));
		assert.equal(await isOpen(), true);
	});

	it("WHEN it names a question that isn't its own THEN that isn't answered", async () => {
		const other = "01a2d1af-1005-733b-8f3d-83c261b04cd8";
		await ask({ widget: pageThat(`tell({ kind: "answer", id: "1", request: "${other}", text: "21 cm ish" })`) });

		await pressPage();

		await page.browser.wait("window.heard.length > 0");
		assert.deepEqual(
			(await heard("answered")).map(({ error }) => error),
			["no-question"],
		);
		assert.equal(await isOpen(), true);
	});

	it("WHEN the question asks for Send THEN it is answered on its card alone", async () => {
		await ask({
			question: "Send the mail?\nAsks for Send",
			choices: ["Send it", "Not yet"],
			widget: pageThat(ANSWERS),
		});

		await pressPage();

		await page.browser.wait("window.heard.length > 0");
		assert.deepEqual(
			(await heard("answered")).map(({ error }) => error),
			["on-the-card"],
		);
		assert.equal(await isOpen(), true);
	});

	it("WHEN it stands open by itself and the question is answered elsewhere THEN it hears that, and what was said", async () => {
		await openAlone();
		await page.browser.click("iframe");
		await page.browser.wait(`window.heard.at(-1)?.state === "open"`);

		await page.answerElsewhere("210 mm");

		await page.browser.wait(`window.heard.at(-1)?.state === "answered"`);
		assert.equal((await heard("question")).at(-1)?.said, "210 mm");
		assert.equal(await page.answerToAgent(), "210 mm");
	});

	it("WHEN the person answers on it where it stands open by itself THEN it hears that its answer was taken", async () => {
		await openAlone(ANSWERS);

		await page.browser.click("iframe");

		assert.equal(await page.answerToAgent(), "On the page: 21 cm ish");
		await page.browser.wait("window.heard.length > 0");
		assert.deepEqual(await heard("answered"), [{ channel: "j10t.copy-questions", kind: "answered", id: "1" }]);
	});

	it("WHEN a newer question shows the same page THEN the page in the older one's card hears of the older", async () => {
		const widget = await openAlone();
		const older = page.session;
		page = await roam.ask({ question: `And now?\npicture: ${widget}`, choices: null });
		await page.open(`/at/w/${older}`);
		await listen(`${CARD} iframe`);
		const asked = await page.browser.evaluate<string>(
			`document.querySelector("${CARD} [data-question-form]").dataset.questionForm`,
		);

		await pressPage();

		await page.browser.wait(`window.heard.some(({ kind }) => kind === "question")`);
		await new Promise((resolve) => setTimeout(resolve, 500));
		const last = await page.browser.evaluate<{ request?: string }>("window.heard.at(-1)");
		assert.equal(last.request, asked);
	});

	it("GIVEN the connection is lost as the questions are read WHEN it comes back THEN the page hears how its question stands", async () => {
		await openAlone();
		await page.browser.evaluate(LOSES_NEXT_READ);

		await page.browser.click("iframe");

		await page.browser.wait("window.losesRead === false");
		await page.browser.wait(`window.heard.at(-1)?.state === "open"`);
	});
});

/** Has the page's connection go down as it next asks for the questions, known by how many it asks for. */
const LOSES_NEXT_READ = `
	const send = WebSocket.prototype.send;
	window.losesRead = true;
	WebSocket.prototype.send = function (data) {
		const text = typeof data === "string" ? data : new TextDecoder().decode(data);
		if (window.losesRead && text.includes('{"limit":100}')) {
			window.losesRead = false;
			this.close();
		} else send.call(this, data);
	};
	undefined;
`;
