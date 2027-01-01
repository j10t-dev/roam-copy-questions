// A question pinned: a panel over Roam that stays while the person goes where its steps lead.

import { Button, Checkbox, IconButton, Link } from "@earendil-works/elanor-react";
import {
	bool,
	checkValue,
	int,
	nullable,
	obj,
	Question,
	type RequestId,
	type RequestView,
	type Schema,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	CloseIcon,
	createPortal,
	ExpandLessIcon,
	ExpandMoreIcon,
	KeepIcon,
	OpenInNewIcon,
	RequestSheet,
	slotOf,
	useHost,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type ComponentProps,
	createContext,
	type MouseEvent,
	type PointerEvent,
	type ReactNode,
	type RefObject,
	use,
	useEffect,
	useRef,
	useState,
} from "react";
import { DraftSlot } from "./draft.ts";
import { messages } from "./messages.ts";
import { canOpenOwnWindow, followInRoam, openOwnWindow } from "./own-window.ts";
import styles from "./pinned.module.css";
import { readLine, readQuestion } from "./question-text.ts";
import { useOnScreen } from "./use-on-screen.ts";
import { type Place, usePlace } from "./use-place.ts";
import { questionsWeb } from "./web-plugin.ts";

/** The question pinned. `at`: where the person put its panel; the window's lower right corner until then. */
// Cast: an id this page pinned; one that names nothing any more is let go.
const Pinned = obj({
	request: str() as Schema<RequestId>,
	small: bool(),
	at: nullable(obj({ left: int(), top: int() })),
});
type Pinned = Static<typeof Pinned>;

const PinnedSlot = questionsWeb.pageSlot<Pinned | null>("pinned", {
	initial: null,
	stored: { version: 1, schema: nullable(Pinned) },
});

/**
 * The question whose Pin was just pressed: its panel shows at once, also beside the question itself. Else the panel is
 * there only while the question's own steps aren't on screen.
 */
const JustPinnedSlot = questionsWeb.pageSlot<string | null>("just-pinned", { initial: null });

/** Whether `request` is pinned, and what pins it or lets it go. */
export function usePinned(request: RequestId): readonly [boolean, (pin: boolean) => void] {
	const [pinned, setPinned] = usePageSlot(PinnedSlot);
	const isPhone = useNarrowViewport();
	const isPinned = pinned?.request === request;
	return [
		isPinned,
		// On a phone it starts as one line, and is one again after each press that leads elsewhere: whole, it hides the page.
		(pin) =>
			setPinned(pin ? { request, small: isPhone || (isPinned && pinned.small), at: pinned?.at ?? null } : null),
	];
}

/** Whether what draws is in the panel itself. */
const InPanel = createContext(false);

/** The button on a question that pins it. */
export function PinButton({ request }: { readonly request: RequestId }): ReactNode {
	const { t } = useMessages(messages);
	const [pinned, pin] = usePinned(request);
	const [, setJustPinned] = usePageSlot(JustPinnedSlot);
	if (use(InPanel)) return null;
	return (
		<Button
			aria-pressed={pinned}
			className={styles.pin}
			data-question-pin=""
			hierarchy="tertiary"
			iconStart={<KeepIcon />}
			title={t("pinHint")}
			onClick={() => {
				setJustPinned(pinned ? null : request);
				pin(!pinned);
			}}
			type="button"
		>
			{t(pinned ? "pinned" : "pin")}
		</Button>
	);
}

/** The panel, on every page while a question is pinned, or the window of its own it was popped out to. */
export function PinnedPanel(): ReactNode {
	const [pinned, setPinned] = usePageSlot(PinnedSlot);
	const [popped, setPopped] = useState<Window>();
	const request = pinned?.request;
	// Also when this code goes: nothing would draw in that window any more.
	useEffect(() => (request === undefined ? popped?.close() : () => popped?.close()), [request, popped]);
	if (pinned === null) return null;
	const panel = (
		<Panel
			isPopped={popped !== undefined}
			pinned={pinned}
			key={pinned.request}
			onPopOut={() => void openOwnWindow(() => setPopped(undefined)).then(setPopped)}
			setPinned={setPinned}
		/>
	);
	return createPortal(panel, (popped ?? window).document.body);
}

type PanelProps = {
	readonly pinned: Pinned;
	readonly setPinned: (pinned: Pinned | null) => void;
	readonly isPopped: boolean;
	readonly onPopOut: () => void;
};

