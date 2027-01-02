// What every agent is told, in a real worker: which answers must not hang on one press.

import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { TEST_MODEL_PROVIDER, testHarness, testServer } from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText } from "@earendil-works/pi-roam/v1/worker";
import { asksForSend } from "../question-text.ts";
import { copyWithoutNodeModules } from "./question-page.ts";

it("GIVEN an agent anywhere WHEN it runs THEN it is told the line that keeps Send, and the card knows that line", async (t) => {
	const folder = await mkdtemp(join(tmpdir(), "roam-copy-questions-"));
	t.after(() => rm(folder, { recursive: true, force: true }));
	const plugin = await copyWithoutNodeModules(folder);
	const server = await testServer({ plugins: [plugin, TEST_MODEL_PROVIDER] }, context);
	t.after(() => server.close(context));
	const harness = await testHarness(server, { plugins: [plugin], settings: "agent thing" }, context);
	t.after(() => harness.close(context));
	harness.respond([fauxAssistantMessage([fauxText("Done.")])]);

	await harness.ask("Hello", context);

	const told = harness.sections().get("answers-that-need-send") ?? "";
	const line = /only says: (.+?)\./.exec(told)?.[1];
	assert.ok(line !== undefined && asksForSend(line), told);
});
