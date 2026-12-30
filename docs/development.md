# Development

Notes for anyone who wants to change the mod. The working rules are in [CLAUDE.md](../CLAUDE.md).

## Structure

| Path | Contents |
|---|---|
| `.claude-plugin/plugin.json` | Name, version and language option. |
| `.claude-plugin/marketplace.json` | Lets you install the mod straight from the repository. |
| `hooks/register.tsx` | Entry point: welcome screen, messages, tools and duration of each turn. |
| `hooks/sidebar.tsx` | Side panel, commands and the data it shows (Git, MCP, context). |
| `hooks/prompt.tsx` | Prompt area and the lines below it. |
| `hooks/stage.ts`, `mascot.tsx` | The mascot's routine and its clock. |
| `hooks/queue.ts` | Queued messages. |
| `hooks/agents.ts` | `/subagents`. |
| `hooks/timeline.tsx` | `/timeline`: list of messages and jump to each one. |
| `hooks/heading.tsx` | Git and MCP headings, which open when clicked. |
| `hooks/gauge.tsx`, `ruler.tsx`, `pulse.tsx` | Width gauges and waiting animation. |
| `hooks/look.ts`, `texts.ts`, `tools.ts` | Colors and logo, texts in both languages and side-effect-free functions. |
| `themes/cedalion.json` | Terminal theme. |
| `types/index.d.ts` | Values the mod keeps during the session. |
| `tests/` | Tests. |
| `tools/` | Captures of a real session and mascot sheet. |

## Trying a change

```
claude --plugin-dir .        # session with this folder's mod, without installing it
claude plugin test .         # tests
claude plugin validate .     # what Claude Code would reject
```

The first time it is loaded with `--plugin-dir`, Claude Code writes the types of its API to `.claude-plugin/types/` (ignored by Git). With them you can check the types: `npx -p typescript tsc -p .`

The tests don't catch visual glitches. That is what the tools are for (Windows, Python 3): they open a session in a simulated terminal and save each screen to `tools/out`:

```
cd tools
pip install -r requirements.txt
python capture.py panel 130 34 click=MCP wheel=6 size=95
node --experimental-strip-types mascot.mjs
python mascot.py
```

`python capture.py` without arguments explains the available steps. To try an installation from scratch, point `CLAUDE_CONFIG_DIR` to an empty folder.

## Publishing a version

1. Bump `version` in `.claude-plugin/plugin.json` and note the change in `CHANGELOG.md`.
2. Pass the tests, the validation and a real capture.
3. Install with `./install.ps1` and open a new session.
4. Once it is on `main`, tag the commit (`git tag -a v1.2.3 -m "cedalion 1.2.3"`, `git push origin v1.2.3`) and create the GitHub release with the `CHANGELOG.md` notes.

## Claude Code limits

Verified with 2.1.355. Only worth testing again with a new version.

- **Theme:** a mod can't choose a custom theme. `$.config.set`, `/config`, `/theme name` and a `settings.json` inside the plugin reject or ignore it. That is why the mod opens `/theme` once and `install.ps1` exists.
- **Panel line:** Claude Code draws it and it can't be fully covered. On hover it uses the `suggestion` color undimmed; with `#666666` it looks the same as at rest if the terminal's default text is `#cccccc`.
- **"Update installed" notice:** it is drawn above the text box and can't be moved or hidden.
- **Scrolling:** only one area per panel is allowed, which is why one list opens at a time.
- **Panel width:** unless the person asks for it, it is placed from 144 columns up, or from 110 if they have opened it before.
- **Mode:** Claude Code doesn't report which mode is active; it is inferred from the width of its label. `--permission-mode dontAsk` shows as "Auto".
- **Context limit:** until the first reply the model's limit is reported, not the real one.
- **Context after compacting:** `$.session.usage()` has no `tokens` until the next response, and `session.compact` skips user mods (`bypassed by cc-plugin-sec-default` in the debug log). The panel infers it: the figure of a measured conversation is gone without a `session.load`. The size Claude Code records after compacting leaves out the fixed part, so it isn't shown: the next response measured more than twice as much.
- **Usage limits:** a mod only gets those in the last response of this session (`$.session.usage()`, `session.measure`). Usage spent in another window or device shows up with the next response; there is no official way to ask for it, as `/usage` does.
- **Reload:** Claude Code watches the installed copy and reloads the mod in open sessions when it changes. Module variables start over; `$.state` stays. What must survive goes there (`savedChats`).
- **Commands:** they wait for the turn to end unless registered with `immediate: true`. Even then, the text they return isn't drawn until the turn ends, so it only suits those whose effect shows elsewhere (`/panel`, `/title`, `/timeline`).
- **Queue:** the reliable sign that a message was read is `turn.step`. `/` commands don't go through `prompt.submit` while queued.
- **Single events:** `session.start` and `session.load` can only be registered once per mod; they are in `sidebar.tsx`.
- **Jumping to a message:** `$.ui.scroll` to a row only works in response to the person's gesture (key, click). With a key it must be requested within 50 ms, so it goes before reading anything: with two reads in front, 18% were rejected. Only messages since the last compaction are known.
- **`/btw`** (2.1.358):
  - **Where it opens:** an internal plugin opens it with `btw-N` panels, and Claude Code docks them on the right, as tabs of ours. A mod can't ask for them above the text box or use the classic `/btw`: `presentation` is fixed, `$.command.run` is rejected from `command.run`, and denying `ui.open` leaves an error or a notice. That is why the panel steps aside. Below 110 columns it doesn't come back by itself: there, only a panel the person asked for is placed.
  - **Width:** a `ui.open` hook can change its `columns`: we ask for the panel's, so that the footer lines up and fits in the same windows. Only when it opens: another plugin's panel can't be closed, hidden or resized, and `$.command.run` of `/btw` from a mod doesn't toggle it (it prints the classic one's help). Its `ui.render` doesn't reach the mod, so the real width is inferred (`chatWidth`), and the mode row's comes from `StatusLine` in `columns`, because `viewport.columns` isn't enough. `StatusLine` doesn't accept `Client`.
  - **Closing and replacing:** when closed with `/btw`, the internal plugin keeps the chat (8 at most; after that, it continues in the last one) and reopens it with the next question, without `focus`; the mod answers those openings without passing them on. If one is open, the `command.run` hook first passes a bare `/btw` (`next` allows several calls) so that it closes. Only the ✕ or Ctrl+X X delete it.
  - **Classic version:** anyone who prefers the classic `/btw` can turn off `cc-plugin-btw@builtin` in `enabledPlugins`.
- **Automatic title:** it isn't generated for very short messages ("Hi", "Say: hi"); it arrives with the first longer message. Meanwhile, the panel shows the first message.
