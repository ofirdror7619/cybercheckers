# Unified warriors and battle-worn arena

[Interactive review](../evidence/arena/index.html) · [Arena tour](../evidence/arena/arena.mp4) · [Cyan attack](../evidence/arena/attack.mp4) · [Amber attack](../evidence/arena/amber-attack.mp4)

**For Ofir’s review.** Both factions now use one warrior, one hammer and the same six-stage attack. Chrome recorded the game and the review camera directly. The arena tour is a silent, full-window 1080p recording at 25 FPS with the Hebrew interface. The two short 1080p clips include the live game canvas and master audio, encoded at 60 FPS. A quarter-speed switch is available in the gallery.

[![Starting board with matching portraits](../evidence/arena/opening.png)](../evidence/arena/opening.png)

## Visual evidence

| Subject | In-game views |
| --- | --- |
| Unified design | [Both factions](../evidence/arena/pair.png) · [Cyan](../evidence/arena/three-quarter.png) · [Amber](../evidence/arena/amber.png) · [Cyan king](../evidence/arena/king.png) · [Amber king](../evidence/arena/amber-king.png) |
| Portraits and board | [Cyan card](../evidence/arena/Cyan-card.png) · [Amber card](../evidence/arena/Amber-card.png) · [Opening](../evidence/arena/opening.png) · [Selected warrior and legal moves](../evidence/arena/selected.png) |
| Permanent wear | [Cracked concrete](../evidence/arena/cracks.png) · [Old strike and exposed ties](../evidence/arena/old.png) · [Gravel and fragments](../evidence/arena/gravel.png) |
| Capture | [Anticipation](../evidence/arena/anticipation.png) · [Wind-up](../evidence/arena/wind-up.png) · [Swing](../evidence/arena/swing.png) · [Opponent hit](../evidence/arena/contact.png) · [Floor contact](../evidence/arena/floor.png) · [Fall](../evidence/arena/reaction.png) · [Recovery](../evidence/arena/recovery.png) |
| Match damage | [New impact](../evidence/arena/fresh.png) · [Burn](../evidence/arena/fire.png) · [Scorch](../evidence/arena/scorch.png) · [Both marks](../evidence/arena/both-marks.png) |
| Persistence | [After 46 actions](../evidence/arena/endgame.png) · [After restart](../evidence/arena/new-match.png) |
| Camera checks | [Crowded capture](../evidence/arena/crowd.png) · [Kings at the edge](../evidence/arena/edge-H8.png) · [Camera disabled](../evidence/arena/disabled.png) · [Hebrew setting](../evidence/arena/settings.png) |

The isolated model views use the normal game renderer with a neutral background. The tour uses a sparse review position to expose the old surface wear. It then shows E3 jumping D4 to C5, followed by F4 walking to E3 despite an available capture. The arena shows one new impact and a scorch at E3. The later six-piece position comes from a fresh opening and the [first 46 actions](../tests/endgame.mjs) of the verified 48-action match. This section uses reduced motion. A restart through the toolbar returns to all 24 pieces.

## Rendering decisions

- Both armies share [one Blender source](../art/cyan.blend), one 15,460-triangle body and hammer mesh, a single crown geometry and one 16-joint layout. Each piece owns its animation state. Two small palette pairs map the same paint and visor slots to blue and cyan or orange and amber. The same baked occlusion, grain, packed surface and normal maps cover all 24 bodies. [Asset and export notes](assets.md) include the portrait rendering process.
- The board retains its footprint, picking plane, traditional orientation, camera rotation controls, Hebrew labels and playable base pulse. The [arena reference](../reference/board-reference.png) guides the placement of damage. An eight-square-wide texture set allows fissures to run across seams. The arena batches the 64 slabs, static rubble and contact shading separately. Edge chips, dust, mineral grain, wear on rails, exposed metal and vent haze stay independent of match state.
- At normal speed the rotational attack lasts 1.98 seconds. The opponent hit at 60% plays the strike, spark burst, camera impulse and held pose. Intermediate jumps finish high. The last jump uses a lower follow-through at 73.6% (about 1.46 s). Only a transformed point on the hammer shoe within 0.002 square widths of the board can generate the concrete mark, dust and grit. A king's longer handle has a separately calibrated pitch in this same pose.
- Burns leave a soot stamp on the actual penalty square. A single 96-vertex mesh holds up to 24 marks. Each mark corresponds to a removed warrior. Five additional fixed particle pools handle dust, grit, lingering smoke, embers and the perimeter vents. A new game clears the temporary layer and residual particles. No physics engine, service, paid API, subscription or commercial asset was used.

## Verification

