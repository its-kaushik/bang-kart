# Browser Kart Arena | Claude Code build brief

**First playtest goal** — Two friends open a link in desktop browsers, join the same room, fight for three minutes, see the same winner and hit rematch. Neither player installs anything.

## How to use this file

Save this file in the project root. Open that folder in Claude Code and paste the kickoff prompt below. The brief doubles as the implementation plan. The suggested name, balance numbers and technology choices are starting points.

### Kickoff prompt

> Read Kart_Arena_Claude_Code.md in full and follow its build brief. You are the lead gameplay and multiplayer engineer. Inspect the project, give me a short implementation sequence, then build Milestone 1 now. Run it, verify it and give me the exact local playtest steps. Stop there so I can judge the driving and camera before we build combat. Record what works, what you tested and what remains in PROGRESS.md. Do not implement future milestones yet.

### Prompt for each subsequent milestone

> Read Kart_Arena_Claude_Code.md and PROGRESS.md. Check the actual project state. Address my latest playtest feedback first. Then implement only the next unfinished milestone, run its acceptance checks plus earlier regression tests, and update PROGRESS.md. Give me a short playtest checklist and stop. Flag anything you could not verify.

### Prompt for a tuning pass

> Stay on the current milestone. My playtest feedback is [paste observations here]. Reproduce the issue if possible, identify the cause, make the smallest useful change and rerun the relevant checks. Tell me what changed and how to compare the feel before and after. Do not advance the roadmap.

---

# Build brief for Claude Code

## 1. Product and scope

Build an original, fast-loading, third-person 3D kart combat game for desktop web browsers. The first release has one mode, one arena and one kart chassis with different colours. A new player should understand the loop in seconds. Drive through a pickup, line up a shot, fire, dodge, get a KO and go again.

Use familiar arcade mechanics. Create the arena layout, kart silhouettes, interface, naming and art independently. Use original geometric models or assets whose licences permit the intended use. Record external asset sources and licences. Never extract or trace another game's assets, levels or UI.

**Keep version one small.** No account creation, progression, shop, matchmaking service, chat, mobile controls, aerial tricks, boost, racing, memes or custom character editor. No bots required. A solo practice session with targets is enough for testing. Avoid placeholder buttons for future features.

## 2. Engineering approach

Use these defaults for a new repository. If the existing project already has a compatible stack, preserve it and explain any important difference. Check the installed versions and their documentation before choosing APIs.

| Area | Starting choice | Purpose |
| --- | --- | --- |
| Browser | TypeScript, Vite, Three.js, HTML and CSS | Render the 3D arena and a lightweight menu and HUD |
| Game server | Node.js, TypeScript, WebSockets using ws | Run authoritative matches and private rooms in one process |
| Simulation | Shared plain TypeScript with a fixed time step | Use the same movement and collision rules on server and client |
| Verification | Vitest and Playwright or equivalent | Test gameplay rules, two browser clients and rematches |
| Delivery | One production service for static files and WebSockets | Let friends use a single browser URL |

Use a supported Node.js LTS release, a compatible dependency set and a committed lockfile. Organise the code into client, server and shared modules. A single package is fine. Keep rendering, input, network transport, room lifecycle, game rules and tuning values separate. The server must run without a DOM or graphics context.

Start with a 3D scene and simple ground-plane arcade physics. Use circles for kart footprints, boxes or segments for solid barriers and swept hit checks for fast projectiles. Keep the arena flat and avoid overpasses in this release. Use one map definition for visible geometry, colliders, pickups and spawns. Keep movement independent from scoring so a race can reuse it later. Avoid designing a general-purpose game engine.

Provide root commands for development, type checking, tests, production build and production start. Document each one. Prefer a single development command that runs both processes with a WebSocket proxy. Never overwrite unrelated files or discard uncommitted work.

## 3. Build sequence

| Milestone | Playable result | Gate before advancing |
| --- | --- | --- |
| 1. Driving | One kart in an original 3D arena | Driving, collision recovery and the chase camera feel good |
| 2. Combat | Solo practice with pickups and targets | Every weapon is understandable, useful and testable |
| 3. Multiplayer | Two to eight browsers in a private room | Players agree on movement, pickups, damage and KOs |
| 4. Match loop | Timed rounds, results and rematches | Friends can play three rounds without refreshing |
| 5. Browser release | Production build and hosted playtest procedure | A second device can join the same live game when hosting is available |

### Milestone 1 — Make driving fun

