# Copy questions

Lets a person answer an agent's question in their own words, also when it offers choices, and lets a question carry steps
to tick off, commands to copy and a picture. It works wherever Roam shows its question card: in a conversation, in the Inbox and in other plugins' lists.

![A question with two choices, each a block to press, and the droid of the workspace beside the agent's pick](docs/box.png)

## Install

```sh
pi-roam plugin install git:github.com/j10t-dev/roam-copy-questions
```

## How it works

- **The box:** the form is this plugin's own, registered for Roam's question type. Writing marks the box, picking a
  choice keeps what was written, and what is marked is sent. The agent gets the words as the question's ordinary
  answer.
- **Keys in the box:** Enter sends what is written there, or the picked choice while the box is empty. Shift+Enter adds
  a line. On a touch screen Enter adds a line, as in Roam's own message box, and the button sends. Ctrl+Enter (Cmd+Enter on
  a Mac) sends everywhere.
- **Steps, commands, pictures:** the agent asks with Roam's own tool, and the form reads the question's lines:

  ```text
  Does the new build start?
  1. Open a terminal.
  2. Run this:
  $ pi-roam --version
  picture: <the id of a widget, document or board made in the asking session>
  ```

  The first line is the question, and the others stand under it. `1. …` is a step to tick off, `$ …` a command with a Copy button, and a picture shows
  in the card with a button that opens it. Steps without choices get **Done** and **It didn't work**,
  and the agent is told which steps were ticked when only some were.
- **Choices:** a choice's first line is its name. `Then: …` says what the agent does once it is picked, and its other
  lines are a note, both in grey. One that ends in `(recommended)` is the agent's pick: under a thin line it says "My pick",
  with the reason from the line `Why: …`. Where the plugin Your move offers the droid of the workspace, it stands beside
  that. The agent gets the choice's name and its line `Then: …`, without the mark, the reason and
  the other facts, as Roam shows people the answer as it is. Where two choices have the same name, it gets the whole choice.
- **Another chat or workspace:** `[its name](its id)` in a line is a link that opens it on the page itself.
- **One press:** where the answer is one of a few and there are no steps to do first, each choice is a block, and a press
  on it sends it. A drag over its words selects them, and a link or Copy button in it works as anywhere. The block then
  says "Sent" and its name until the question goes, and in a chat at a computer the caret stands in the chat's message
  box, for a word after it. With steps, a choice is picked first and sent with the button.
- **Asks for Send:** a question with this line, which isn't shown, has the same blocks, but a press only chooses, and a
  second press takes that back. The button then sends. It is for answers that send something to others, buy, delete for
  good or let somebody in. Every agent is told so in its prompt, and that it does none of these on an answer without it.
- **A choice and words:** what is written in the box goes with the choice, under it as `In my words: …`. While there is
  something in the box, each block says "with your words". Send and Enter beside the blocks send the words alone.
- **The button** says what it sends: **Send: ** and the name of the choice picked.
- **Answered on a page:** a widget that the question shows (`picture: <its id>`) can answer it, as the person who pressed
  there: the question is over everywhere at once and the agent hears it once. The widget posts
  `{ channel: "j10t.copy-questions", kind: "answer", id, request, text }` to its parent window and hears `{ kind: "answered", id }`,
  with `error` if it wasn't taken: `not-pressed` (it counts only right after a press or a key in that widget), `no-question`,
  `on-the-card` (the question asks for Send), `too-long` or `failed`. Without `request` it is for the
  question whose card it stands in, else the newest that shows it. The name of a choice counts as that choice; other
  words reach the agent as `On the page: …`. With `{ kind: "watch", request }` it hears how the question stands, now and
  at each change: `{ kind: "question", state, request, said }`, where `state` is `open`, `answered`, `over` or `none`, so
  that it stops asking once it was answered in the chat. Every agent is told in its prompt.
- **Once answered,** the card in the chat shows the answer alone, and the rest under "Show the question", unless it has a
  command, which may still be copied.
- **Where a chat opens:** Roam opens every chat at its end, which can leave the heading of a tall question above the
  screen. Then the chat is opened at the question instead, as a link to that message opens it. It is left alone once the
  person touched the page, and when they come Back to it.
