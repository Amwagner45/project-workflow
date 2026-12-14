---
name: project-run-observability
description: Track planned work as structured runs with timestamps, task IDs, blockers, verification, and artifact links. Use when implementing a roadmap batch or diagnosing missing or stalled progress in a Project Workflow project.
---

# Project run observability

Read `WORKFLOW.md` and use the planner CLI documented by the project or the workflow repository.

- Start a run before work, with the task IDs and optional model and effort. Reuse the same run ID when resuming an interrupted session.
- Report meaningful progress or a blocker. Close the run with done or failed and name the actual check, outcome, and PR or artifact when available. A done run reports execution and the phase file records accepted completion.
- Store concise notes and links safe for their audience. Leave transcripts, environment output, tokens, and personal information out of the run log.
- When checking a stalled run, compare its last event and the project's actual state before restarting. For automation, use the suggested batch as input to a runner you have been authorized to operate. Keep owner-gated tasks out of unattended batches.
