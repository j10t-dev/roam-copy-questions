// Turns text selection on for questions, by a class on the page that the rule in web.module.css starts from.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import styles from "./web.module.css";

export default defineFacet((_host, self) => {
	pageHold(self, SelectableQuestions);
});

function SelectableQuestions() {
	useLayoutEffect(() => {
		const { classList } = document.documentElement;
		classList.add(styles.selectable);
		return () => classList.remove(styles.selectable);
	}, []);
	return null;
}
