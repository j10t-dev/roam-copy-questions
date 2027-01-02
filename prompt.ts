/** What every agent is told of the questions it asks: which answers must not hang on one press. */
export const ASK_FOR_SEND = {
	key: "answers-that-need-send",
	render: () => `# Questions whose answer can't be undone
In a question with choices and no steps, one press on a choice sends it at once, and nothing takes it back. So that no slip does harm, a question needs a Send button where any of its choices would have you do one of these:
- send something to other people, or publish it
- buy something
- delete something for good
- let somebody in, such as giving access
Add a line to such a question that only says: Asks for Send. It isn't shown. A press then only chooses, and the person sends it with the button. A question with steps has that button anyway.
Never do any of the four on the answer to a question that had neither that line nor steps: ask again with the line.`,
};
