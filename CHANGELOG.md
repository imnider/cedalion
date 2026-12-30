# Changelog

## 1.1.5 (2026-12-30)

- `/autocompact` updates the context limit in the panel right away, also while Claude is working, instead of when it finishes.

## 1.1.4 (2026-12-30)

- After compacting, the panel says "Session compacted" instead of showing the context at 0%, until the next reply measures it. A resumed conversation without a figure says "Not measured yet".
- After `/clear`, the context limit in the panel stays the real one instead of jumping to the model's maximum.

## 1.1.3 (2026-12-30)

- Each branch in the Git section of the panel has a small branch mark next to its name. It is drawn with plain terminal lines, so it needs no special font and never turns into an emoji.

## 1.1.2 (2026-12-30)

- `/panel` and `/title` run right away while Claude is working, instead of waiting for it to finish.
- The usage limits in the panel update as soon as Claude Code reports them, and the time left keeps counting down while you are idle.
- Updating the plugin with a session open no longer brings back the `/btw` questions you had closed.
- The confirmations of `/panel` and `/title` are only for you: Claude doesn't read them.

## 1.1.1 (2026-12-30)

- `/btw` no longer opens as a tab of the panel: the panel steps aside while a side question is open and comes back when you close it. The folder and version stay below the side question, with a reminder of how to get the panel back.
- Closing `/btw` really puts the side question away: the next one opens on its own instead of next to the old ones, also if one was still open. `/btw` alone brings back the last one.

## 1.1.0 (2026-12-29)

- `/timeline`: list the messages you have sent and go back to any of them with the arrow keys or a click.

## 1.0.1 (2026-12-22)

- The panel's title shows up during the first reply instead of when it ends, and follows `/resume` and `/clear`.
- Claude Code gives no title to very short messages such as "hi": the panel shows your first message until there is one.

## 1.0.0 (2026-12-22)

First public release.

- Welcome screen with an animated companion.
- Side panel: session title, context used, usage limits, tasks, Git branches and active MCP servers. It hides itself when the window is too narrow.
- Prompt area with the mode and model below it, and queued messages shown in grey until Claude reads them.
- The "Cedalion" theme.
- Interface in English and Spanish.
- `/panel`, `/title`, `/lang` and `/subagents`.
