import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { hotSwapProbe } from "@earendil-works/pi-roam/v1/testing";
import { copyWithoutNodeModules } from "./question-page.ts";

it("GIVEN an open page WHEN the plugin is applied again and again THEN none of its old code stays", async () => {
	const folder = await mkdtemp(join(tmpdir(), "roam-copy-questions-"));
	try {
		const report = await hotSwapProbe({ lane: "idle", plugins: [await copyWithoutNodeModules(folder)] }, context);

		assert.deepEqual([...report.retained, ...report.applyFailures], [], report.text);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});
