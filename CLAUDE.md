# cedalion

A Claude Code mod that only changes what you see in the terminal. The repository is public.

## Before calling a change done
1. `claude plugin test .` and `claude plugin validate .` without errors.
2. Type check with `npx -p typescript tsc -p .` (the types appear after opening `claude --plugin-dir .` once).
3. A real capture with `tools/capture.py`: the tests don't catch visual glitches.

## Rules
- All visible text goes in `hooks/texts.ts`, in English and Spanish.
- English is the default language. `README.md` and `README.es.md` say the same thing: change them together.
- Code comments, test names, commits and `docs/development.md` are in English.
- Every version bumps `version` in `.claude-plugin/plugin.json`, is noted in `CHANGELOG.md` and gets a `vX.Y.Z` tag and a GitHub release.
- No personal or company data: no paths, branches, emails or usage figures. Public captures are made with `EXAMPLE=1` and a sample folder.
- "Claude" and "OpenCode" are other people's trademarks: they don't go in the name, the theme or the commands.
- The mod doesn't write to the person's settings. If Claude Code rejects something, look for another official way; only `install.ps1`, which the person runs, touches `settings.json`.

## Before trying again
`docs/development.md` lists the Claude Code limits already verified. Don't repeat those attempts unless there is a new version.
