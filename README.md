# pstack skills for Orca (community port)

[pstack](https://github.com/cursor/plugins/tree/main/pstack) is Lauren Tan's skill pack for rigorous agent work, written for Cursor. This plugin installs it for the agents you run in [Orca](https://github.com/stablyai/orca): Claude Code, Codex, Antigravity, Cursor and Grok. See [NOTICE.md](./NOTICE.md) for what is and is not changed.

Five skills by [Matt Pocock](https://github.com/mattpocock/skills) come with it, unchanged: `grilling` (interview before building), `diagnosing-bugs`, `writing-for-agents`, `research` and `wizard`. pstack has no equivalent for them. `deslop`, which pstack runs on the diff before each commit, comes from Cursor's `cursor-team-kit`, unchanged.

The five by Matt Pocock were picked after checking current vendor guidance and measured studies; his spec, ticket, TDD and review flow is left out because pstack covers that ground differently.

## What it does

- Skills are the same text as pstack. One file, [`adapter/orca.md`](./adapter/orca.md), maps the Cursor names in them to Orca.
- Work that a subagent hands back (code, review, judging) runs as an Orca worker through Orca's bundled `orchestration` skill, so a review panel can seat a different agent in each chair. Searching and reading stays with the agent you are talking to.
- Steps that need a Cursor-only feature, such as Automations or Bugbot, are skipped with one line.

## Install

```text
orca plugin install Tauri-EPO/pstack-orca
```

Orca asks you to approve it, because the plugin runs code. Then run **pstack: Install or update skills for my agents** from the command palette.

That copies pstack to `~/.pstack-orca` and writes one small stub per skill into each agent's skills folder. It only touches agents whose home folder exists and never overwrites a skill folder or link it did not create. Each stub records which skill it is for, so a stub you copy under another name is yours, and install, remove and the doctor leave it alone. Run again after an update, it also removes its own stub for a skill pstack no longer ships, and tries again one it could not remove the last time. **pstack: Remove skills from my agents** removes only the files it wrote and keeps `~/.pstack-orca/pstack-models.md`, your model choices.

After that first install the plugin keeps the skills at the version it ships. Its **pstack** item in Orca's status bar makes Orca start the plugin when Orca starts and after each update of the plugin (`orca plugin update`). When the plugin starts and `~/.pstack-orca` holds another version or another `docs/harness/orca.md`, it installs again by itself, for the agents that already have stubs. It never installs where you have not, and never after you removed the skills. `orca plugin logs` shows what such an update did. Press the item to see where the skills are installed.

Then, in any agent, run `setup-pstack` once and use `poteto-mode` for work that needs rigor. `setup-pstack` starts by naming each agent that has no stubs, stubs from another version, or stubs from an install before they recorded their skill, and the command that installs them.

Outside Orca, `node scripts/place.mjs install` does the same. Its summary says, per agent, how many stubs are new and how many it rewrote: `codex: 66 skills (1 new, 65 updated)`. `--agent <name>`, once per agent, limits which agents get pstack for the first time; an agent that already has stubs is always updated, because every agent reads the same copy. With `uninstall`, `--agent` removes only those agents' stubs, and the copy stays while another agent still has stubs.

`node scripts/doctor.mjs --home <your home folder>` checks an install without writing anything: it counts each agent's stubs and exits non-zero when one is broken, older than the installed copy, or different from what the installer writes now, or when `~/.pstack-orca/docs/harness/orca.md` is missing or differs from this checkout. Stubs from an install before they recorded their skill count as different, until you install again. It also names a folder whose `.pstack-orca.json` the installer did not write, which the installer leaves alone.

## Limits

- Orca has no read-only worker. A judge is told not to edit, and the coordinator checks `git status` afterward.
- An Orca worker ends the coordinator's turn, so `arena`, `swarm` and `interrogate` run across several turns.
- Tested on Windows with Claude Code coordinating and Codex and Antigravity as workers. Not yet tested there with Cursor or Grok, or for `setup-pstack` and `poteto-mode`.
- The automatic update was tested on Windows on 2026-12-05, with Orca 1.4.291: installing 0.3.0 from Git over an install of pstack 0.15.46 made Orca start the plugin with no command run, the plugin brought all five agents to 0.15.51, and the status bar showed the item. The cases where it must write nothing were tested outside Orca, on Linux. Not yet tested: `orca plugin update` from one Git release to the next, and Orca starting the plugin by itself when Orca starts.
- Tested on Linux in part, on 2026-12-04, on Ubuntu with Claude Code 2.1.336: the installer and the doctor on a real home and on scratch homes, and a typed `/interrogate` and `/poteto-mode`, which loaded their stubs in `claude -p`, in the Claude Code TUI inside an Orca terminal, and through stream-json input. Not yet tested on Linux: Codex, Antigravity, Cursor and Grok as agents, and `setup-pstack` from start to finish. Its install check was only applied on its own, through `claude -p`. Not yet tested on macOS.
- pstack's own skills are manual, as in pstack: type the name. `setup-pstack` is the one exception upstream. `deslop` and the five skills by Matt Pocock are not manual, so their descriptions sit in every agent's skill list and an agent can load them on its own. In every agent's stubs, `poteto-mode`, `interrogate` and `poteto-help` also drop `disable-model-invocation: true` (and Codex's `allow_implicit_invocation: false` policy): `poteto-mode` and `interrogate` load directly from the user's words, and `poteto-help`'s stub lists the remaining manual skill names so any agent can locate `<pstack>/skills/<name>/SKILL.md` when the user mentions one mid-sentence without putting all 56 manual descriptions into every session.

## Updating from the sources

```text
git clone -c core.autocrlf=false https://github.com/cursor/plugins
git clone -c core.autocrlf=false https://github.com/mattpocock/skills
node scripts/build-tree.mjs <cursor/plugins checkout> <mattpocock/skills checkout>
```

The build fails when a skill uses a Cursor name the adapter has no row for.

## Checking a change

`.agents/skills/verify-pstack-orca/` is a skill for agents working on this repository. It drives the installer in a scratch home folder and says what proves each feature. Start at its `SKILL.md`.
