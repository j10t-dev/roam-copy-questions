import { CopyButton, type CopyButtonProps } from "@earendil-works/elanor-react";
import { CheckIcon, ErrorIcon } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";

const SHOWN_MS = 1500;
const SAID = { copied: <CheckIcon />, failed: <ErrorIcon /> };

/** Elanor's Copy button, also in a window of its own, whose clipboard is the one a press there may write to. */
export function Copy(props: CopyButtonProps & { readonly value: string }): ReactNode {
	const [said, setSaid] = useState<keyof typeof SAID>();
	const say = (what: keyof typeof SAID): void => {
		setSaid(what);
		setTimeout(() => setSaid(undefined), SHOWN_MS);
	};
	return (
		<CopyButton
			{...props}
			{...(said === undefined ? {} : { icon: SAID[said] })}
			data-copied={said}
			onClick={(event) => {
				const own = event.currentTarget.ownerDocument.defaultView;
				if (own === null || own === window) return;
				event.preventDefault();
				own.navigator.clipboard.writeText(props.value).then(
					() => say("copied"),
					() => say("failed"),
				);
			}}
			type="button"
		/>
	);
}
