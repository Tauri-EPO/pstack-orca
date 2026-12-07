# AGENTS.md

Guidance for coding agents working in this repository.

pstack-orca is an Orca plugin that installs pstack, a skill pack written for Cursor, for the agents Orca runs. It is plain Node 20+ ES modules with no dependencies, no `package.json` and no build step. Automated tests run with Node's built-in test runner (`node --test test`), and changes are also proven by driving the scripts in a scratch home folder.

## Commands

Run from the repository root.

| Task | Command |
| --- | --- |
| Make a scratch home | `node .agents/skills/verify-pstack-orca/scripts/home.mjs new [agent...]` (prints its path; `remove <home>` deletes it) |
| Install, uninstall or show status | `node scripts/place.mjs <install\|uninstall\|status> --home <scratch home> [--dry-run] [--json] [--agent <name>]...` (`--agent`: install gives first stubs to those agents alone and still updates every agent that has stubs; uninstall and status handle those alone) |
| Check an install, read-only | `node scripts/doctor.mjs --home <home>` (exit 1: a broken, stale or outdated stub, a missing or outdated `docs/harness/orca.md`, or an unreadable marker; exit 2: bad arguments) |
| Check `tree/` against its sources | `node scripts/build-tree.mjs <cursor/plugins checkout> <mattpocock/skills checkout> --check` |
| Rebuild `tree/` | The same command without `--check` |
| Start the plugin as Orca's worker does | `node .agents/skills/verify-pstack-orca/scripts/activate.mjs <scratch home> [install\|status\|uninstall] [--dry-run]` (prints what the plugin logged, the commands it registered, and the command's summary) |
| Run automated tests | `node --test test` (pass `test` directly so Node 20+ works without shell globbing and does not pick up upstream Bun tests under `tree/`) |
| Validate the plugin manifest | `orca plugin validate . --json` |

Pass `--home <scratch home>` on every `scripts/place.mjs` run. Without it the script installs into the real home folder of whoever runs it. The plugin commands in a running Orca also act on the real home, so call only `status` or `{"dryRun": true}` there. Loading this folder into a running Orca (`orca plugin dev load`) starts the plugin at once, and a start brings the real home's install to this checkout's `tree/` when that install is from another version: ask the user first.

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

`skill-placement.mjs` holds all placement logic: `install`, `uninstall`, `status`, `autoUpdate`, `summarize`, `agentRoots`, `pstackHome`, `stubFiles`, `stubMarker` and `unreadableMarker`. It has two entry points that return the same summary text:

- `main.mjs` is the Orca plugin. It registers each action as the command `pstack.<name>` and as a panel handler. The command ids must match `contributes.commands` in `orca-plugin.json`. When its worker starts, it then calls `autoUpdate` and logs what that did.
- `scripts/place.mjs` is the CLI.

`scripts/doctor.mjs` reuses `agentRoots`, `pstackHome`, `stubFiles`, `stubMarker` and `unreadableMarker` and only reads. A stub is outdated when it differs from what `stubFiles` builds from the pstack home that the stub itself names, so a `--home` spelled another way (a link, another drive-letter case) gives the same result.

An install is one full copy of `tree/` in `<home>/.pstack-orca`, plus one stub folder per skill in the skills folder of each agent whose home folder exists. A stub is a `SKILL.md` with the source skill's frontmatter and the absolute path of the copy, beside a `.pstack-orca.json` marker that records `tree/VERSION` and the skill's name: `{"version": "...", "skill": "tdd"}`.

Invariants to keep when you change the installer:

