---
name: verify-pstack-orca
description: Drive the pstack-orca installer, doctor, generator and plugin commands the way a user does, in a scratch home folder, and capture proof. Use to reproduce a bug in this repo or to prove a change to skill-placement.mjs, main.mjs or scripts/ works before you report it.
---

# Verify pstack-orca

pstack-orca has no server. Its surface is three Node scripts, three Orca plugin commands and what the plugin does when Orca starts it, and everything they do lands in a home folder. So every drive runs against a scratch home, never the real one.

All commands run from the repository root. `HOME_SH` below is `.agents/skills/verify-pstack-orca/scripts/home.mjs`, and `ACTIVATE` is `scripts/activate.mjs` in the same folder.

## Hard rule

Never run `scripts/place.mjs` without `--home <scratch home>`. Without it, it installs into the real home of whoever runs it. The same goes for the plugin commands in Orca: call them only with `{"dryRun": true}`. Loading this folder into a running Orca starts the plugin, and its start updates an install in the real home that is from another version, so ask the user before `orca plugin dev load`. To see what a start does, use `ACTIVATE`, which takes a scratch home alone.

## Launch

Needs Node 20 or later and nothing else: no install step, no build.

```text
node HOME_SH new                 # a scratch home with all five agent folders; prints its path
node HOME_SH new claude codex    # only those agents
```

Ready means the command printed a path. Keep it; every later command takes it. Two scratch homes never interfere, so runs can go side by side.

## Doctor

```text
node scripts/doctor.mjs --home <scratch home>
```

It writes nothing. Exit 0 with `0 broken, 0 stale, 0 outdated` on every line means the install in that home is consistent. Exit 1 names what is wrong, and says whether running the installer again fixes it. Exit 2 means the arguments were wrong. Before driving anything, also confirm the tree matches its sources when both source checkouts are at hand:

```text
node scripts/build-tree.mjs <cursor/plugins checkout> <mattpocock/skills checkout> --check
```

## Drive

| Action | Command |
| --- | --- |
| Install | `node scripts/place.mjs install --home <home>` |
| Install, writing nothing | `node scripts/place.mjs install --home <home> --dry-run` |
| Status | `node scripts/place.mjs status --home <home>` |
| Uninstall | `node scripts/place.mjs uninstall --home <home>` |
| Only some agents | add `--agent <name>`, once per agent. Install: only those get their first stubs, and every agent that has stubs is still updated. Uninstall and status: only those are handled |
| Machine-readable result | add `--json` to any of the three |
| Put a skill of the user's own in the way | `node HOME_SH link <home> <agent> <skill>` (a junction on Windows, a directory symlink on Linux), or create `<home>/<agent skills folder>/<skill>/SKILL.md` by hand |
| Start the plugin as Orca's worker does | `node ACTIVATE <home>`; add `install`, `status` or `uninstall`, and `--dry-run`, to run that command after the start |
| Plugin command in a running Orca | `orca plugin dev request local.pstack-orca <install or status or uninstall> --data "{\"dryRun\":true}" --json` |

Agent skills folders under a home: `.claude/skills`, `.agents/skills` (Codex), `.gemini/config/skills` (Antigravity), `.cursor/skills`, `.grok/skills`. The full copy lives in `<home>/.pstack-orca`.

The feature map in [features/README.md](features/README.md) says, per feature, how to reach it and what end state proves it.

## Evidence

Put proof in `.notes/verify/<short-run-name>/`. `.notes/` is git-ignored and Cleanup never touches it.

For each claim, save the exact command, its full output and its exit code. For anything that changes the disk, save a snapshot before and after and diff them:

```text
node HOME_SH snapshot <home> > .notes/verify/<run>/before.txt
<the command>
node HOME_SH snapshot <home> > .notes/verify/<run>/after.txt
diff .notes/verify/<run>/before.txt .notes/verify/<run>/after.txt
```

A snapshot lists every folder, file with a content hash, and link under the home. Proof standards:

- The printed summary is a claim, not proof. "66 skills" is proven by the snapshot showing 66 stub folders.
- "Writes nothing" (dry run, doctor, status) is proven by identical snapshots before and after.
- "Left the user's skill alone" is proven by that entry's line being identical in both snapshots.
- An error path is proven by the non-zero exit code and by an unchanged snapshot.

## Cleanup

```text
node HOME_SH remove <scratch home>
```

It refuses any folder it did not create. Remove every scratch home you made, after every run including failed ones. Do not remove `.notes/verify/`.

## Helpers

`scripts/home.mjs` makes, snapshots, links into and removes scratch homes; run it with no arguments for its usage line. `scripts/activate.mjs` imports `main.mjs` with the home folder pointed at a scratch home and calls its `activate` with a stand-in for Orca's worker API. It prints each line the plugin logged as `log: ...`, then `commands: ...`, then the summary of the command it was given.

## Not covered

- The plugin's commands doing a real install inside Orca: that writes to the real home, so this skill only drives them as a dry run.
- Orca starting the worker by itself, when Orca starts and after `orca plugin update`. It needs a running Orca desktop with the plugin enabled, and the start acts on the real home. Once the user has updated the plugin there, `orca plugin logs <plugin key>` shows the `Updated the installed skills` line, and `orca plugin shot <plugin key> --status-bar --out <file>` saves the status bar with the item. Both only read.
- macOS.
- An agent actually loading a stub and following it to the real skill. That needs an agent session, not this harness.
