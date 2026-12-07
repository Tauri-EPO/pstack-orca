# Install

Copies `tree/` to `<home>/.pstack-orca` and writes one stub folder per skill into each agent's skills folder.

## Sub-features

- Only agents whose home folder exists get stubs. The summary line for the others says `agent not found, nothing placed`.
- Each stub folder holds `SKILL.md` and `.pstack-orca.json`. The marker records the installed version and the skill's name: `{"version": "...", "skill": "tdd"}`. For Codex, a skill marked `disable-model-invocation: true` also gets `agents/openai.yaml`.
- Every agent's stubs for `poteto-mode`, `interrogate` and `poteto-help` drop `disable-model-invocation: true` (and Codex omits `agents/openai.yaml` for them), while every other manual stub keeps its source's frontmatter and Codex's `agents/openai.yaml`. `poteto-help`'s stub also appends the remaining manual skill names to its `description` and directs the agent to `<pstack>/skills/<name>/SKILL.md` when the user names another pstack skill.
- Each stub names the pstack home by absolute path, with forward slashes.
- Reinstalling replaces the copy and the stubs, and leaves `<home>/.pstack-orca/pstack-models.md` byte for byte as it was.
- The summary splits each agent's count into stubs it had no folder for and stubs it rewrote: `66 skills (66 new)`, `66 skills (66 updated)` or `66 skills (1 new, 65 updated)`.
- A stub of a dropped skill is removed: a folder whose marker names it, for a skill `tree/skills` no longer has. The removal is uninstall's: only the files install wrote. A folder whose marker names another folder, such as a copy the user made of a stub, stays as it is.
- A stub whose marker has no `skill`, written before the marker recorded it, is rewritten with the name like any other stub. Such a folder is a stub only under the name of a skill the copy being replaced has, or of a skill `tree/skills` has.
- The agent's line says what happened to each such stub, and `--json` lists them under `orphans` with an `outcome`. `1 removed` counts the folders that went (`1 would be removed` in a dry run). `kept tdd folder, which holds your own files` names a folder that stays for a file the user added (`would keep` in a dry run). `kept tdd, could not remove it` names one whose removal failed; the install still goes on to the other agents.
- A summary line has this order: the count and its split, `updated because it already had stubs`, the removed count, then everything kept.
- `--agent <name>`, once per agent, limits which agents get stubs for the first time. Every agent that already has a stub is updated too, because all agents read the one copy that install replaces; its summary line contains `updated because it already had stubs`. Only stubs of skills `tree/skills` has count here: an agent left out that has nothing but stubs of dropped skills loses those and gets no others, `cursor: 0 skills, 1 removed`. An agent left out that has no stub gets none and has no summary line. A name that is not one of the five fails before anything is written.
- `--dry-run` reports the same counts and writes nothing.

## How to get to it (user POV)

In Orca, the command "pstack: Install or update skills for my agents". Outside Orca, `node scripts/place.mjs install`.

## Driving it with the CLI

```text
node HOME_SH new claude codex
node scripts/place.mjs install --home <home>
node HOME_SH snapshot <home>
```

Proof of a working install: the summary says `claude: 66 skills (66 new)` and `codex: 66 skills (66 new)`; the snapshot has 66 `dir` lines directly under `.claude/skills` and under `.agents/skills`, none under `.gemini`, `.cursor` or `.grok`; `<home>/.pstack-orca/VERSION` exists; and the path inside any stub's `SKILL.md` resolves to an existing file.

For the reinstall claim, write any text to `<home>/.pstack-orca/pstack-models.md`, install again, and compare that file's line in the two snapshots. The second summary says `(66 updated)`.

For a dropped skill, copy the repository to a temporary folder and delete one skill folder, such as `tdd`, from the copy's `tree/skills`. Install from the real checkout, snapshot, install from the copy and snapshot again. Proof: both agents' lines say `65 skills (65 updated), 1 removed`; the diff has only the removed lines of each agent's `tdd` stub folder and of `.pstack-orca/skills/tdd`, plus each agent's updated `poteto-help/SKILL.md` (which no longer lists `/tdd`); and the doctor exits 0. Never delete the skill from this repository's `tree/`.

