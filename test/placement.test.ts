import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { placed } from "../placement.ts";

const WINDOW = { width: 1000, height: 800 };
const PANEL = { width: 300, height: 200 };

describe("where the panel stands", () => {
	for (const { what, wanted, free, place } of [
		{ what: "nothing in its way", wanted: { left: 600, top: 500 }, free: [], place: { left: 600, top: 500 } },
		{ what: "a place outside the window", wanted: { left: 5000, top: -40 }, free: [], place: { left: 688, top: 12 } },
		{
			what: "the message box under it",
			wanted: { left: 688, top: 588 },
			free: [{ left: 200, top: 700, width: 700, height: 90 }],
			place: { left: 688, top: 488 },
		},
		{
			what: "a menu beside the message box",
			wanted: { left: 688, top: 588 },
			free: [
				{ left: 200, top: 700, width: 700, height: 90 },
				{ left: 650, top: 300, width: 200, height: 380 },
			],
			place: { left: 688, top: 88 },
		},
		{
			what: "no free place at all",
			wanted: { left: 100, top: 100 },
			free: [{ left: 0, top: 0, width: 1000, height: 800 }],
			place: { left: 100, top: 100 },
		},
	])
		it(`GIVEN ${what} WHEN placed THEN it stands at ${place.left}, ${place.top}`, () => {
			assert.deepEqual(placed(PANEL, wanted, WINDOW, free), place);
		});
});
