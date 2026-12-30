# cedalion

**A side panel, a warm theme and a small animated companion for the [Claude Code](https://code.claude.com) terminal.**

[Español](README.es.md)

![The welcome screen with the side panel](docs/screenshot.png)

> When the giant Orion lost his sight, he set young Cedalion on his shoulders to guide him towards the sun. This one sits beside Claude and tells you where you are.

It only changes what you see. Claude works exactly as before.

## Install

You need **Claude Code 2.1.355 or later**. Check yours with `claude --version`.

**1.** Open Claude Code and paste this:

```
/plugin install cedalion --marketplace imnider/cedalion
```

**2.** Answer the questions:

| It asks | Answer |
|---|---|
| Add marketplace? | `y` |
| Where to install it | The first option, your user, so it works in every project |
| Language | `en` or `es` |

**3.** Close Claude Code and open it again. The theme picker opens once: choose **Cedalion**.

That's it. You should see the companion walking in and the panel on the right.

> **Why do I have to pick the theme?** Claude Code doesn't let a plugin choose a custom theme for you. It is asked only once.

### Windows: install with a script

It copies the plugin and selects the theme in one go. It needs Git and [PowerShell 7](https://learn.microsoft.com/powershell/scripting/install/installing-powershell-on-windows). Use this **or** the steps above, not both.

```powershell
git clone https://github.com/imnider/cedalion.git
cd cedalion
./install.ps1
```

| Option | What it does |
|---|---|
| `-Language es` | Interface in Spanish |
| `-Config "$HOME\.claude-other"` | Install into another configuration folder |
| `-NoTheme` | Keep your current theme |

Your previous settings are saved as `settings.json.before-cedalion`.

### Update

**It doesn't update by itself** unless you turn that on, because Claude Code leaves it off for plugins like this one.

- **Automatic** (installed with `/plugin`): run `/plugin`, open the **Marketplaces** tab, select `cedalion` and turn on auto-update. You do it once.
- **By hand** (installed with `/plugin`): run these two commands in your terminal, outside Claude Code:

  ```
  claude plugin marketplace update cedalion
  claude plugin update cedalion@cedalion
  ```

- **Installed with the script**: run `git pull` and `./install.ps1` again. This one is always by hand.

Then open a new session. The [changelog](CHANGELOG.md) lists what each version brings.

### Uninstall

- Installed with `/plugin`: run `/plugin` and uninstall cedalion there.
- Installed with the script: delete the `skills/cedalion` folder inside your configuration folder (`~/.claude` by default).

Then choose another theme with `/theme`.

## Something doesn't look right?

**The panel doesn't show.** It needs the fullscreen interface: type `/tui fullscreen`. It also needs a window about 111 columns wide. On a new install, windows under 144 columns show it after your first message. You can always open it with `/panel`.

**It opens with another theme.** The project's settings win over yours. If the folder you open has a `.claude/settings.json` with a `"theme"` line, remove that line. This also happens when you use `CLAUDE_CONFIG_DIR` and open Claude Code in your home folder.

**The context limit changes after the first reply.** Claude Code only reports the real limit once it has replied. cedalion remembers it for your next sessions with that model.

**The usage limits don't match `/usage`.** The panel shows the ones that came with Claude's last reply in this session. What you spend in another window or device shows up with the next reply.

**The selected option in menus is dark grey.** Claude Code uses the same colour for the panel's edge when the pointer is over it, and this keeps that edge steady. To change it, edit `suggestion` in `themes/cedalion.json`.

Anything else? [Open an issue](https://github.com/imnider/cedalion/issues).

## What you get

- **Panel** with the session title, context used, usage limits, tasks, Git branches and active MCP servers. It hides when the window gets narrow and comes back when there is room.
- **Git for several repositories**: if you open a folder that contains other repositories, you see the branch of each one.
- **The real context limit**, the one at which your conversation gets compacted, not just the model's maximum.
- **Queued messages** stay grey until Claude reads them.
- **A companion** that walks in, waves, thinks, dances, juggles and falls asleep.

![The companion](docs/mascot.gif)

| Command | What it does |
|---|---|
| `/panel` | Show or hide the panel |
| `/timeline` | Go back to an earlier message |
| `/title name` | Rename the panel's title; without a name, back to automatic |
| `/lang en` or `/lang es` | Change the language |
| `/subagents` | List the available subagents, project and global ones apart |

`/timeline` lists the messages you have sent. Move with ↑ ↓ and the conversation follows; Enter stays there and Esc closes the list. You can also click a message. If the conversation was compacted, the list starts at that point.

While a `/btw` side question is open, the panel steps aside and the folder and version stay at the bottom; it comes back when you close it (`/btw` again, or Ctrl+X X). In windows under 110 columns, bring it back with `/panel`. A new side question takes the place of the one before, open or closed; `/btw` alone reopens the last one. After eight in a conversation, new questions continue in the last one.

Click **Git** or **MCP** in the panel to open or close each list, and scroll with the mouse wheel.

## Good to know

- Tested on Windows 11 with Windows Terminal. Reports from macOS and Linux are welcome.
- To change the code, start with [docs/development.md](docs/development.md).

## Credits

The idea came from my beautiful, smart, spectacular and diva girlfriend, [@julsmagical](https://github.com/julsmagical).

[MIT](LICENSE). Inspired by [OpenCode](https://opencode.ai). Not affiliated with OpenCode or Anthropic; Claude is a trademark of Anthropic.
