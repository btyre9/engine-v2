# Commit Workflow — Porsche WBT Engine

Quick reference for keeping the engine in sync with GitHub with real,
incremental version history (instead of re-uploading full snapshots).

Repo: https://github.com/btyre9/Porsche-WBT-ENGINE.git
Branch: `main` (tracks `origin/main`)

## Everyday loop

Run these from `/Users/home/Porsche-WBT/engine`:

```bash
git pull                 # get the latest before you start working
# ... make your changes ...
git status               # review what changed
git add -A               # stage everything (respects .gitignore)
git commit -m "Short, clear description of the change"
git push                 # publish to GitHub
```

## Handy commands

| Goal | Command |
|------|---------|
| See what changed (short) | `git status -s` |
| See the actual line changes | `git diff` |
| View history | `git log --oneline` |
| Undo uncommitted edits to a file | `git restore <file>` |
| Unstage a file (keep the edits) | `git restore --staged <file>` |
| Discard ALL uncommitted changes | `git reset --hard` (destructive) |

## Tips

- **Commit small, logical chunks.** One change = one commit with a clear
  message. That's what gives you useful history.
- **Pull before you start** each session, especially if you edit from more
  than one machine — it avoids conflicts.
- **Never commit secrets.** The real `.env` is gitignored on purpose; only
  `.env.example` (a template with no values) is tracked.

## What is NOT tracked (see .gitignore)

`node_modules/`, `output/`, generated media (`*.mp3`, `*.vtt`, `*.zip`),
`storyboard/course.md`, the real `.env`, and macOS junk (`.DS_Store`).
These are per-module or generated artifacts and stay out of the shared engine.
