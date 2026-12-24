# Bellshot Bay
## Private deathmatch • 2–8 drivers • Second arena

**The play.** A driver takes the crate on a salvaged ship deck. The brass bell rings. Below, a rival hears it, brakes and watches one opening. The driver drops out the other side and fires back. The open top lane gives you options at the cost of announcing your position.

**First playtest question.** After losing a chase, can someone recognise the route their friend took and intercept them next time?

### Reference priority

1. Keep the actual game's handling, shared collision shape, approved cosmetics, weapon balance and visual language. This is an additional map.
2. Use layout.json for coordinates. The PNG and SVG plan show the same blockout. Each W equals the shared collision width of a kart, independent of its cosmetic body. Start at 100 W east–west and 68 W north–south. North is negative Z, Y is vertical. Select one scale for all clients. Calibrate to the real turning radius, speed and camera before freezing dimensions.
3. Use 01-bell-deck.png for the climb, distinctive bell, blue-helmet Rookie and red Apex. Use 02-tide-cut.png for the lower approach, scale contrast and splash colour. These concept shots exaggerate some props and contain extra crates. Follow the data for exact crate positions and openings. Keep one lighthouse at the northwest landmark. Place the bell near the western lip, with no post in the lane. Skip extra launch pads and airborne pickups.
4. The island theme is inspired by the requested reference. This map has its own geometry, visual motifs, routes and gameplay cues. Build original meshes and textures. Do not import or trace outside game assets.

## Task A • Prove the chase before dressing the island

Create new map-only modules alongside existing arenas and an isolated dev entry using the existing toolchain. Reuse the game renderer and kart via read-only imports where possible. Avoid changes to shared code while multiplayer is in flight. Use an available local port. Provide reset-to-west-ramp, reset-to-south-cut and free-camera actions in this preview only. Add a visible debug toggle to display surfaces, spawns and pickup IDs. Use the real driving model wherever available and report any substitutes.

### Geometry and collision

- **Bell Deck.** Ride west to east or reverse. Over |z| ≤ 5 W, the ramp surface from |x| = 30 to 11 rises from ground to 4.2 W. The starting height function in this interval is 4.2 × (30 − |x|) / 19. The centre is flat. Smooth the toe and crest if needed, identically on server and client. Keep both ends open. Ensure a low-speed kart can crest and a full-speed one can stay on the deck.
- **Tide Cut.** The ground runs continuously under the flat deck for |x| < 11 W. The visible water strip is only 12 W wide. The shoulders are also driveable. The deck underside is at 3.6 W. Give the real tallest driver, accessory and camera enough headroom. Use a short camera boom sweep and smooth return under the hull. Do not switch floors because an object is near the top surface in plan view. The wet strip has full grip, no damage, no speed penalty and no extra physics. Use short-lived tyre splashes and small ripples.
- **Side drops.** Leave both long sides open along |x| ≤ 7 W at the crest, with painted yellow lip markings. Keep rails on the rest of the bridge sides and cap the ends smoothly. Preserve lateral momentum and normal gravity off a gap. Use swept landing checks, including diagonal approaches. No automatic jump or speed boost. Prevent guardrails, ramp sides or camera geometry from catching wheels. If integration needs new vertical physics, make that dependency explicit.
- **Structure.** The ramp bases are solid from the sand to their local top. The flat section is a slab from 3.6 to 4.2 W. Build just one continuous collision surface at each seam. Vehicles on different levels cannot hit each other through the deck. The slab stops projectiles, damage, fire and shockwaves passing straight through it. Preserve legitimate hits through open air or around an opening. Ground level cannot collect the upstairs crate. Use height-aware range and visibility queries for mines, grenades, pickups, camera and kart contacts.
- **Beach loop.** A continuous outer flanking route curls around four strong cover silhouettes. The driveable sand includes all space inside the perimeter except solids. Ground cover ellipses in the data are the collision footprints. Give them believable rock or timber bases that meet the sand. Keep small details inside those bases or outside the arena. The light strip in the plan suggests a route and carries no rule. A visible perimeter of rocks, dock pilings and rope floats guides karts back in. No invisible cliffs, instant water deaths or slow sand.

### Give each quadrant its own callout

