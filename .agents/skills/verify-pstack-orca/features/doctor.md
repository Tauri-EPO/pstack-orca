# Doctor

A read-only check of an install: are the stubs there, do they point at a pstack home that exists, are they as new as the installed copy, and do they hold what the installer writes now.

## Sub-features

- One line per agent: `<agent>: N stubs, B broken, S stale, O outdated`, with `, U unreadable markers` added when there are any.
- Broken: the stub points at a pstack home or skill file that does not exist. The stub of a dropped skill reads `<pstack home> does not have this skill`. Install removes such a stub, and tries again one it could not remove, so the next install clears it.
- Stale: the version in the stub's marker differs from `<home>/.pstack-orca/VERSION`.
- Outdated: the stub's `SKILL.md` differs from what the installer would write from the installed copy, or `agents/openai.yaml` is missing where the installer writes one or present where it does not. The doctor builds the expected files with `stubFiles`, the function install uses. A stub whose marker has no `skill`, from an install before the marker recorded it, is outdated too: `outdated, marker does not name its skill`. A stub already reported as broken is not also counted here.
- Unreadable marker: a folder whose `.pstack-orca.json` is not a marker install writes (empty, not JSON, an array, `{}`). It is not a stub and not in `N`. Its line reads `unreadable marker, .pstack-orca.json is not one the installer writes: <folders>`.
- Adapter: when `<home>/.pstack-orca/VERSION` exists, checks `<home>/.pstack-orca/docs/harness/orca.md` against `tree/docs/harness/orca.md` (line-ending normalized). If missing or different, prints `adapter: docs/harness/orca.md is missing` or `adapter: docs/harness/orca.md differs from what this checkout ships`, tells the user to run the installer again, and exits 1.
- Exit 0 when nothing is broken, stale, outdated or unreadable and the adapter matches, 1 when something is, 2 on wrong arguments.
- The last lines say what to do. `Run the installer again to fix broken, stale or outdated stubs.` is printed only for stubs, which install rewrites or removes. For an unreadable marker it says `Check or delete each folder with an unreadable marker. The installer takes it as yours and leaves it alone.`

## How to get to it (user POV)

`node scripts/doctor.mjs --home <home folder>`, when an agent says it cannot find a pstack skill, or after updating the plugin.

## Driving it with the CLI

```text
node HOME_SH new claude codex
node scripts/place.mjs install --home <home>
node HOME_SH snapshot <home> > before.txt
node scripts/doctor.mjs --home <home>          # expect exit 0, 0 broken, 0 stale, 0 outdated
```

Then change the first line of `<home>/.pstack-orca/VERSION` by hand and run it again: expect exit 1 and every stub counted as stale. Proof that it writes nothing: a snapshot taken after the first run equals `before.txt`.

For outdated, start from a fresh install, change any line of one Claude stub's `SKILL.md` and delete `agents/openai.yaml` from one Codex stub that has it. Expect exit 1 with `outdated, SKILL.md differs from what the installer writes: <skill>` under `claude` and `outdated, agents/openai.yaml is missing: <skill>` under `codex`. Install again: expect exit 0.

For an unreadable marker, make `<home>/.claude/skills/wizard/` by hand with a `SKILL.md` and an empty `.pstack-orca.json`, then install. Expect `kept your own wizard` from install, and from the doctor exit 1 with `1 unreadable marker` on the `claude` line and the check-or-delete advice, without the run-the-installer line. The folder's lines are identical in snapshots taken before install, after it and after uninstall.

## Gotchas

- `--home` is required. There is no default, so it never checks the real home by accident.
- Only a folder the installer owns is counted, by the test install and uninstall use (`stubMarker`). A folder without the marker, a link, and a stub copied under another name, whose marker names the folder it came from, are the user's own and are not reported at all. Neither is a folder whose marker has no `skill` under a name `<home>/.pstack-orca/skills` does not have.
- Outdated for stubs reads each skill from the pstack home the stub itself names, not from `tree/` of the checkout and not from the spelling of `--home`. A checkout ahead of or behind the installed copy does not change the stub outdated result, and neither does a `--home` that reaches the folder through a link or, on Windows, with another letter case for the drive. The Orca adapter (`docs/harness/orca.md`), by contrast, is compared against `tree/docs/harness/orca.md` whenever `<home>/.pstack-orca/VERSION` exists so an adapter-only update never passes silently.