function Panel(props: PanelProps): ReactNode {
	const { pinned, setPinned, isPopped } = props;
	const state = useRequest(pinned.request);
	const draft = slotOf(useHost(), DraftSlot, pinned.request);
	const { shown, unavailable, failed } = state;
	const isOver = unavailable || (shown !== undefined && !isOpen(shown));
	useEffect(() => {
		if (!isOver) return;
		draft.remove();
		setPinned(null);
	}, [isOver, draft, setPinned]);
	const isOnScreen = useOnScreen(pinned.request);
	const [justPinned, setJustPinned] = usePageSlot(JustPinnedSlot);
	useEffect(() => {
		if (!isOnScreen) setJustPinned(null);
	}, [isOnScreen, setJustPinned]);
	if (isOver || (shown === undefined && !failed)) return null;
	if (!isPopped && isOnScreen && justPinned !== pinned.request) return null;
	const whole = <WholeQuestion request={pinned.request} state={state} />;
	return isPopped ? (
		<OwnWindow>{whole}</OwnWindow>
	) : (
		<FloatingPanel {...props} shown={shown}>
			{whole}
		</FloatingPanel>
	);
}

/** In a window of its own, which the browser moves and closes. */
function OwnWindow({ children }: { readonly children: ReactNode }): ReactNode {
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: only what a press on a link in it does is caught
		// biome-ignore lint/a11y/useKeyWithClickEvents: a key on a link clicks it
		<div className={styles.popped} data-question-popped="" onClick={followInRoam}>
			{children}
		</div>
	);
}

function FloatingPanel({
	pinned,
	setPinned,
	onPopOut,
	shown,
	children,
}: PanelProps & { readonly shown: RequestView | undefined; readonly children: ReactNode }): ReactNode {
	const { t } = useMessages(messages);
	const isPhone = useNarrowViewport();
	const panel = useRef<HTMLElement>(null);
	const place = usePlace(panel, isPhone ? null : pinned.at, pinned.small);
	const handle = useHandle(panel, {
		onPut: (at) => setPinned({ ...pinned, at }),
		onPress: () => setPinned({ ...pinned, small: !pinned.small }),
	});
	return (
		// Live regions are what Roam's dialogs leave usable while they are open; `off`: nothing is read out.
		<section
			aria-label={t("pinned")}
			aria-live="off"
			className={styles.panel}
			data-question-pinned=""
			data-small={pinned.small ? "" : undefined}
			ref={panel}
			style={place}
		>
			<div className={styles.head}>
				<div className={styles.handle} data-question-handle="" {...handle}>
					{shown && <Progress request={pinned.request} small={pinned.small} view={shown} />}
				</div>
				<IconButton
					aria-expanded={!pinned.small}
					aria-label={t(pinned.small ? "showAll" : "showNextOnly")}
					data-question-fold=""
					density="compact"
					hierarchy="tertiary"
					onClick={() => setPinned({ ...pinned, small: !pinned.small })}
				>
					{pinned.small ? <ExpandLessIcon /> : <ExpandMoreIcon />}
				</IconButton>
				{canOpenOwnWindow() && (
					<IconButton
						aria-label={t("popOut")}
						data-question-pop-out=""
						density="compact"
						hierarchy="tertiary"
						onClick={onPopOut}
						title={t("popOut")}
					>
						<OpenInNewIcon />
					</IconButton>
				)}
				<IconButton aria-label={t("close")} density="compact" hierarchy="tertiary" onClick={() => setPinned(null)}>
					<CloseIcon />
				</IconButton>
			</div>
			{(!pinned.small || shown === undefined) && <div className={styles.body}>{children}</div>}
		</section>
	);
}

/** The question as its card has it, with the way back to where it was asked. Where it can't be read, a way to try again. */
function WholeQuestion({
	request,
	state,
}: {
	readonly request: RequestId;
	readonly state: ReturnType<typeof useRequest>;
}): ReactNode {
	const { t } = useMessages(messages);
	const [, pin] = usePinned(request);
	const asked = state.shown && whereAsked(state.shown);
	return (
		<InPanel value={true}>
			<RequestSheet
				requester={
					asked && (
						<TranscriptEntryLink {...asked}>
							{(href) => (
								<Link href={href} onClick={() => pin(true)}>
									{t("toChat")}
								</Link>
							)}
						</TranscriptEntryLink>
					)
				}
				state={state}
			/>
			{state.failed && (
				<Button hierarchy="secondary" onClick={state.retry}>
					{t("tryAgain")}
				</Button>
			)}
		</InPanel>
	);
}