| Callout | Silhouette and colour | Fight |
|---|---|---|
| Lighthouse • NW | White tower with red bands on black basalt | Lose a rocket behind the base and reappear beside the ramp. |
| Palm Fort • NE | Two windswept palms above a green stockade | Cut between the fort and hull for a short-range ambush. |
| Fish Market • SW | Low coral awnings, stacked baskets and a painted fish | Feint around the stall and double back with the bat. |
| Dry Dock • SE | Ochre crane holding a small blue skiff inside the cover footprint | Listen for the bell and intercept the south landing. |

Keep the landmarks large enough to call out in a Discord match. Use two or three flat lighting bands, strong silhouettes, warm light, cyan shallows and dark outlines consistent with Depot 07. Slow flag motion, small foam lines, crab eye movement and occasional distant gulls are enough. Reserve gold for pickups, the bell and navigational paint. Avoid shiny hazards that resemble crates. Keep particles away from the aiming line. Restrict overhead props to non-playable footprints or clear the full camera envelope. Use cheap stylised water, instanced repeats and shared materials. Skip real-time planar reflections and dynamic water simulation.

### Crates and spawns

Use the existing random-crate pool, ownership and cooldowns. There are 11 candidate positions. P11 is on deck at (0, 4.2, 0) in XYZ. Its successful collection alone triggers one short spatial bell chime, a bell swing and a small crab hop. Play once per confirmed pickup event in that room. No bonus damage or special loot. Avoid triggering from crate respawn, failed collection, late join or overlapping karts under the deck. No voice line. Keep the visual signal readable when muted. Use the existing SFX bus and keep the chime quieter than weapon warnings. Preview locally with a trigger if gameplay events are unavailable.

S01–S08 are initial candidates. S09–S12 provide alternatives. The aimXZ value is a heading target only. Choose well-separated openings for smaller groups. For respawns, reject occupied, hazardous and obstructed positions, then prefer low enemy visibility, separation and varied recent usage. Never force a spawn into the deck, landing zones or a mine. If all are unsafe, use the game's safe retry and spawn protection rules.

### Task A acceptance

1. Drive a continuous perimeter lap both ways, each inner flank, both ramps and both underpass approaches. Check the widest visual body and tallest available accessory. Confirm a kart can reverse out of every corner.
2. Take north and south drops at low and high speed. Check the camera and reset state at the lip, on landing and after respawn. Compare sustained movement at 30 and 60 FPS.
3. Place two test karts at the same XZ and different heights. Check crate ownership, weapon obstruction and camera placement. Record any unavailable tests as pending.
4. Capture from both concept viewpoints, directly below the deck, both drop approaches, and overhead with the debug overlay. Review daylight legibility at laptop size. Compare frame time and draw calls with Depot 07 on the same hardware. Document any visual compromises.
5. Write HANDOFF.md with paths, actual APIs, run command, controls, screenshots, calibration changes, timings and dependencies. Stop before integration.

**Design checks already performed.** At 0.125 W grid spacing, a ground-only clearance check with a 1 W radius disc connected all 12 spawn points, 10 ground crates, both ramp approaches and both underpass exits. First 3 W along each initial heading were clear in that model. The closest candidate pair was 12.81 W apart and the closest spawn-to-crate distance was 9.90 W. This excludes steering radius, elevation, moving opponents and real weapon tests.

## Task B • Private rooms and practice

- Register bellshot-bay as a separate selectable map. The host picks the map in the lobby. Display it to everyone and lock the selection for the match. Keep current Depot 07 defaults and old saved choices functional. Support practice without a server. Never replace the garage backdrop.
- Use one validated map ID, revision and aligned units per room. Authoritative movement, collision, spawns, crate state and hit tests must use the same layout as prediction. Keep dynamic pickups and effects per room. Send surface, height and airborne state as needed by the actual protocol. Resolve late joins and reconnects from current state without replaying past one-shot sounds.
- Test a real two-client crossing in both directions. Try a rocket, flamethrower, mine, grenade and shockwave above and below. Verify legitimate cross-level hits around the deck edge. Check bat reflection and loot on the ramp. Have two players contest P11 while a third drives underneath. Confirm one award and one sound per listening client. Test rematch, full teardown, another room simultaneously on Depot 07 and host changes.
- Playtest at 2, 4 and 8 players where possible. Track first contact, repeated spawn deaths, deck camping, sightline length and stuck recoveries. If two drivers spend much of a match searching, test closer initial spawns before changing the island. If eight jam the crest, widen exits before adding another route. Separate live tests from scripted previews. Keep the existing arena available while resolving any collision or room regressions.
