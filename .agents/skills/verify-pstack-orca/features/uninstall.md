# Uninstall

Removes the stubs and the copy that install wrote, and nothing else.

## Sub-features

- Removes only folders whose `.pstack-orca.json` marker names them, and inside them only the files install wrote. A file the user added inside a stub folder stays, and so does the folder.
- A stub the user copied under another name, marker included, stays whole: its marker names the folder it came from.
- Removes the skills folders install had to create, when they end up empty.
- Removes the generated entries of `<home>/.pstack-orca` and keeps `pstack-models.md`. The summary says `kept your model choices: <path>`.
- With `--agent <name>`, removes only those agents' stubs. While an agent left out still has a stub, the whole pstack home stays and the summary says so. When none has, the copy is removed as in a full uninstall and `pstack-models.md` stays.
- `--dry-run` reports what would be removed and writes nothing.

## How to get to it (user POV)

In Orca, the command "pstack: Remove skills from my agents". Outside Orca, `node scripts/place.mjs uninstall`.

## Driving it with the CLI

```text
node HOME_SH new
node HOME_SH snapshot <home> > before.txt
node scripts/place.mjs install --home <home>
node scripts/place.mjs uninstall --home <home>
node HOME_SH snapshot <home> > after.txt
diff before.txt after.txt
```

Proof of a clean round trip: the diff is empty. The home holds the five agent folders it started with and nothing more.

For the model-choices claim, write `<home>/.pstack-orca/pstack-models.md` between install and uninstall. Then the only extra lines in `after.txt` are the `.pstack-orca` folder and that one file, with the same hash it had.

For a copied stub, run `cp -r <home>/.claude/skills/tdd <home>/.claude/skills/tdd-mine` after install and change `tdd-mine/SKILL.md`. Proof: uninstall says `claude: 66 skills removed`, not 67, and the three `tdd-mine` lines are identical in the snapshots before and after.

## Gotchas

- An empty diff needs the `before` snapshot taken before install, on a home made by `new`.
- Uninstall also removes stubs of an agent whose home folder was deleted after install. That is intended: the stubs are still the installer's.
- A folder whose marker has no `skill`, written before the marker recorded it, is removed only under the name of a skill `<home>/.pstack-orca/skills` has. A copy the user made back then under another name stays. So do those stubs when `<home>/.pstack-orca` was deleted by hand: install first, then uninstall. See the gotchas in [install.md](install.md).
