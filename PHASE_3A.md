# Phase 3A | Friends’ night

**Goal** · Six to eight people on different networks can follow one link, understand the controls, finish a fair match and decide whether to play another. Keep driving and weapon balance unchanged for the first session.

This is a proposed sprint based on the 24 December audit of `822a591`. It contains separate prompts for parallel work. Give each session the common instructions and its own assignment. Roles are suggestions based on the merged contributions. If the team is smaller, the same person can handle lanes in sequence.

## Start here

1. Use [Railway](https://bang-kart-production-9c1ea696.up.railway.app/) for the playtest. The team confirmed it as the official deployment. Yashneet’s audio PR #8 has merged. Both items are closed.
2. Check current remote main before starting. The audit found local main 20 commits behind. Skip anything already fixed and record the test proving it.
3. Pick one integration owner for `src/client/main.ts`, overlapping shared changes, progress notes and final review. Keep the production service stable during playtests. A deploy disconnects all current rooms.
4. Keep the current 300-second clock, immediate late join, most KOs then fewest deaths, and shared exact ties for this session. The original brief differs on these points. Record any later change as a design decision.

## Common instructions for Codex CLI and Claude Code

```text
Read AGENTS.md, CLAUDE.md, current project notes and this Phase 3A brief.
Work only on your assigned lane in a separate branch or worktree from current remote main.
Check the current implementation against the audit first. Preserve other people's work.
If the issue is already fixed, verify it and report the evidence instead of rebuilding it.
Use the existing package manager and project scripts. Keep existing gameplay, cosmetics,
audio settings, arena layouts and network behaviour outside your assignment unchanged.
Coordinate a shared-file change with the integration owner before editing it.
Add focused regression checks. Run relevant tests and record the exact commands, results,
base revision, changed paths, screenshots where useful and remaining uncertainty.
Keep your notes in the task report. The integration owner updates PROGRESS.md once.
Do not deploy, change hosting settings, push, merge or modify production data.
Stop after the assigned lane. Report anything requiring a repository owner or human tester.
```

## A · Codex CLI | Reconnect and results

Suggested reviewer · Saksham. Primary scope · `src/server/room.ts` and focused network tests.

```text
Reproduce the audit case locally with at least three players so the match stays active.
A player at 46 HP leaves for 4.2 seconds and rejoins the same seat at 100 HP with no
death. Inspect the current 3-second removal and 30-second seat reservation rules.

Keep the seat reservation and authoritative state. Reconnecting must grant no free
health, ammo refill, protection, respawn, score or cosmetic change. Preserve legitimate
damage or elimination during the grace period. Use match time for timers. A player
who legitimately respawned may have full HP. Avoid duplicate karts and duplicate KOs.

Keep a match-scoped record for participants who actually played. A departed leader must
remain visible in final standings, marked as left, with their earned KOs and deaths.
Preserve the existing ranking rule for this test. Rejoining the same seat must update
one row. Keep historical rows separate from active player counts and host eligibility.
Check how the results schema handles more than eight historical participants if a seat
is reused. Coordinate any required client or codec change with the integration owner.

Test a short drop, 4.2 seconds, both sides of the actual grace and expiry thresholds,
damage or KO during disconnection, a departure near the finish, a rejoin, host transfer,
an expired seat and a rematch. Compare the results on two clients. No stale scores
or timers in the new round. Preserve the existing single-player return-to-lobby rule.
```

## B · Claude Code | First online match

Primary scope · online lobby, countdown, HUD, form input and browser checks. Leave results rendering to the integration owner.

```text
Inspect src/client/screens/, src/client/net/matchHud.ts, src/client/input.ts and the
existing practice help. Open a fresh guest profile directly on an invite link.

Show compact keyboard instructions in the lobby and through the online countdown.
Use the current bindings. Suggested copy follows.
WASD / arrows · Drive     Shift · Slide     Space · Use weapon
Find a crate. Most KOs wins. Fewer deaths breaks a tie.

Design for the existing cream panels and yellow accents. Keep the start number,
road, timer, weapon card and health visible. Do not copy the practice debug panel,
reset key or drill commands. Late joiners bypass the countdown, so give them a
dismissible hint in play. Make help easy to reopen through the online menu.
Avoid trapping keyboard input or changing countdown length. Escape should close
Create and Join forms even when a text field has focus. Preserve typing and Enter.

Test host, invited guest, late guest, returning player and rematch. Check a small
laptop and a desktop viewport. Test that help never steals steering or firing.
Capture the invite flow, countdown and a late join. Leave mobile driving out of scope.
```

## C · Integration owner | Automated checks and combined testing

```text
Inspect current PR checks. If absent, add a small workflow using the existing lockfile
and scripts for type checks, unit and network tests and a production build. Keep the
browser suite as an integration check if it needs a separate runner. Report checks
actually run and any skipped. Avoid editing the same modules as the other lanes.

Review the combined changes on an integration branch. Verify both maps, three or
more independent clients, one late join, reconnect, matching result rows and a
clean rematch. Check cosmetics after reconnect. Confirm the working room link
opens the intended room. Update the shared progress file once. Stop before deployment.
```

## Audio during the playtest

Use the merged audio build. Ask players if the engine or weapons drown out dialogue. The audit flagged permission records for the 14 original meme lines separately from PR #8. Track those records separately from the multiplayer fixes.

## Playtest card | 20–25 minutes

Use one fixed build, six to eight keyboard players on at least two home networks, two newcomers where possible, and one ordinary laptop. Record the build, browser and device class. Do not record room tokens or private addresses. Schedule any reconnect drills separately from the fun test.

| Round | Setup | Observe |
|---|---|---|
| 1 | Depot 07, five minutes. Share only the invite. Hold back verbal coaching for the first minute. | Who starts driving, finds a crate and fires unaided? Note the first question and time to first encounter. |
| 2 | Bellshot Bay, same group and rules. Use the lobby to switch maps. | Quiet stretches, use of the upper deck, mistaken water expectations, missed shots, frame drops and the funniest interaction. |
| 3 | Ask “Another round or stop?” before suggesting a map. If the group stays, let them choose. | Record who stays, who asks first, the chosen map and the actual reason. If they stop, count that as useful evidence. |

| Record per round | Depot 07 | Bellshot Bay | Optional rematch |
|---|---|---|---|
| Players started / finished | | | |
| New players driving and firing unaided / total new | | | |
| First encounter / longest quiet stretch | | | |
| Memorable return, save or shove | | | |
| Pickup someone wasted to clear their slot | | | |
| Score or connection disagreement | | | |
| Audio masked a useful cue | | | |
| Slowest device and visible stalls | | | |
| Players choosing another / eligible | | | |

**Ask individually** · Which moment would you clip? What felt unfair? Which weapon did you want to get rid of? What would bring you back tomorrow?

**Proposed decision rule** · Fix any inconsistent score, free heal, broken invite or inability to join before adding features. Aim for every newcomer to drive and fire without coaching and at least two thirds of players to choose the optional rematch. A single group is a directional test. If fights are too far apart, test drift boost next. If players reach fights but keep throwing away utility items, test shove credit or a new special first. Change one thing per comparison.

## Evidence behind the brief

The supplied audit reports 04, 05 and 08 document network behaviour, match rules and defects. Report 09 records the audio work as it stood at audit time. The team subsequently confirmed the Railway deployment and the merge of PR #8. Screenshots multiplayer/05-countdown, 06-match-start-hud, 12-results-host and 13-results-guest illustrate the audited match flow. This brief does not claim a new build verification or human playtest.
