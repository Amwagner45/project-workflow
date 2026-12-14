---
name: project-roadmap
description: Create or maintain a Markdown roadmap with phased deliverables, task dependencies, acceptance checks, and a decision log. Use when a project needs a plan that agents can implement and a local planner can validate.
---

# Project roadmap

Use the project's existing roadmap and conventions when they already serve this purpose. For projects using Project Workflow, read `WORKFLOW.md` and the phase files in `docs/roadmap/phases/`.

- Define an observable phase outcome, scope, exit checks, and a final owner review task. Keep stable IDs and give each task a deliverable and a check.
- Add dependencies only for real prerequisites. Mark the specific task that needs owner approval as an owner gate.
- Resolve consequential open decisions before the tasks that depend on them. Keep accepted decisions, proposals and superseded decisions distinguishable. Record defaults taken during approved unattended work for later review.
- Validate the roadmap after edits. Work from the eligible batch or a ready task and record evidence when completing a task.
