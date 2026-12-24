# Phase 2C | First playable audio pass

## Prompt for Claude Code or Codex CLI

Read the repo instructions, the relevant 2B changes, this brief, SOURCES.md and audio/cues.json. Inspect the actual project. Implement audio only for **#16 Gully Cricket, #13 Jaldi Wahan Se Hato and #6 MKB Aag**. Keep their gameplay and graphics intact. The other 11 rows are cues reserved for later. Start integration from the checkout that contains the first playable 2B batch. If another session is still editing those files, keep changes isolated until that handoff.

This revision includes all 14 speech clips as 48 kHz mono PCM WAVs plus the five prior weapon effects. Read SOURCES.md for four provisional alternate lines and two wording variants. Use actual clips only. The owner will handle clearance before release. Never fetch recordings from the reference links at runtime.

Use the audio directory under your project's static root. Preserve unrelated assets. Load only enabled abilities. Use the voice path on each item, never the earlier generated previews or the combined listening reel. Respect scope and explicit flags. Null effects stay silent. Use the existing effects for other weapons if already implemented. Do not add gameplay features in this task.

### What to wire first

1. Unlock or resume browser audio on the first player gesture. Decode the five included effects and any enabled original voice clips once and reuse the buffers. Use the existing audio system where available. Let driving start if audio is unavailable. Never replay a backlog of missed events when loading finishes.
2. Map audio to confirmed gameplay events. Each acquisition has its own use identifier. Deduplicate activation by owner and use ID, including predicted events and any later network confirmation. The activation line fires on first use, never on pickup. A fresh pickup gets its own line. Play real effects immediately even when voices are muted.
3. For the bat, play the voice on swing one. Play the swish on each swing and the crack only on a registered hit. For the horn, play one blast with the shout, even when it moves many objects. For flames, run the seamless loop from trigger down to release or empty. Ramp in and out over roughly 15–35 ms. A second burst from the same tank restarts just the flame. Play the ignition pop on a target catching fire, with a short per-target cooldown.
4. Stop all relevant loops on depletion, death, reset, leaving practice, focus loss and tab hide. No accumulated audio nodes after repeated restarts. Keep ability state in the existing simulation. Audio must never change damage, fire cadence or input handling.

### Mix rules

- Group controls into master, meme voices and effects. Persist volume and mute choices locally. A streamer option drops explicit voice lines and their captions while keeping gameplay cues. Keep music outside this task.
- Let the local player's voice cut ahead of a nearby voice with a short fade. Limit speech to one line at a time. Drop an interrupted or late joke. Leave essential warnings audible. Keep Mr. India activation completely local in a future pass.
- Start with local voices centred and close. Pan remote actions relative to the listener. Start remote voices quieter and fade them out by about 25 m, then tune in the actual arena. Use small independent gain controls per file. Rough starting linear gains before the master are VO 0.85, swing 0.5, hit 0.9, horn 0.32, flame 0.35 and ignite 0.5. Adjust by ear. Keep headroom during pile-ups.
- When VO plays, gently lower sustained weapon noise by around 4 dB. Restore it over 120 ms after the line. Never duck bomb countdowns or airstrike warnings. Keep visual warnings readable when muted.
- Avoid downloads of the unimplemented powers. Use the shipped 48 kHz mono PCM WAVs for the first test. If later optimising for size, compare the flame seam, latency and mobile decoding before changing formats.

### Acceptance tests

Play the three equipped powers separately. Compare each activation with its WAV. Keep the voice independent of weapon effects.

| Action | Expected |
| --- | --- |
| Three bat swings, two contacts | One line, three swishes, two cracks |
| Horn hits five targets | One voice, one blast |
| Tap, hold, then tap one flame tank | One line and three distinct flame bursts. No idle flame after release |
| Hold flames for the full tank | No click at the loop seam or repeated dialogue |
| Pick up another tank and fire | Fresh activation line |
| Mute voices, respawn, switch tabs, restart | No stuck loop. Effects still work with voices off |
| Simultaneous nearby voices and local fire | Local line wins. No queue or repeated damage audio |
| Remove one file in a test fixture | Only its cue falls silent. No crash or repeat requests |

Run available checks and exercise the real browser flow if possible. Report the browser URL, controls, tests actually run and any unverified audio behaviour. Stop for the owner's listening test before expanding beyond these three powers.

