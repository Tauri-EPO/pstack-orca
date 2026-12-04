# AGENTS.md

Guidance for coding agents working in this repository.

pstack-orca is an Orca plugin that installs pstack, a skill pack written for Cursor, for the agents Orca runs. It is plain Node 20+ ES modules with no dependencies, no `package.json`, no build step and no test suite. A change is proven by driving the scripts in a scratch home folder.

## Commands

Run from the repository root.

| Task | Command |
| --- | --- |
| Make a scratch home | `node .agents/skills/verify-pstack-orca/scripts/home.mjs new [agent...]` (prints its path; `remove <home>` deletes it) |
| Install, uninstall or show status | `node scripts/place.mjs <install\|uninstall\|status> --home <scratch home> [--dry-run] [--json] [--agent <name>]...` (`--agent`: install gives first stubs to those agents alone and still updates every agent that has stubs; uninstall and status handle those alone) |
| Check an install, read-only | `node scripts/doctor.mjs --home <home>` (exit 1: a broken, stale or outdated stub, exit 2: bad arguments) |
| Check `tree/` against its sources | `node scripts/build-tree.mjs <cursor/plugins checkout> <mattpocock/skills checkout> --check` |
| Rebuild `tree/` | The same command without `--check` |
| Validate the plugin manifest | `orca plugin validate . --json` |

Pass `--home <scratch home>` on every `scripts/place.mjs` run. Without it the script installs into the real home folder of whoever runs it. The plugin commands in a running Orca also act on the real home, so call only `status` or `{"dryRun": true}` there.

Before you reproduce a bug or report a change to `skill-placement.mjs`, `main.mjs` or `scripts/` as working, read `.agents/skills/verify-pstack-orca/SKILL.md` and follow it. It holds the proof standard (a printed summary is a claim; a before and after snapshot is proof) and a feature map with the end state that proves each feature.

## Architecture

The repository has three parts: a generator, an installer, and the adapter that both ship.

### Generator: sources to `tree/`

`scripts/build-tree.mjs` builds `tree/` from a `cursor/plugins` checkout (pstack, plus `deslop` from `cursor-team-kit`), a `mattpocock/skills` checkout, and `adapter/orca.md`.

- `tree/` is committed build output. To change anything in it, change `adapter/orca.md` or the generator and rebuild. `tree/docs/harness/orca.md` is a byte copy of `adapter/orca.md`.
- Code and tests under `tree/skills/*/scripts/` belong to the sources. They are not this repository's tests.
- The generator changes upstream text in two ways only: one adapter line under the title of each pstack skill that uses Cursor names, and links to files the tree leaves out (`LEFT_OUT`) pointed at GitHub.
- The build fails when a skill uses a Cursor name with no row in the adapter. Each `TERMS` entry has a `key`, and that key must appear verbatim in `adapter/orca.md`. A new Cursor name to detect is a new `TERMS` entry plus a new adapter row.
- The build also fails on a skill name present in two sources and on a link that resolves to nothing in the tree.
- `tree/VERSION` records the pstack version and the commit of each source, so `--check` passes only with both checkouts at those commits. Clone them with `-c core.autocrlf=false`; `.gitattributes` turns line-ending conversion off here, and a converted checkout makes `--check` report every text file.

### Installer: `tree/` to a home folder

`skill-placement.mjs` holds all placement logic: `install`, `uninstall`, `status`, `summarize`, `agentRoots`, `pstackHome` and `stubFiles`. It has two entry points that return the same summary text:

- `main.mjs` is the Orca plugin. It registers each action as the command `pstack.<name>` and as a panel handler. The command ids must match `contributes.commands` in `orca-plugin.json`.
- `scripts/place.mjs` is the CLI.

`scripts/doctor.mjs` reuses `agentRoots`, `pstackHome` and `stubFiles` and only reads. A stub is outdated when it differs from what `stubFiles` builds from the pstack home that the stub itself names, so a `--home` spelled another way (a link, another drive-letter case) gives the same result.

An install is one full copy of `tree/` in `<home>/.pstack-orca`, plus one stub folder per skill in the skills folder of each agent whose home folder exists. A stub is a `SKILL.md` with the source skill's frontmatter and the absolute path of the copy, beside a `.pstack-orca.json` marker that records `tree/VERSION`.

Invariants to keep when you change the installer:

- **The marker is ownership.** A folder that holds the marker is the installer's. Every other entry, and every link whatever it points at, is the user's: never written, replaced or removed. Entry tests use `lstat` so that a link is never followed.
- **Install and uninstall remove a stub the same way.** Both call `removeStub`, which deletes only the files install writes and then the folder if it is empty, so a file the user added inside a stub folder stays. Install uses it on the stub of a dropped skill, because the copy no longer has the file that stub points at.
- **A dropped skill is a name the previous copy had.** Install reads `<home>/.pstack-orca/skills` before it replaces the copy. It removes a marked folder only when that list has its name and `tree/skills` has not, compared without letter case. The marker alone is not enough here: a user can copy a stub folder, marker included, under a name of their own. Each removal is caught, so one that fails is reported and the install goes on.
- **`<home>/.pstack-orca/pstack-models.md` survives.** It holds the user's model choices, written by `setup-pstack`. Reinstall and uninstall work entry by entry over the names in `tree/` so that this file stays byte for byte.
- **Frontmatter differs per agent, in the stub only.** `tree/` keeps pstack's `disable-model-invocation: true`. Claude Code's stubs for the skills in `CLAUDE_LISTED` drop that line. Codex ignores the flag, so its stub for a flagged skill gets `agents/openai.yaml` with `allow_implicit_invocation: false`.
- **`doctor.mjs` parses what the installer writes.** It matches the stub sentence ``This is a stub. pstack is installed at `<path>`.`` and keeps its own copy of the marker file name. Change either in `skill-placement.mjs` and change `doctor.mjs` with it. The `setup-pstack` step "Check the install" in `adapter/orca.md` repeats the skills folders of `agentRoots` and the marker file name, so a change to either also changes that step.
- **Every agent reads the one copy.** Install replaces `<home>/.pstack-orca` on every run, so it rewrites the stubs of every agent that has any, whatever `--agent` names; `--agent` only limits who gets first stubs. Uninstall removes the copy only when no agent it leaves out still has a stub.

### Adapter

`adapter/orca.md` is the document an agent reads at run time to map the Cursor names in pstack skills to Orca. It is the port's behaviour, not commentary: a change to it changes what every installed skill does.

## Conventions

- **Record every divergence from upstream.** `NOTICE.md` lists each change the port makes to the sources' text, and says those are the only ones. A new divergence gets a line there. A change a user can see also updates `README.md` and the matching file in `.agents/skills/verify-pstack-orca/features/`.
- **This repository's own skills live in `.agents/skills/<name>/`.** `.claude/skills/<name>/SKILL.md` is a stub with the same frontmatter that points there. Keep the two frontmatters equal.
- **A release is the commit that bumps `version` in `orca-plugin.json`, tagged `v<version>`.**
- **`.notes/` is git-ignored.** Put checklists and verification evidence there, evidence under `.notes/verify/<run>/`.