Start in the arena immediately. Do not spend the first milestone on a landing page. Show a compact, dismissible control hint and a development-only speed and frame-time display.

| Input | Action |
| --- | --- |
| W or Up | Accelerate |
| S or Down | Brake, then reverse once nearly stopped |
| A/D or Left/Right | Steer |
| Shift | Hold for a tighter handbrake turn with controllable rear slip |
| Space | Use the equipped weapon starting in Milestone 2 |
| R | Reset in solo practice only |
| Escape | Settings or menu. Online play continues |

Allow simultaneous steering, accelerating and firing. Clear keys on blur, tab hiding and menu entry. Prevent browser scrolling while driving. Never capture input while the player types a name or room code.

**Starting handling values** — Use metres and seconds. Try a top speed of 22 m/s, reverse speed of 8 m/s, about 1.8 seconds to reach top speed and 0.7 seconds to brake from full speed. Give steering immediate response, predictable reverse steering and enough grip to exit a corner without spinning. Let the kart slide along walls and recover from corners. Make collision impacts reduce speed without taking control away. Tune by driving.

**Camera** — Start about 6 m behind and 3.5 m above the kart. Look ahead along the driving line. Smooth camera rotation separately from steering. Bring the camera closer near obstructions and restore it gradually. Keep the horizon stable and the kart visible while reversing. Put all handling and camera settings in one easy-to-find tuning module.

**Original test arena — Depot 07** — Build a roughly 100 × 80 m freight depot with a wide perimeter road, two staggered container islands, an exposed central crossing and side lanes for ambushes. Put visible landmarks at opposite ends, such as a yellow gantry and a blue dispatch shed. Use bright paint, chunky tyres, bold kart colours and a clear ground shadow. Keep decoration outside driving lanes. Use simple Hindi and English depot signs where legible. No visual clutter around targets.

**Check** — Drive a full perimeter lap, weave through the middle, reverse out of a corner, brush a wall at speed and switch browser tabs while accelerating. Compare the same scripted inputs at 30 and 60 rendered frames per second. Travel distance and turning should stay consistent. Verify the page actually renders and report browser console errors. Give me a URL and ask me to judge turning, braking and camera comfort.

### Milestone 2 — Build solo combat

Set practice karts and targets to 100 HP with a 3-second respawn. The player then comes back on a fresh press of Space, and targets by themselves. Place eight visible pickup points across the centre and outer approaches. A kart has one weapon slot. Driving over a ready pickup with an empty slot grants one random weapon. If already armed, leave the pickup untouched. Consumed pickups return after five seconds. Use equal odds initially. Add stationary and moving practice targets that respawn. Include a development-only way to select a weapon for repeatable tests.

| Weapon | First tuning pass | Tactical role |
| --- | --- | --- |
| Rocket | One straight shot at 42 m/s. Direct hit deals 100 damage. Splash falls from 60 to 0 over 4 m. | Lead a target down a straight lane |
| Machine gun | 20 rounds, 10 per second, 10 damage each. Hold Space to fire. | Track a moving opponent through a turn |
| Mine | Drop one behind the kart. Arms after 0.8 s, lasts 15 s, triggers within 2 m for 100 damage. | Punish a pursuer |
| Bomb | One forward lob with a visible landing marker, one bounce and a 1.6 s fuse. Deals 100 damage within 2 m, falling to 0 at 6 m. | Deny the centre or hit someone behind low cover |

Use the forward direction of the kart for aiming. Make the bomb's height and obstacle rules consistent in the simulation and renderer. Solid cover blocks direct fire and blast damage. Apply only the highest applicable damage from one explosion to each target. Allow self-damage from explosives after safe launch clearance. Do not award a KO for a self-destruct. A player must release and press fire again to use a newly collected single-shot weapon.

Give each weapon a distinct pickup icon, readable ammo count and clear impact effect. Show a short hit marker, incoming damage direction and the attacker's name on death. Keep debris cosmetic and brief. Test gameplay with audio muted.

**Check** — Verify ammo, cooldowns, weapon depletion, pickup timers, mine expiry, direct versus splash damage, cover, self-damage and moving targets. Fire a rocket at a thin obstacle at full speed and verify it cannot pass through.

### Milestone 3 — Make multiplayer real

Start the networked match from the same arena and combat simulation used in practice. Add a small start screen with a guest nickname, Create Room, Join Room and Practice. Support private rooms for 2–8 players with a short random code and a copyable invite URL. Let the link prefill the room code. Show the roster, host and connection state. Allow the host to start when two players are present. Use an untimed skirmish until Milestone 4.

