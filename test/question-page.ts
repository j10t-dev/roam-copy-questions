import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	Question,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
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

/** A Roam with this plugin, showing a session whose scripted agent asked its question. */
export type QuestionPage = {
	readonly browser: Browser;
	/** Opens the newest question of the Inbox's `tab`. */
	openInbox(tab?: "Waiting for me" | "History"): Promise<void>;
	/** Asks the person a second question, from a plugin's own code instead of an agent. */
	askFromPluginCode(): Promise<void>;
	/** What the asking agent was told, once it was. */
	answerToAgent(): Promise<string | undefined>;
	close(): Promise<void>;
};

/** Opens it; `choices: null` has the agent ask for a written reply. */
export async function questionPage({
	choices = [CHOICE, "Dark blue"],
	viewport = DESKTOP,
}: {
	readonly choices?: readonly string[] | null;
	readonly viewport?: Viewport;
} = {}): Promise<QuestionPage> {
	const folder = await mkdtemp(join(tmpdir(), "roam-copy-questions-"));
	const page = await openPage(
		{
			plugins: [await copyWithoutNodeModules(folder), TEST_MODEL_PROVIDER],
			leaveOut: ["onboarding"],
			as: owner,
			viewport,
			colorScheme: "dark",
		},
		context,
	);
	const { browser } = page;
	const session = await sessionAsking(page, {
		question: QUESTION,
		why: REASON,
		...(choices === null ? {} : { choices }),
	});
	await page.open(`/at/w/${session}`);
	await browser.wait(`document.body.textContent.includes("I asked you.")`);
	await browser.wait(`document.querySelector("${CARD} form") !== null`);
	await browser.settled(CARD);
	return {
		browser,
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
		async askFromPluginCode() {
			await page.server.host.root(async (ctx) => {
				const things = await ctx.get(Things, {});
				await raiseAsServer(
					things,
					Question,
					{
						workspace: await things.pi({}, ctx),
						input: { question: QUESTION, choices: [CHOICE, "Dark blue"] },
						why: REASON,
						by: { kind: "plugin", plugin: ids.plugin("acme.paint") },
						to: [page.as.person],
					},
					ctx,
				);
			}, context);
		},
		answerToAgent: () =>
			asPerson(page, async (ctx) => {
				const { view } = withTicks(await mainConversation(session, ctx), "read")!;
				const reply = (shown: unknown) =>
					(shown as Shown | null)?.entries.find(({ kind }) => kind === "pi.things.reply")?.data;
				await until(view, (shown) => reply(shown) !== undefined, within("the reply", ctx));
				return reply(view.value)?.answer?.text;
			}),
		async close() {
			await page.close(context);
			await rm(folder, { recursive: true, force: true });
		},
	};
}

type Shown = {
	readonly entries: readonly {
		readonly kind: string;
		readonly data: { readonly answer?: { readonly text: string } };
	}[];
};

/** Makes a session whose agent asks `question` at its first message, and sends that message. */
async function sessionAsking(page: OpenedPage, question: object): Promise<SessionId> {
	const { server, as } = page;
	const by = { kind: "person", person: as.person } as const;
	const code = `return await tools.pi__things__workspace__ask(${JSON.stringify(question)});`;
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
