import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	type PiRoamPrincipal,
	Question,
	Request,
	RequestInbox,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Browser,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** The question card in a conversation. */
export const CARD = "[data-reveal-border]";
/** The question opened in the Inbox. */
export const INBOX = "[data-coding-inbox-detail]";

export const QUESTION = "Which colour for the gate?";
export const REASON = "The paint is ordered tonight.";
export const CHOICE = "Green, as the fence";

/** What Roam logs at each page load: the question's form is registered twice, by this plugin and by Roam. */
export const FORM_REGISTERED_TWICE = "chord page: Object { kind: host, error: Object }";

/** Roam's advice about a component that hadn't drawn what it reads when its page was left: no error. */
const LEFT_WHILE_LOADING = /warning: pi-roam: .* but never uses it/;

/** A Roam with this plugin and a browser on it, for all the cases of a file. */
export type QuestionRoam = {
	/** Shows a new session whose scripted agent asked its question; `choices: null` has it ask for a written reply. */
	ask(options?: {
		readonly question?: string;
		readonly choices?: readonly string[] | null;
		/** The HTML of a widget the agent makes first and shows with its question. */
		readonly widget?: string;
		readonly viewport?: Viewport;
	}): Promise<QuestionPage>;
	/** Leaves the page, and answers what it logged as errors since the last time. */
	leave(): Promise<readonly string[]>;
	/** Adds a thing of `kind` for all of this Roam, and answers the address of its page. */
	add(kind: KindName): Promise<string>;
	close(): Promise<void>;
};

/** A session's page, its question on it. */
export type QuestionPage = {
	readonly browser: Browser;
	/** The session that asks. */
	readonly session: SessionId;
	/** Goes to another address of the same Roam. */
	open(address: string): Promise<void>;
	/** Opens the newest question of the Inbox's `tab`. */
	openInbox(tab?: "Waiting for me" | "History"): Promise<void>;
	/** Asks the person a second question, from a plugin's own code instead of an agent. */
	askFromPluginCode(input?: { readonly question: string }): Promise<void>;
	/** The person answers the open question somewhere else than on this page. */
	answerElsewhere(text: string): Promise<void>;
	/** What the asking agent was told, once it was. */
	answerToAgent(): Promise<string | undefined>;
};

/** `beside`: the folders of other plugins it runs. */
export async function questionRoam(beside: readonly string[] = []): Promise<QuestionRoam> {
	const folder = await mkdtemp(join(tmpdir(), "roam-copy-questions-"));
	const page = await openPage(
		{
			plugins: [await copyWithoutNodeModules(folder), ...beside, TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport: DESKTOP,
			colorScheme: "dark",
		},
		context,
	);
	const leave = async () => {
		await page.browser.leave();
		return page.browser.errors.splice(0).filter((error) => !LEFT_WHILE_LOADING.test(error));
	};
	await leave();
	return {
		ask: async ({ question = QUESTION, choices = [CHOICE, "Dark blue"], widget, viewport = DESKTOP } = {}) => {
			await page.browser.size(viewport);
			return questionPage(page, question, choices, widget);
		},
		leave,
		add: async (kind) => {
			const workspace = await page.server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
			return asPerson(page, async (ctx) => {
				const at = withTicks(await ctx.get(Workspace, { workspace }), "make")!;
				const { thing } = await at.makeThing({ kind, name: "Added", input: {} }, ctx);
				return `/at/w/${workspace}/t/${thing}`;
			});
		},
		async close() {
			await page.close(context);
			await rm(folder, { recursive: true, force: true });
		},
	};
}

async function questionPage(
	page: OpenedPage,
	question: string,
	choices: readonly string[] | null,
	widget: string | undefined,
): Promise<QuestionPage> {
	const { browser } = page;
	const session = await sessionAsking(
		page,
		{
			question,
			why: REASON,
			...(choices === null ? {} : { choices }),
		},
		widget,
	);
	await page.open(`/at/w/${session}`);
	await browser.wait(`document.body.textContent.includes("I asked you.")`);
	await browser.wait(`document.querySelector("${CARD} form") !== null`);
	await browser.settled(CARD);
	return {
		browser,
		session,
		open: async (address) => {
			await page.open(address);
		},
		async openInbox(tab) {
			await browser.click("[data-coding-inbox-entry]");
			if (tab !== undefined) {
				const named = `[...document.querySelectorAll("[role=tab]")].find((e) => e.textContent.startsWith("${tab}"))`;
				await browser.wait(`${named} !== undefined`);
				await browser.evaluate(`${named}.click()`);
			}
			await browser.click("[data-coding-inbox-row]");
			await browser.wait(`document.querySelector("${INBOX} h2") !== null`);
			await browser.settled(INBOX);
		},
		async askFromPluginCode(
			input: { question: string; choices?: string[] } = { question: QUESTION, choices: [CHOICE, "Dark blue"] },
		) {
			await page.server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				await raiseAsServer(
					things,
					Question,
					{
						workspace: await things.pi({}, ctx),
						input,
						why: REASON,
						by: { kind: "plugin", plugin: ids.plugin("acme.paint") },
						to: [page.as.person],
					},
					ctx,
				);
			}, context);
		},
		answerElsewhere: (text) =>
			asPerson(page, async (ctx) => {
				const inbox = await ctx.get(RequestInbox, {});
				const [open] = (await inbox.actionablePage({ limit: 1 }, ctx)).rows;
				const request = withTicks(await ctx.get(Request, { request: open!.request }), "respond")!;
				await request.answer({ answer: { text } }, ctx);
			}),
		answerToAgent: () =>
			asPerson(page, async (ctx) => {
				const { view } = withTicks(await mainConversation(session, ctx), "read")!;
				const reply = (shown: unknown) =>
					(shown as Shown | null)?.entries.find(({ kind }) => kind === "pi.things.reply")?.data;
				await until(view, (shown) => reply(shown) !== undefined, within("the reply", ctx));
				return reply(view.value)?.answer?.text;
			}),
	};
}

