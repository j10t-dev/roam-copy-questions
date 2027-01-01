# Copy questions

Lets a person answer an agent's question in their own words, also when it offers choices, and copy the question's text.
It works wherever Roam shows its question card: in a conversation, in the Inbox and in other plugins' lists.

![A question with two choices, and a written answer in the box under them](docs/box.png)

## Install

```sh
pi-roam plugin install git:github.com/j10t-dev/roam-copy-questions
```

## How it works

- **The box:** the form is this plugin's own, registered for Roam's question type. Writing marks the box, picking a
  choice keeps what was written, and what is marked is sent. The agent gets the words as the question's ordinary
  answer.
- **Keys in the box:** Enter sends what is written there, or the picked choice while the box is empty. Shift+Enter adds
  a line. On a touch screen Enter adds a line, as in Roam's own message box, and Submit sends. Ctrl+Enter (Cmd+Enter on
  a Mac) sends everywhere.
- **Roam's check:** Roam refuses an answer that is none of the choices. The server side replaces that one check. Who may
  answer, the length (up to 4,000 characters), the deadline and the first answer winning are still checked by Roam.
- **Copying:** Roam turns text selection off for its whole page. One style rule turns it on for questions.

## Limits

- It reaches into Roam 1.12 in three places that have no extension point, so a later Roam may undo any of them: the
  replaced check, Roam keeping the first of two forms registered for one question (this plugin's sorts before Roam's),
  and the marks the style rule goes by. Roam's own card then shows, or a written answer is refused with a message.
- Roam notes the form registered twice in the browser's console at each page load. Nothing shows on the page.
- The server takes a written answer to every question with choices until Roam restarts, also after this plugin is turned
  off. Only the page keeps the box to questions an agent asked: a plugin's own code may count on getting a choice.
- A question from a session the reader can't open has no box: Roam doesn't say then that an agent asked it.
- What was written and not sent is kept until the page is reloaded or this plugin is updated.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

The tests open pages in Chrome or Chromium.

The box follows Free answer by Mirko Bozzetto: see [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES).
