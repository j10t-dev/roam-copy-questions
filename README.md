# Copy questions

Lets people select and copy the text of the questions agents ask: the question, its reason, its choices and the answer
given. It works in a conversation, in the Inbox and in the lists of plugins that show Roam's own question card.

Roam turns text selection off for its whole page, and its question card doesn't turn it on again. This plugin is one
style rule that does. It finds the card by Roam 1.12's own marks; if a later Roam renames them, the text stops being
selectable and nothing else changes.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```

The test opens a page in Chrome or Chromium.
