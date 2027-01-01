// Whether a press on a link takes the person away from where they read the question.
import assert from "node:assert/strict";
import { it } from "node:test";
import { leadsAway } from "../leads-away.ts";

const PI = "01a2cf56-6a35-7504-8fa2-c056d95103dc";
const SHOP = "01a2cf7f-3a65-7669-b659-f100d173cc8e";
const CHAT = "01a2d1e0-991f-733b-8f3d-c81c095aae20";
const OTHER = "01a2d1a1-4d1f-733b-8f3d-5d896ff43d17";
const ROAM = "https://roam.example";
const inChat = `${ROAM}/w/${PI}/${SHOP}/${CHAT}?app=pi.coding.app`;

for (const { here, link, away } of [
	{ here: inChat, link: `/at/w/${CHAT}`, away: false },
	{ here: inChat, link: `/w/${PI}/${SHOP}/${CHAT}`, away: false },
	{ here: `${ROAM}/w/${PI}/${SHOP}/${CHAT}/~side/list`, link: `/at/w/${CHAT}`, away: false },
	{ here: inChat, link: `/at/w/${OTHER}`, away: true },
	{ here: inChat, link: `/at/w/${SHOP}`, away: true },
	{ here: inChat, link: "/", away: true },
	{ here: inChat, link: `/w/${PI}/${SHOP}/${CHAT}/t/${OTHER}`, away: true },
	{ here: `${ROAM}/w/${PI}/~inbox`, link: `/at/w/${CHAT}`, away: true },
	{ here: `${ROAM}/w/${PI}/${SHOP}/${CHAT}/~inbox/${OTHER}`, link: `/at/w/${CHAT}`, away: true },
])
	it(`GIVEN the page ${here.replace(ROAM, "")} WHEN ${link} is pressed THEN it ${away ? "leads away" : "stays"}`, () => {
		assert.equal(leadsAway(link, here), away);
	});
