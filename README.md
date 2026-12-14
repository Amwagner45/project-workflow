
# Project Workflow

A personal toolkit for running projects with a Git-backed roadmap, review gates, and a local view of work in progress. Use the skills on their own, or install the roadmap conventions and run the planner with Node.js 22 or newer.

## Start a project

From this repository, run the commands below with the destination project's path. The initializer adds a starter phase, a decision log, a workflow guide and project-scoped Codex skills. It preserves existing files and adds the local state folder to the project's ignore rules. Add a link to `WORKFLOW.md` from your project's agent instructions when you want every session to pick it up.

```sh
node planner/cli.mjs init --project ../my-project
npm run plan:check -- --project ../my-project
npm run planner -- --project ../my-project
```

Open the loopback URL printed by the planner. It shows phases, task readiness, exit criteria, suggested batches, decisions, recent run events and elapsed-time summaries. Refresh after editing the roadmap or reporting a run. To try a bundled example without initializing another project, use `--project template`.

## Roadmap conventions

Phases are flat-frontmatter Markdown files in `docs/roadmap/phases/`, with numeric IDs and filenames such as `01-pilot.md`. The phase fields are `phase`, `title`, `status`, `goal` and optional `depends_on`. Phase status is `planned`, `in-progress`, `review` or `done`. A dependent phase waits until its prerequisites are done.

Under `## Tasks`, use a stable ID matching the phase number, such as `- [ ] **1.1 Define acceptance checks**`. Use `[x]` for done and `[-]` for retired. Each task has indented `Delivers`, `Check` and `Size` bullets. `Blocked by` takes comma-separated task IDs. Under `## Exit criteria`, use one standard Markdown checkbox per criterion.

A phase's suggested batch advances in file order. Its default budget is six points, with sizes S/M/L/XL worth 1/2/4/6. A first ready task that exceeds the budget can run alone. Review gates, active reservations, and unmet prerequisites stop batching. A single ready task can also be selected directly. Pass `--budget` to use the same custom limit in status, planner and run commands.

Add `Owner gate: yes` to the review task or any task that needs explicit approval. When the owner approves, add `Owner approval: <approver, date, evidence>` before checking off the gate. Record the candidate and verdict in the phase file. See the [example phase](template/docs/roadmap/phases/01-pilot.md).

## Git workflow and unattended work

Use one scoped branch and worktree per change. In a basic setup, branch from the current integration target, verify the task's check, commit the change and roadmap evidence together, and open a reviewable PR. Update from the target branch and rerun verification before merging if the target moved. Follow the project's approval rules for merge and release.

For larger projects, integrate a phase on a staging branch and pin the candidate that goes to the owner. Later phases can be prepared on separate branches when dependencies allow. Promote reviewed candidates in dependency order. For scheduled work, run `status`, select the relevant phase's suggested batch, and reserve it with `run start`. Apply the same budget on both commands. Resume existing work by its run ID and stop when no work is eligible. The runner and scheduling permissions are yours to configure.

## Report a run

The start command prints a run ID. Pass it to later reports. A blocker keeps the reservation until the same run resumes or closes. Use `done` or `failed` to release it. Update the phase checklist through your normal Git changes.

```sh
node planner/cli.mjs run start --project ../my-project --tasks 1.1,1.2 --model example --effort medium
node planner/cli.mjs run progress --project ../my-project --run RUN_ID --note "Acceptance check is ready."
node planner/cli.mjs run done --project ../my-project --run RUN_ID --note "Smoke check passed. PR link goes here."
node planner/cli.mjs status --project ../my-project
```

Reports take short notes, timestamps, task IDs and optional model and effort. Completed run durations are grouped by model and effort. The SQLite history stays in the project's ignored `.workflow/` directory. If several worktrees need to share reservations for the same project, give all of them the same absolute `WORKFLOW_STATE_DIR`. Use a different state directory for each unrelated project. The browser dashboard binds to loopback and reads the roadmap and reports. Keep notes free of secrets and raw command output.

## Skills

- [Project roadmap](skills/project-roadmap/SKILL.md) defines the plan, task checks and dependencies.
- [Phase review](skills/phase-review/SKILL.md) packages proof for a pinned candidate and records the verdict.
- [Project run observability](skills/project-run-observability/SKILL.md) makes blockers, progress, and verification visible.

Run `npm test` to verify the toolkit.