/** The message that asked, as links name it. */
function whereAsked({ conversation: asked }: RequestView): Omit<Asked, "children"> | undefined {
	if (asked?.entry === undefined) return undefined;
	const { session, key: conversation } = asked;
	const entry = Number(asked.entry);
	if (checkValue(ConversationKey, conversation) !== undefined || !Number.isSafeInteger(entry)) return undefined;
	// Casts: both are checked just above.
	return { session, conversation: conversation as Asked["conversation"], entry: entry as Asked["entry"] };
}

type Asked = ComponentProps<typeof TranscriptEntryLink>;

/** Which step comes next, and while the panel is small its words, to tick off. */
function Progress({
	request,
	view,
	small,
}: {
	readonly request: RequestId;
	readonly view: RequestView;
	readonly small: boolean;
}) {
	const { t } = useMessages(messages);
	const [draft, setDraft] = usePageSlot(DraftSlot, request);
	const steps = stepsOf(view);
	const next = steps.findIndex(({ at }) => !draft.ticked.includes(at));
	const step = steps[next];
	return (
		<>
			<span className={styles.count}>{t("step", step === undefined ? steps.length : next + 1, steps.length)}</span>
			{small && step !== undefined && (
				<Checkbox.Root
					aria-label={step.text}
					checked={false}
					onCheckedChange={() => setDraft({ ...draft, ticked: [...draft.ticked, step.at] })}
				>
					<Checkbox.Indicator />
				</Checkbox.Root>
			)}
			{small && <span className={styles.line}>{step === undefined ? t("allDone") : step.text}</span>}
		</>
	);
}

function stepsOf({ type, input }: RequestView): readonly { readonly at: number; readonly text: string }[] {
	if (type !== Question.name || checkValue(Question.input, input) !== undefined) return [];
	const { question } = input as Static<typeof Question.input>;
	return readQuestion(question).parts.flatMap((part, at) =>
		part.kind === "step" ? [{ at, text: readLine(part.text) }] : [],
	);
}

function isOpen({ outcome, youAnswered, youDeclined }: RequestView): boolean {
	return outcome === null && !youAnswered && !youDeclined;
}

/** What makes an element the panel's handle: a drag on it says where the panel is now, and a press without one is told. */
function useHandle(
	panel: RefObject<HTMLElement | null>,
	{ onPut, onPress }: { readonly onPut: (at: Place) => void; readonly onPress: () => void },
) {
	const [grip, setGrip] = useState<Grip>();
	return {
		onPointerDown: ({ button, target, pointerId, clientX, clientY }: PointerEvent<HTMLElement>) => {
			if (button !== 0 || (target as Element).closest("[role=checkbox]") !== null) return;
			const box = panel.current!.getBoundingClientRect();
			setGrip({ pointer: pointerId, x: clientX, y: clientY, left: box.left, top: box.top, moved: false });
		},
		// A drag selects nothing, and the caret stays where it was. Captured only now: Chrome sends this event elsewhere
		// once the pointer is. A finger's is captured by itself.
		onMouseDown: (event: MouseEvent<HTMLElement>) => {
			event.preventDefault();
			if (grip !== undefined) event.currentTarget.setPointerCapture(grip.pointer);
		},
		onPointerMove: ({ clientX, clientY }: PointerEvent<HTMLElement>) => {
			if (grip === undefined) return;
			const by = { x: clientX - grip.x, y: clientY - grip.y };
			if (!grip.moved && Math.hypot(by.x, by.y) < A_DRAG) return;
			if (!grip.moved) setGrip({ ...grip, moved: true });
			onPut({ left: Math.round(grip.left + by.x), top: Math.round(grip.top + by.y) });
		},
		onPointerUp: () => {
			if (grip?.moved === false) onPress();
			setGrip(undefined);
		},
		onPointerCancel: () => setGrip(undefined),
	};
}

/** Where a press began, where the panel was then, and whether it became a drag. */
type Grip = Place & { readonly pointer: number; readonly x: number; readonly y: number; readonly moved: boolean };

/** How far a pointer goes, in CSS pixels, before its press is a drag. */
const A_DRAG = 4;
