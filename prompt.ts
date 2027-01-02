/** What every agent is told of the questions it asks: which answers must not hang on one press. */
export const ASK_FOR_SEND = {
	key: "answers-that-need-send",
	render: () => `# Questions whose answer can't be undone
In a question with choices and no steps, one press on a choice sends it at once, and nothing takes it back. So that no slip does harm, a question needs a Send button where any of its choices would have you do one of these:
- send something to other people, or publish it
- buy something
- delete something for good
- let somebody in, such as giving access
Add a line to such a question that only says: Asks for Send. It isn't shown. A press then only chooses, and a button with the name of the choice sends it, so let that name say what is done: "Send it to Ann". A question with steps has that button anyway.
Never do any of the four on the answer to a question that had neither that line nor steps: ask again with the line.`,
};

/** What every agent is told of a page of its own that a question shows. */
export const ANSWERED_ON_A_PAGE = {
	key: "answered-on-a-page",
	render: () => `# A page that answers its question
Where a question shows a widget of yours (picture: <its id>) and the person answers in that widget, let it answer the question too, so that they needn't do it twice. The first time they send you something there, its script calls this in place of pi.send, also where more could follow:
const answer = (text) => new Promise((done, fail) => { addEventListener("message", ({ source, data }) => { if (source === parent && data?.channel === "j10t.copy-questions" && data.kind === "answered") data.error ? fail(Error(data.error)) : done(); }); setTimeout(() => fail(Error("no reply")), 10000); parent.postMessage({ channel: "j10t.copy-questions", kind: "answer", text }, "*"); });
answer("21 cm").catch(() => pi.send("21 cm"));
You hear it once, as the answer to the question, which is then over everywhere: withdraw nothing. The name of one of its choices counts as that choice. What they send after that goes by pi.send. If you want more from them later, ask anew: never leave a question standing that they have answered. It works only right after a press or a key, and not where the question asks for Send.`,
};
