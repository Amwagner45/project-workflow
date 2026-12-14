---
phase: 1
title: Pilot
status: planned
goal: Verify that another person can complete the core workflow from the handoff.
depends_on:
---

## Scope

Build the smallest complete workflow and validate it with a reviewer.

## Exit criteria

- [ ] The core workflow passes its smoke check.
- [ ] A reviewer can follow the handoff instructions.

## Tasks

- [ ] **1.1 Define the acceptance check**
  - Delivers: A reproducible smoke check with a clear expected outcome.
  - Check: Someone else can run the check from the instructions.
  - Size: S
- [ ] **1.2 Implement the pilot**
  - Delivers: The core workflow and a concise handoff.
  - Check: The smoke check passes against the candidate.
  - Blocked by: 1.1
  - Size: M
- [ ] **1.3 Review the pilot**
  - Delivers: A candidate revision, evidence and the owner's verdict.
  - Check: Record the pass and tick the exit criteria before closing the phase.
  - Blocked by: 1.2
  - Owner gate: yes
  - Size: S
