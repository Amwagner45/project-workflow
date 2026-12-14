# Project workflow

The roadmap lives in `docs/roadmap/phases/`. Keep decisions in
`docs/roadmap/decisions.md` and phase evidence in the phase files. The planner computes readiness from dependencies and run reports.

1. Define the outcome, exit checks and any owner decisions before starting a phase.
2. Pick a ready task or a suggested batch from the planner. Work in order and record assumptions in the decision log.
3. Start a run and use structured reports for progress, blockers, and completed checks. Link the PR or artifact in the terminal report if available. Keep credentials and raw logs out of report notes.
4. When implementation and exit checks pass, move the phase to `review`. Give the owner the candidate revision, verification results, and review instructions. Record their verdict. Mark the phase `done` after a pass.
5. Keep delayed decisions or follow-ups in the roadmap. Resume an interrupted run by its ID or close it before starting another run on the same tasks.

The planner is read-only. Edit Markdown in your normal review workflow. The
`.workflow/` directory holds local run history and belongs in your ignore rules.
