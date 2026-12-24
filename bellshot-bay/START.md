# Bellshot Bay • Arena 02

Copy the bellshot-bay folder into the repo root. Launch a free Codex CLI or Claude Code session with the current driving build available. The first prompt can run alongside multiplayer work. Keep shared integration with the session responsible for multiplayer.

## First prompt • Standalone map

```text
Read the existing repo instructions and progress notes. Then read
bellshot-bay/BRIEF.md and layout.json and visually inspect the tactical
plan PNG and both concept images there. Implement Task A only.

Create Bellshot Bay as an original playable 3D arena using our existing
kart, camera, controls and renderer in a standalone development preview.
Keep Depot 07 untouched. Another session may be editing multiplayer.
Write only new map-specific modules, preview files, tests and handoff.
No edits to shared gameplay, network, registry, menu or build files.

Prove the two-level crossing and both side drops with simple geometry
first. Test real driving, floor selection, projectiles and camera clearance.
Once the crossing works, finish the cel-shaded shipwreck, animated bell
and crab, shoreline, four landmarks, spawn candidates and pickup nodes.
Use the layout data as the dimensional guide. Do not use concept images
as the map. Compare actual screenshots to the concepts and refine.

Start the preview, run tests and give me the URL, controls, captures,
measured results and bellshot-bay/HANDOFF.md. If existing physics cannot
support height in isolation, demonstrate the crossing in the preview,
document the missing capability and distinguish it from live game support.
Do not edit the other session's files or start Task B.
```

## Second prompt • After both the map preview and multiplayer are available together

```text
Read the repo instructions, bellshot-bay/BRIEF.md and HANDOFF.md.
Execute Task B only. Verify the real authored map and the multiplayer
implementation are present in this checkout. Connect Bellshot Bay as a
second selectable arena for practice and private rooms. Preserve Depot 07
as the default. Share one versioned layout and collision implementation
between the server and client prediction. Test actual clients above and
below the deck, weapon ownership, the single bell event, spawns, room
isolation, late joins, reconnect, rematch and switching back to Depot 07.
Run the project build and tests. Report actual results, remaining gaps
and the local playtest URL. Do not ship an unverified two-level map into
the default room rotation. Do not change cosmetics or add game modes.
```
