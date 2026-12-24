# Depot 07 • Phase 2C.4

Put the phase-2c4 folder at the root of the game repository. These files are instructions and design references. Keep them out of production assets.

## 1. Send to Claude Code while Codex builds 2C.3A

> Read the applicable AGENTS.md and CLAUDE.md, then phase-2c4/BRIEF.md. Inspect the reference images and execute Task A only. Codex is working on the 2C.3 kart bodies in parallel. Treat all pre-existing files and the entire 2C.3 work area as read-only. Build the 18 cosmetic visuals in new, isolated files, verify them with the existing drivers and Apex where possible, and write phase-2c4/TASK-A-HANDOFF.md. Work through implementation and testing now. Stop before integration.

## 2. Finish the kart integration

After Codex finishes 2C.3A, have one agent complete **2C.3B** using the previous package. If Claude is still doing 2C.4A, either wait for it or let Codex run 2C.3B in the same checkout. Only one agent should edit shared files. Confirm the six karts and twelve drivers work together in Garage and local practice. Keep the new cosmetic modules independent until Step 3.

## 3. Send to Claude Code once both branches of work are present

> Read the repository instructions, phase-2c4/BRIEF.md and phase-2c4/TASK-A-HANDOFF.md. Confirm the completed 2C.3B and cosmetic sources exist in this checkout. Execute 2C.4 Task B. Integrate the Style tab with the current driver, kart and temporary practice flow. Run the checks in the brief using phase-2c4/QA.csv. Capture the six example looks from the running game, report exactly which checks ran, fix regressions and stop before 2C.5.

If using separate worktrees, bring the finished source files and handoff together before integration. No agent should overwrite another agent's changes.