- The production build and all 34 rule and match tests passed. Both files in `src/game` are byte-identical to the beginning of this iteration. The earlier change from 1.49 to 1.98 seconds remains in the workspace. No gameplay, promotion, localization or indicator changes were required.
- [Rig measurements](../evidence/arena/rig.json) verified one shared body geometry, one crown geometry, two finishes and 24 independent skeletons. Across 1,206 regular and king pose samples the grip stayed aligned and the lowest sampled hammer vertex at floor contact was within 0.000001 squares of the plane.
- [Damage replay](../evidence/arena/damage.json) recorded 13 final-jump impacts and two burns after 46 actions. Three intermediate jumps left no marks. Restart returned both counters to zero and disabled the mesh. The first ground hit emitted 19 dust and 11 grit particles. The arena test checked the previous mark persisted through the next burn.
- [Chrome gameplay checks](../evidence/arena/browser.json) covered input, camera controls, context loss, 30 repeated interruptions and production startup. [Localization checks](../evidence/arena/localization.json) covered ten viewport sizes and measured the playable indicator. [Camera checks](../evidence/arena/camera.json) covered edges, chains, kings, setting persistence, impact timing, restoration and interruption.
- [Custom positions](../evidence/arena/custom.json) passed 19 runs across 15 positions. [Two full matches](../evidence/arena/matches.json) ended in elimination and blocking victories, with 4,389 locked frames checked and no indicator errors.

## Performance

[Baseline](../evidence/arena/baseline.json) → [unified build](../evidence/arena/after.json). The baseline is the approved gameplay commit `5e94847`. Both runs used the [same workloads](../tests/profile.mjs) at 1920 × 1080, DPR 1 and the same fitted zoom of 1.0. The existing closest-zoom default of 0.93 remains in the playable build. Hardware was a GeForce RTX 4060, i5-13500 and 32 GiB RAM running Windows build 26300 with headless Chrome 159.0.8154.113, WebGL 2 and ANGLE D3D11.

| Workload | Average FPS | 1% low FPS | Frame ms | p99 ms | GPU ms | CPU submit ms | Draws | Triangles across passes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| High, opening | 200.04 → 199.74 | 159.84 → 140.11 | 5.00 → 5.01 | 6.00 → 6.00 | 3.87 → 4.44 | 2.37 → 2.44 | 136.00 → 139.00 | 410,660 → 1,268,631 |
| High, continuous fire | 199.98 → 200.05 | 162.93 → 159.05 | 5.00 → 5.00 | 5.90 → 6.00 | 4.08 → 4.57 | 2.51 → 2.39 | 139.00 → 142.00 | 410,662 → 1,268,633 |
| Balanced, continuous fire | 200.01 → 200.02 | 157.64 → 154.59 | 5.00 → 5.00 | 6.10 → 6.00 | 2.81 → 2.54 | 2.15 → 2.13 | 82.00 → 85.00 | 252,394 → 824,600 |
| High, capture | 199.03 → 198.44 | 125.42 → 109.65 | 5.02 → 5.04 | 6.50 → 6.70 | 3.95 → 3.88 | 2.24 → 2.07 | 135.66 → 117.16 | 408,622 → 1,117,451 |
| High, late game | 200.00 → 200.01 | 179.37 → 157.02 | 5.00 → 5.00 | 5.40 → 5.80 | 1.82 → 3.73 | 0.91 → 1.58 | 52.00 → 56.00 | 178,508 → 412,719 |

The opening and fire workloads use 24 warriors. The closing test holds the same six-piece position in both versions. Each static workload warms for 1.6 seconds and samples eight seconds. The capture test warms once and repeats D4 × C5 → B6 five times from 24 warriors. The new shot has different framing and duration. The 1% low is the reciprocal of the mean of the slowest 1% of frame intervals. GPU times come from sampled WebGL timer queries. The JSON particle field counts the original flame, smoke and spark systems. The separate damage log checks the new pools.

The lowest 1% figure in the new runs was **109.65 FPS**. The frame rate stayed near this setup's 200 FPS ceiling. The extra geometry and material work are visible in the triangle counts and GPU times. Sampled JS heap endpoints ranged from 34.6 to 64.6 MiB before and 43.7 to 67.9 MiB after, excluding GPU allocations. The three 2048² board maps plus the 512² decal atlas require about 65.3 MiB at RGBA8 including mipmaps. These measurements did not warrant separate gameplay and cinematic meshes on this GPU.

## Limits and approval

The board uses shading, small solid fragments and flat decals to suggest depth. The playing surface stays level. Gravel is faceted at close range, and figures can overlap from low angles. The reference art has finer sculpting and lighting variation. Performance results cover warmed desktop Chrome runs on this machine. Touch and phone sizes were emulated. The production build still reports Vite’s main chunk-size warning.

This iteration cost **zero**. Further features and presentation to Adam await Ofir’s explicit approval.
