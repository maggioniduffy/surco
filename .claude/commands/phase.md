---
description: Load a Surco plan phase and summarize the tasks left
argument-hint: <phase number, e.g. 03>
---

Load the context for Surco plan phase `$ARGUMENTS`. Read nothing beyond the files listed here.

1. Read `docs/plan/STATUS.md`. Note the current phase. If `$ARGUMENTS` is not the current phase, say so before going on.
2. Find the phase file: `docs/plan/$ARGUMENTS-*.md` (zero-pad single digits, so `3` means `03`). If none matches, list the files in `docs/plan/` and stop.
3. Read that phase file.
4. Read every file in its "Read first" section, and only those. Where an entry names specific sections, read only those sections.
5. Reply with:
   - the phase goal, in one line;
   - the unchecked tasks, in order;
   - the acceptance criteria that are not yet met;
   - anything under "Verified" that is still empty but needed by the next task;
   - any pending decisions in STATUS.md that block this phase.

Don't start implementing. End by naming the next task.
