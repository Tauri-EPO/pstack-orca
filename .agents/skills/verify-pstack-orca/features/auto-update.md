# Automatic update

When Orca starts the plugin's worker, `main.mjs` calls `autoUpdate`, which installs again when the installed copy is from another version than `tree/` or has a different `docs/harness/orca.md`.

## Sub-features

- An install from another version is brought to this one, for the agents that already have stubs.
- An install at the same `tree/VERSION` whose `docs/harness/orca.md` differs from `tree/docs/harness/orca.md` is updated for the agents that already have stubs.
- An agent with no stubs gets none, even when its home folder exists.
- A home with no install, or one that was uninstalled, is left as it is.
- An install stopped halfway (the copy at this version, some stubs at the old one) is finished.
- A failed update is logged and leaves the three commands registered.

## How to get to it (user POV)

Nothing to run. The status bar item makes Orca start the worker when Orca starts and after `orca plugin update`. What an update did is in `orca plugin logs`.

## Driving it without Orca

`ACTIVATE` is `.agents/skills/verify-pstack-orca/scripts/activate.mjs`. It refuses a folder `home.mjs` did not make.

```text
node ACTIVATE <home>                      # start only
node ACTIVATE <home> status               # start, then run a command
node ACTIVATE <home> install --dry-run
```

To have an install from another version, extract an older commit into a temporary folder (`git archive <commit> | tar -x -C <folder>`) and install from there: `node <folder>/scripts/place.mjs install --home <home> --agent claude`. Take a commit whose `tree/VERSION` differs from this checkout's.

Proof, each with a snapshot before and after the start:

- **Another version installed.** The start prints `log: Updated the installed skills to the version this plugin ships.` and the install summary, with a line for `claude` alone. After it, `<home>/.pstack-orca/VERSION` equals `tree/VERSION`, the doctor exits 0, and the snapshot has no stub folder under `.agents/skills`, though `.codex` exists. A skill folder of the user's own and `.pstack-orca/pstack-models.md` have identical lines in both snapshots.
- **Adapter changed at the same version.** Install from this checkout for `claude` alone, modify `<home>/.pstack-orca/docs/harness/orca.md`, and start: it updates `claude` alone, restores `<home>/.pstack-orca/docs/harness/orca.md` to match `tree/docs/harness/orca.md`, leaves `.agents/skills` empty, and a second start writes nothing (identical snapshots and no `log:` line).
- **Same version and same adapter, never installed, or uninstalled.** The start prints the `commands:` line and no `log:` line, and the two snapshots are identical.
- **Stopped halfway.** Install from the older commit, copy this checkout's `tree/VERSION` over `<home>/.pstack-orca/VERSION`, and start: it updates as in the first case, and the doctor goes from `stale` on every stub to exit 0.
- **Failed update.** Install from the older commit, `chmod 555 <home>/.pstack-orca` (Linux), and run `node ACTIVATE <home> status`: it prints `log: Could not update the installed skills: ...`, then the `commands:` line and the status summary, exits 0, and the snapshots are identical. `chmod 755` it again before removing the home.

## Gotchas

- The summary of an automatic update ends each agent's line with `updated because it already had stubs`. That is the `only: []` it runs with, not a `--agent` someone passed.
- It compares `VERSION` and `docs/harness/orca.md`, not stub text. A change to what the installer writes into stubs that leaves `tree/VERSION` and `docs/harness/orca.md` alone shows as `outdated` in the doctor and waits for a manual install.
- A dry-run command after the start writes nothing, but the start before it may have: snapshot before the start, not between the two.
- Orca starting the worker by itself is not driven here. See "Not covered" in [the skill](../SKILL.md).