- **Pin** ([picture](docs/pinned.png)): a question with steps has this button. The question then floats over Roam on
  every page, also over its dialogs and after the page is loaded again, until it is answered, withdrawn or closed. What
  is ticked and written is the same there and in its card. Drag it by its top line; press that line to make it one line
  with the next step to tick off. It moves aside for the message box, an open list and the field a person types in, and
  takes no key. A press on a link to another page of Roam pins its question by itself; one to the chat they are in doesn't. While the question's own steps are on screen the pinned
  copy steps aside, except right after **Pin** is pressed. One question at a time.
- **Pop out:** moves it to a window of its own, for steps on other websites. Firefox (from 151) and Chrome (from 116) on
  a computer keep that window above all others. Closing it, or loading Roam's page again, puts the question back in
  the page.
- **On a phone** it is one line with the next step beside the message box, and opens with a tap.
- **Later** puts the question off until a time. Your move offers it; without that plugin it isn't there.
- **Not needed any more** declines the question, which the agent is told. As that can't be undone, a press on it only asks: "End this
  question?" stands in place of the buttons, with **Keep it** and **End it**. A press anywhere else on the page
  keeps the question. The second press of a double one does nothing, neither there nor on the buttons that come back.
- **What was asked,** where Roam shows it without the form, as in grey under an answer, is the question's first line, without the
  lines for steps, commands and pictures. The server side replaces the function of Roam's that says it; if a later Roam has
  none, or it is asked about something else, Roam's own words stand.
- **Roam's check:** Roam refuses an answer that is none of the choices. The server side replaces that one check. Who may
  answer, the length (up to 4,000 characters), the deadline and the first answer winning are still checked by Roam.
- **Copying:** Roam turns text selection off for its whole page. This plugin turns it on for questions, wherever its form
  is drawn. A drag over a step or a choice selects its words, and a press still ticks or picks it. A web address opens in
  a new tab and has a Copy button, and so has a path in backticks, which is a file's chip where Roam knows its folder (in
  a chat).

## Limits

- It reaches into Roam 1.12 in four places that have no extension point, so a later Roam may undo any of them: the
  replaced check, the replaced words for what was asked, Roam keeping the first of two forms registered for one question (this plugin's sorts before Roam's),
  and the marks the style rule goes by. Roam's own card then shows, or a written answer is refused with a message.
- Roam notes the form registered twice in the browser's console at each page load. Nothing shows on the page.
- The server takes a written answer to every question with choices until Roam restarts, also after this plugin is turned
  off. Only the page keeps the box to questions an agent asked: a plugin's own code may count on getting a choice.
- A question from a session the reader can't open has no box: Roam doesn't say then that an agent asked it.
- In Chrome a drag can't begin on a web address, as on any link: begin beside it, or press Copy.
- **Decline** behind ⋯ in Roam's Inbox is Roam's own: it declines without asking, and has **Undo** for five seconds.
- The reason an agent gives is drawn by Roam: it can be selected, but an address in it is no link.
- Without this plugin, a question with steps shows as plain text.
- What was written or ticked and not sent is kept in this browser until the question is over. Another browser, and
  another tab until its page is loaded again, doesn't have it.
- A browser can only ask for a window to stay on top. On Linux the desktop decides, and one that tiles windows tiles this
  one unless told otherwise. Firefox names it "Roam pinned steps — Mozilla Firefox", but only after it has opened, so
  a rule that looks at new windows misses it; in Hyprland, float and pin it on `window.title`. Chrome names it after
  Roam's page, "Pi Roam". Browsers without such windows, Safari for one, have no **Pop out**.
- The heading of a tall question stands a quarter of the way down, where Roam puts a message a link names. Only the newest
  30 rows of a chat are drawn as it opens: a question further up is not looked for.
- More that it takes from Roam 1.12's insides: the marks of a chat's list and of its chats app, the mark of the message box it moves aside for, and that Roam's
  dialogs leave live regions of the page usable, as which the panel is marked.
- A page an agent made isn't drawn in the popped out window, as Roam listens to such a page in its own window alone. Its
  card stands there and opens it in Roam.
- The popped out window closes when Roam's page is closed or loaded again.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
git config core.hooksPath scripts/hooks   # once: a push then runs the check and the tests, and stops if one fails
```

The tests open pages in Chrome or Chromium.

The box follows Free answer by Mirko Bozzetto: see [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES).
