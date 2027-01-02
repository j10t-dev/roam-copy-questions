// The choice an agent would make: under its facts a line, and below it the workspace's droid, "My pick" and the reason.

import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, before, describe, it } from "node:test";
import { DESKTOP, PHONE } from "@earendil-works/pi-roam/v1/testing";
import { CARD, FORM_REGISTERED_TWICE, type QuestionPage, type QuestionRoam, questionRoam } from "./question-page.ts";

const WALL = "1.6 mm wall (recommended)\nWhy: It won't crack.\nDearer.\nThen: I print it.";
const OPINION = `${CARD} [data-question-opinion]`;

/** Stands in for Your move, which draws the droid: a plugin of its name that offers one. */
async function droidPlugin(folder: string): Promise<string> {
	const plugin = join(folder, "droid");
	await mkdir(plugin);
	const files = {
		"package.json": JSON.stringify({ name: "droid", version: "1.0.0", type: "module", private: true }),
		"plugin.json": JSON.stringify({
			name: "j10t.your-move",
			version: "1.0.0",
			title: "Droid",
			description: "A droid.",
		}),
		"web.ts": `import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, plugin } from "@earendil-works/pi-roam/v1/web";
import { createElement } from "react";
const Droid = plugin("j10t.your-move").component<{ readonly session: string }>("droid");
const Drawn = ({ session }: { readonly session: string }) =>
	createElement("img", { alt: "", width: 24, height: 22, "data-droid-of": session });
const Later = plugin("j10t.your-move").component<{ readonly session: string; readonly request: string }>("later");
const Put = ({ session, request }: { readonly session: string; readonly request: string }) =>
	createElement("button", { type: "button", "data-later-of": session + " " + request }, "Later");
export default defineFacet((_host, self) => {
	self.contribute(Components, [componentOf(Droid, Drawn), componentOf(Later, Put)]);
});
`,
	};
	await Promise.all(Object.entries(files).map(([name, text]) => writeFile(join(plugin, name), text)));
	return plugin;
}

for (const hasDroid of [true, false])
	describe(`an agent's pick, where the droid can${hasDroid ? "" : "'t"} be drawn`, () => {
		let folder: string;
		let roam: QuestionRoam;
		let page: QuestionPage;

		before(async () => {
			folder = await mkdtemp(join(tmpdir(), "roam-droid-"));
			roam = await questionRoam(hasDroid ? [await droidPlugin(folder)] : []);
		});
		after(async () => {
			await roam?.close();
			await rm(folder, { recursive: true, force: true });
		});
		afterEach(async () => {
			assert.deepEqual(new Set(await roam.leave()), new Set([FORM_REGISTERED_TWICE]));
		});

		const opinions = () =>
			page.browser.evaluate<string[]>(
				`[...document.querySelectorAll("${OPINION}")].map((opinion) => opinion.textContent)`,
			);

		for (const { where, viewport, question } of [
			{ where: "in a block at a desk", viewport: DESKTOP, question: "Which wall?" },
			{ where: "in a block on a phone", viewport: PHONE, question: "Which wall?" },
			{ where: "under steps", viewport: DESKTOP, question: "Which wall?\n1. Put both on." },
		])
			it(`GIVEN a pick with its reason ${where} WHEN it is shown THEN both stand under the facts, in the text's colour`, async () => {
				page = await roam.ask({ question, choices: [WALL, "1.2 mm wall\nSofter."], viewport });

				assert.deepEqual(await opinions(), ["My pick. It won't crack."]);
				const { top, color, facts, droids } = await page.browser.evaluate<{
					top: number;
					color: string;
					facts: { text: string; bottom: number; color: string }[];
					droids: string[];
				}>(`(() => {
					const opinion = document.querySelector("${OPINION}");
					return {
						top: opinion.getBoundingClientRect().top,
						color: getComputedStyle(opinion).color,
						facts: [...opinion.parentElement.children].filter((fact) => fact !== opinion).map((fact) => ({
							text: fact.textContent,
							bottom: fact.getBoundingClientRect().bottom,
							color: getComputedStyle(fact).color,
						})),
						droids: [...document.querySelectorAll("${CARD} [data-droid-of]")].map((droid) => droid.dataset.droidOf),
					};
				})()`);
				assert.deepEqual(
					facts.map(({ text }) => text),
					["1.6 mm wall", "Dearer.", "Then: I print it."],
				);
				assert.ok(facts.every(({ bottom }) => bottom <= top));
				assert.equal(color, facts[0]?.color);
				assert.notEqual(color, facts[1]?.color);
				assert.deepEqual(droids, hasDroid ? [page.session] : []);
				assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth"), viewport.width);
			});

		for (const { where, viewport } of [
			{ where: "desk", viewport: DESKTOP },
			{ where: "phone", viewport: PHONE },
		])
			it(`GIVEN an open question on a ${where} WHEN it is shown THEN Later ${hasDroid ? "stands left of Not needed any more, and knows its question" : "isn't there"}`, async () => {
				page = await roam.ask({ question: "Which wall?", choices: [WALL, "1.2 mm wall"], viewport });

				const [later, decline, request] = await page.browser.evaluate<
					[
						{ of: string; right: number; top: number; bottom: number } | null,
						{ left: number; top: number },
						string,
					]
				>(`(() => {
					const later = document.querySelector("${CARD} [data-later-of]");
					const { right, top, bottom } = later?.getBoundingClientRect() ?? {};
					return [
						later && { of: later.dataset.laterOf, right, top, bottom },
						document.querySelector("${CARD} [data-question-decline]").getBoundingClientRect().toJSON(),
						document.querySelector("${CARD} form").dataset.questionForm,
					];
				})()`);
				if (!hasDroid) return assert.equal(later, null);
				assert.equal(later?.of, `${page.session} ${request}`);
				assert.ok(later.right <= decline.left && later.bottom > decline.top);
				assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth"), viewport.width);
			});

		it("GIVEN a pick without a reason WHEN it is pressed THEN it said My pick alone, and the agent gets the choice as it wrote it", async () => {
			page = await roam.ask({ question: "Which wall?", choices: ["1.6 mm wall (recommended)", "1.2 mm wall"] });
			assert.deepEqual(await opinions(), ["My pick"]);

			await page.browser.click(`${CARD} [data-coding-answer^="1.6"]`);

			assert.equal(await page.answerToAgent(), "1.6 mm wall (recommended)");
		});
	});