- The server owns positions, collisions, random pickups, weapon grants, fire rates, projectile hits, HP, deaths, respawns, scores and time. Clients send sequenced controls. They cannot declare hits, positions or scores.
- Start with a 60 Hz fixed simulation and 20 Hz snapshots. Send recent processed input sequence numbers. Predict the local kart, reconcile it to server state and replay outstanding inputs. Smooth remote motion with a small interpolation buffer. Avoid applying hit effects twice.
- Handle one-shot button presses reliably between ticks. Ignore stale input, stop a disconnected kart and clear held controls after a short input timeout. Cap catch-up work after stalls. Keep every room isolated.
- Use 100 HP, a 3-second respawn delay, after which people come back on a fresh press of Space and bots by themselves, and 2.5 seconds of visible spawn protection that ends early only on firing a weapon. Choose an unoccupied spawn away from opponents. Clear inventory on death. Award one KO per enemy elimination.
- Validate message shapes, allowed controls, nickname length, room membership and host actions. Bound message size and rate. Render names as text. Keep secrets out of browser bundles and logs. Use an opaque reconnect token scoped to the player and room with a 10-second grace period. Transfer host duties when the host leaves and clean up empty rooms.

**Check** — Run two independent browser contexts and a separate room. Have both players contest the same pickup in one tick. Exactly one receives it. Shoot, die, respawn, disconnect and reconnect. Confirm both clients agree on score and no events leak between rooms. Exercise a full eight-player room with test clients, and verify a ninth cannot join. Test with artificial latency around 100–150 ms and report visible issues.

### Milestone 4 — Complete the match

Implement lobby → 3-second countdown → 180-second free-for-all → results → rematch. Freeze driving and damage during countdown and after the final server tick. Use server time for the clock. Highest KO count wins. Equal leaders share the win. Deaths appear as a stat only. New arrivals wait for the next round. Reconnecting players can reclaim their place. If fewer than two remain after the reconnect grace period, end the match and return to the lobby.

Keep the HUD compact. Show HP, equipped weapon and ammo, time, personal KOs, leader score and a brief kill feed. Tab opens the full scoreboard. Keep the firing line unobstructed. Use clear visual cues for empty slots, respawn protection and lost connectivity. Make the results screen offer Rematch and Leave. A rematch resets every timer, score, projectile, mine, pickup and kart. Keep the same room link.

**Check** — Use a shortened timer in tests. Verify an end-of-round shot, a tie, host departure, a late join, an interrupted connection and three consecutive rounds. Confirm the production default remains three minutes.

### Milestone 5 — Prepare the browser playtest

- Run type checks, automated tests and the production build. Smoke-test the built client against the real production server. Verify the game in available desktop browsers and list untested ones.
- Target smooth 60 FPS at 1080p on a typical laptop. Measure frame times, download size and server tick duration. Describe the actual hardware and player count used. Cap pixel ratio, reuse geometry and materials, limit particles and provide a low graphics setting. Investigate increasing memory usage across rematches.
- Serve the built client and WebSocket endpoint from one origin. Support a configurable port, secure WebSockets over HTTPS, direct invite links, a health endpoint and graceful shutdown. Document how to use a host that supports a long-running Node process and WebSocket upgrades. Keep one instance while room state is in memory. Clearly state that restarting the service clears rooms.
- Provide a quick-start README for local development, testing from a second device on the same network and hosting for friends on different networks. Explain which URL to share. A localhost link only works on the machine running the server.
- Prepare deployment files. Obtain explicit permission before publishing or spending money. If hosting is unavailable, report the public internet test as pending and provide exact deployment steps for one suitable provider after checking its current documentation.

**Final acceptance** — Two people on separate networks can open the same invite link, play a full match, agree on the result and rematch without refreshing. Distinguish automated, local, LAN and public internet checks. Never claim a test passed unless it was run.

## 4. What to report after every milestone

Keep the response short. Include what I can play, exact commands and browser URL, checks run and results, known issues, and three things to try. Update PROGRESS.md with the last completed milestone, changed tuning values, remaining problems and next action. If a check fails, fix it and rerun it where possible. Keep the game playable between milestones.

## 5. Future work, parked until the base game passes

After the first friend playtest, identify the biggest problem from real matches. Try one change at a time. Candidates include one custom weapon, a limited boost meter, contextual Indian meme cues with a mute option, and a separate checkpoint race using the same kart controller and room system. These are options for later discussion. Do not implement them in the base build.