Three variations, each made between the two installs. Copy a stub folder under another name (`cp -r tdd tdd-mine`) and change its `SKILL.md`: its snapshot lines are identical afterward. Add a file to one agent's `tdd` stub folder: that line says `kept tdd folder, which holds your own files` and the snapshot keeps the folder and the file alone. Take write permission from one agent's `tdd` stub folder (`chmod a-w`): that line says `kept tdd, could not remove it`, the other agents' lines say `1 removed`, and the exit code is 0. Give the permission back and install from the copy again: that agent's line now says `1 removed`, the snapshot has lost its `tdd` folder and the doctor exits 0.

For markers with no `skill`, extract a commit from before the marker recorded it into a temporary folder (`git archive fe8eead | tar -x -C <folder>`) and install from there first. Copy one stub under another name (`cp -r tdd tdd-mine`). Snapshot and run the doctor: it exits 1 with `64 outdated` under each agent, does not count `tdd-mine`, and splits the listed stubs (`poteto-help` for `claude`; `interrogate, poteto-help, poteto-mode` for `codex`) onto their own outdated lines alongside `marker does not name its skill` for the rest. That commit has 64 skills, whatever `tree/skills` has now. Install from the real checkout and snapshot again: each agent's line says `66 skills (2 new, 64 updated)`. Proof: the diff has one changed `.pstack-orca.json` line for each of those 64 stubs, every marker but the copy's now names its folder, the `tdd-mine` lines are identical, and the doctor exits 0. The only other lines in the diff are what `tree/` changed since that commit: the lines under `.pstack-orca/`, the stub folders of skills added since, and the `SKILL.md` of a stub whose frontmatter changed.

For `--agent`, on a fresh home run `install --agent claude`, snapshot, run it again and snapshot again: `.agents/skills` has no stub and no line outside `.claude/skills` and `.pstack-orca` differs. On a home where Claude Code and Codex both have stubs, change the first line of `tree/VERSION` in a temporary copy of the repository and run that copy's `install --agent claude`: the summary has a line for both agents and the doctor exits 0. With a skill folder also deleted from that copy, both lines contain `1 removed` and the doctor still exits 0. Then `install --agent foo`: expect exit 1 and an unchanged snapshot.

## Gotchas

- The count follows `tree/skills`. When a source adds or drops a skill, 66 changes: read the expected number from `ls tree/skills`.
- A relative `--home` is resolved against the current directory, so run from the repository root.
- Codex stubs go in `.agents/skills`, not `.codex/skills`, although the agent's home folder is `.codex`.
- Install neither rewrites nor cleans the stubs of an agent whose home folder was deleted. The doctor keeps reporting a dropped skill's stub there as broken; uninstall removes it.
- A marker with no `skill` cannot say which skill its folder was a stub of, so the folder is a stub only while the installed copy has a skill of that name. Under any other name, such as a copy the user made back then, it is the user's for every command. Under the name of a dropped skill it is removed by the install that replaces the copy that had the skill. If that removal fails, the folder is no longer a stub afterward: no later install retries it, uninstall leaves it and the doctor does not report it. Delete it by hand.
- When `<home>/.pstack-orca` was deleted by hand, there is no installed copy to list skills from. Install still takes a folder with such a marker as its stub under the name of a skill `tree/skills` has, so one install rewrites them all: from the 64 stubs of `fe8eead`, `66 skills (2 new, 64 updated)`, nothing under `kept your own`. Uninstall, status and the doctor read the installed copy alone, so until that install they do not see those stubs.
- A folder whose `.pstack-orca.json` is not a marker install writes (empty, not JSON, an array, `{}`) is the user's: install keeps it and names it under `kept your own`. The doctor reports it as an unreadable marker.
- Names are compared without letter case when deciding what `tree/skills` still has, so that where the file system ignores case the folder install has just written is never removed. Where it does not, a stub whose name differs from a current skill by case alone stays.
- A marker whose `skill` differs from the folder's name by case alone names that folder only when both spellings reach the same entry. Where the file system tells case apart they do not, so a copy of the `tdd` stub named `TDD` is the user's. To prove it there: `cp -r tdd TDD`, change `TDD/SKILL.md`, then install, run the doctor and uninstall. Status and the doctor count 66, the doctor exits 0, and the three `TDD` lines are identical in every snapshot.
