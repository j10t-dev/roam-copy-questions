// What every agent is told of the questions it asks. It is here and not with a list of questions, as agents ask anywhere.

import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { questionsPlugin } from "./plugin.ts";
import { ANSWERED_ON_A_PAGE, ASK_FOR_SEND } from "./prompt.ts";

export default defineFacet((host) => {
	contribute(host, questionsPlugin.id("agent"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({ name: questionsPlugin.id("asking"), sections: [ASK_FOR_SEND, ANSWERED_ON_A_PAGE] }),
		]);
	});
});