- **The marker is ownership.** A folder is the installer's when it is a real directory whose marker names that folder's skill. `stubMarker` is that test. Install, uninstall, status and the doctor all call it: never write a second one. Every other entry, and every link whatever it points at, is the user's: never written, replaced or removed. That includes a stub the user copied under another name, marker and all, because its marker still names the folder it came from. Entry tests use `lstat` so that a link is never followed.
- **The marker's name must reach the folder.** A `skill` spelled exactly like the folder does. One that differs by letter case alone does only when both spellings are the same entry, which is so where the file system ignores case: there a folder keeps the spelling it was first given, and install reaches and marks it by the tree's. Where the file system tells case apart, `TDD` beside a marker that says `tdd` is a copy the user made, and install never writes to it.
- **A marker with no `skill` is a legacy stub, under a pstack skill's name alone.** Installs before the marker recorded the name wrote the version alone. `stubMarker` accepts such a folder only when its name is a skill of the installed copy, read from `<home>/.pstack-orca/skills`. Install reads that list before it replaces the copy and adds the skills of `tree/`, so that it still rewrites those stubs when the pstack home was deleted by hand. Uninstall, status and the doctor use the installed copy alone. So those stubs stay updatable and removable, a copy the user made of one under another name is theirs, and install writes the name into every stub it rewrites. The doctor reports a legacy stub as outdated, so that the user reinstalls.
- **A marker file install did not write makes no stub.** Install writes a plain object with a string `skill`, and before that one with a string `version` and no `skill`. Anything else in `.pstack-orca.json` (empty, not JSON, an array, `{}`) leaves the folder the user's for every command. `unreadableMarker` finds such a folder, and only the doctor calls it, to tell the user to check or delete the folder: running the installer again would change nothing.
- **Install and uninstall remove a stub the same way.** Both call `removeStub`, which deletes only the files install writes and then the folder if it is empty, so a file the user added inside a stub folder stays. Install uses it on the stub of a dropped skill, because the copy no longer has the file that stub points at.
- **A dropped skill is an owned folder the tree no longer has.** Install removes a folder `stubMarker` accepts when `tree/skills` has no skill of that name, compared without letter case. It asks nothing else, so a removal that failed is tried again by the next install. A legacy stub is the exception: it is owned only while the copy has its skill, so once the copy is replaced a later install no longer takes it for a stub. Each removal is caught, so one that fails is reported and the install goes on.
- **`<home>/.pstack-orca/pstack-models.md` survives.** It holds the user's model choices, written by `setup-pstack`. Reinstall and uninstall work entry by entry over the names in `tree/` so that this file stays byte for byte.
- **Frontmatter differs per agent, in the stub only.** `tree/` keeps pstack's `disable-model-invocation: true`. In every agent's stubs, the skills in `LISTED` (`poteto-mode`, `interrogate`, `poteto-help`) drop that line, and `poteto-help`'s stub appends the remaining manual skill names to its `description` (capped at 1024 characters) and adds a direct-routing line to `<pstack>/skills/<name>/SKILL.md`. Codex ignores `disable-model-invocation: true`, so its stub for every remaining manual skill (flagged and not in `LISTED`) gets `agents/openai.yaml` with `allow_implicit_invocation: false`.
- **`doctor.mjs` parses what the installer writes.** It matches the stub sentence ``This is a stub. pstack is installed at `<path>`.`` and keeps its own copy of the marker file name, to read the marker's `version`. Which folders are stubs it asks `stubMarker`, with its own reading of `<home>/.pstack-orca/skills`. Change the sentence, the file name, the marker's fields or where the installed skills are listed in `skill-placement.mjs` and change `doctor.mjs` with it. The `setup-pstack` step "Check the install" in `adapter/orca.md` repeats the skills folders of `agentRoots`, the marker file name, its `version` and `skill` fields and the rule for a marker with no `skill`, so a change to any of those also changes that step.
- **The doctor says to reinstall only for what install fixes.** A broken, stale or outdated stub is a folder `stubMarker` accepts, which install rewrites or removes. Anything install leaves alone is either not reported or reported apart, with its own advice.
- **The worker's start updates an install and never makes one.** `autoUpdate` installs again when the pstack home has a `VERSION` that differs from `tree/VERSION`, when its `docs/harness/orca.md` differs from `tree/docs/harness/orca.md`, or when a stub's marker records another version (which is what an install stopped halfway leaves). It passes `only: []`, so an agent with no stubs gets none. With no `VERSION` in the pstack home, never installed or uninstalled, it writes nothing. `main.mjs` registers the commands first and catches a failed update, so the user can still run install. A release that changes only what the installer writes in stubs and leaves both `tree/VERSION` and `tree/docs/harness/orca.md` alone is not picked up here: the doctor reports those stubs as outdated, and the user runs install.
- **The status bar item is what starts the worker.** Orca starts a worker by itself, when Orca starts and after each update of the plugin, only for a plugin with `contributes.statusBarItems` or hooks. Any other worker starts when one of its commands runs. Remove the item from `orca-plugin.json` and the automatic update happens only at the user's next pstack command. An update that adds an entry to `contributes` waits for the user to approve the plugin again.
- **Every agent reads the one copy.** Install replaces `<home>/.pstack-orca` on every run, so it rewrites the stubs of every agent that has any, whatever `--agent` names; `--agent` only limits who gets first stubs. Uninstall removes the copy only when no agent it leaves out still has a stub.

### Adapter

`adapter/orca.md` is the document an agent reads at run time to map the Cursor names in pstack skills to Orca. It is the port's behaviour, not commentary: a change to it changes what every installed skill does.

## Conventions

- **Record every divergence from upstream.** `NOTICE.md` lists each change the port makes to the sources' text, and says those are the only ones. A new divergence gets a line there. A change a user can see also updates `README.md` and the matching file in `.agents/skills/verify-pstack-orca/features/`.
- **This repository's own skills live in `.agents/skills/<name>/`.** `.claude/skills/<name>/SKILL.md` is a stub with the same frontmatter that points there. Keep the two frontmatters equal.
- **A release is the commit that bumps `version` in `orca-plugin.json`, tagged `v<version>`.**
- **`.notes/` is git-ignored.** Put checklists and verification evidence there, evidence under `.notes/verify/<run>/`.