/** Presses End it inside `within`, where Not needed any more was pressed, once it is no longer too soon to be meant. */
export async function endQuestion({ browser }: QuestionPage, within: string): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 500));
	await browser.click(`${within} [data-question-end]`);
}

/** Waits in the page until `range` stands still: a chat may scroll on its own. */
export function untilStill(range: string): string {
	return `for (let top, still = 0; still < 5; ) {
			await new Promise(requestAnimationFrame);
			const now = ${range}.getBoundingClientRect().top;
			still = now === top ? still + 1 : 0;
			top = now;
		}`;
}

/** Drags the mouse over `text` inside `within`, and answers what the browser then has selected. */
export async function dragOver({ browser }: QuestionPage, text: string, within: string): Promise<string> {
	const { from, to } = await browser.evaluate<
		Record<"from" | "to", { readonly x: number; readonly y: number }>
	>(`(async () => {
		getSelection().removeAllRanges();
		const texts = document.createTreeWalker(document.querySelector(${JSON.stringify(within)}), NodeFilter.SHOW_TEXT);
		const nodes = [];
		while (texts.nextNode()) nodes.push(texts.currentNode);
		const start = nodes.map((node) => node.data).join("").indexOf(${JSON.stringify(text)});
		if (start < 0) throw new Error("Nothing reads " + ${JSON.stringify(text)});
		const words = document.createRange();
		let before = 0;
		for (const node of nodes) {
			const at = (place) => place - before;
			if (at(start) >= 0 && at(start) < node.length) words.setStart(node, at(start));
			if (at(start + ${text.length}) > 0 && at(start + ${text.length}) <= node.length) words.setEnd(node, at(start + ${text.length}));
			before += node.length;
		}
		words.startContainer.parentElement.scrollIntoView({ block: "center" });
		${untilStill("words")}
		const lines = [...words.getClientRects()].filter(({ width }) => width > 0);
		const first = lines[0];
		const last = lines.at(-1);
		return {
			from: { x: first.left + 1, y: (first.top + first.bottom) / 2 },
			to: { x: last.right - 1, y: (last.top + last.bottom) / 2 },
		};
	})()`);
	const mouse = (type: string, at: { readonly x: number; readonly y: number }, buttons: number) =>
		browser.call("Input.dispatchMouseEvent", { type, ...at, button: "left", buttons, clickCount: 1 });
	await mouse("mousePressed", from, 1);
	await mouse("mouseMoved", { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, 1);
	await mouse("mouseMoved", to, 1);
	await mouse("mouseReleased", to, 0);
	return (await browser.evaluate<string>("getSelection().toString()")).trim();
}

type Shown = {
	readonly entries: readonly {
		readonly kind: string;
		readonly data: { readonly answer?: { readonly text: string } };
	}[];
};

/** Makes a session whose agent asks `question` at its first message, and sends that message. */
async function sessionAsking(
	page: OpenedPage,
	question: { readonly question: string; readonly why: string },
	widget: string | undefined,
): Promise<SessionId> {
	const { server, as } = page;
	const by = { kind: "person", person: as.person } as const;
	const code = `const question = ${JSON.stringify(question)};
		const html = ${JSON.stringify(widget ?? null)};
		if (html !== null) {
			const made = await tools.pi__html_widgets__widget__make({ name: "The page", html });
			question.question += "\\npicture: " + made.widget;
		}
		return await tools.pi__things__workspace__ask(question);`;
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	const provider = await testModelProvider(
		server,
		{ workspace: pi, by: as, script: [callAnswer("codemode", { code }), "I asked you.", "Understood."] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const session = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const made = { workspace: pi, name: "Gate", input: { model }, by };
		return sessionOf((await makeWorkspace(things, SessionWorkspace, made, ctx)).workspace);
	}, context);
	await asPerson(page, async (ctx) => {
		const conversation = withTicks(await mainConversation(session, ctx), "send")!;
		await conversation.submit({ parts: ["Paint the gate."], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});
	return session;
}

async function asPerson<T>({ server, as }: OpenedPage, read: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await server.client(as, context)).root(read, context);
}

async function mainConversation(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const conversation = (await until(agent.main, (key) => key !== null, within("the conversation", ctx)))!;
	return ctx.get(AgentConversation, { session, conversation });
}

/**
 * Copies the plugin into `folder` and returns the copy's path. Roam 1.12.0's build refuses its own contracts when its
 * package lies inside the plugin's folder, as `npm install` puts it here. An installed plugin builds against the running
 * Roam's package, outside the plugin.
 */
export async function copyWithoutNodeModules(folder: string): Promise<string> {
	const copy = join(folder, "copy-questions");
	await cp(ROOT, copy, { recursive: true, filter: (source) => basename(source) !== "node_modules" });
	return copy;
}
