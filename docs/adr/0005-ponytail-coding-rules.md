# 0005. Follow the Ponytail coding rules

Date: 2026-12-30 · Status: Accepted

## Context
Claude writes almost all of this project's code, and Scott isn't a developer, so he can't easily spot code that is bigger or more elaborate than it needs to be. Bigger code is harder to check and easier to break. Ponytail (github.com/DietrichGebert/ponytail, MIT license) is a short set of rules for AI coding agents that pushes the other way: the smallest change that fully works. Pale Blue and other projects of Scott's already use it.

## Decision
Keep Ponytail's rules, unchanged and credited, in `docs/PONYTAIL.md`, and have `CLAUDE.md` load that file into every Claude Code session. Where the two differ, `CLAUDE.md` wins. We use only the rules, not Ponytail's plugin. The same file is in the Mac app (`bearhenson/life-on-shuffle`).

## Consequences
- Changes should come out smaller, reuse more of what's already here, and end with a line or two on what was skipped and any risk.
- New logic gets a small check.
- `AGENTS.md` stays the Codex entry point. It sends Codex to `CLAUDE.md`, so Codex is pointed at the same rules.
- `docs/PONYTAIL.md` is only ever updated by copying a newer Ponytail, never edited by hand.
- Ponytail's "skip what nobody asked for" never covers this project's own rules: README, CHANGELOG, decision records and Notion stay part of every change.
