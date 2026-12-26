# Cyan combat review

This is the earlier Cyan-only pass. See the [unified warrior and arena review](arena-review.md) for the current game.

[Open the review gallery](../evidence/combat/index.html) · [Play the 1080p attack with sound](../evidence/combat/attack.mp4) · [Blender source](../art/cyan.blend)

**For Ofir’s approval.** This pass covers Cyan and capture presentation. Amber keeps its previous model and attack. Its guard moves aside when defending against the new swing. The board, rules, input coordinates and turn decisions remain unchanged. No purchases, subscriptions, paid APIs or outside asset services were used.

![Cyan and Amber at hammer contact](../evidence/combat/contact.png)

## What to look for

Open the gallery locally or through [the existing Vite server](http://localhost:5173/evidence/combat/index.html) to inspect frames at full resolution and replay at quarter speed. In a new game, play **C3 → D4**, **B6 → C5**, then **D4 → B6** for the [crowded capture](../evidence/combat/crowd.png). The recording uses a separate six-piece position with E3 jumping D4 to C5. Chrome recorded the WebGL canvas and the game’s audio bus in real time, then FFmpeg encoded the MP4. The interface is separate HTML and appears in the screenshots.

| View | Browser renders |
| --- | --- |
| Full figure | [Front](../evidence/combat/front.png) · [Three-quarter](../evidence/combat/three-quarter.png) · [Side](../evidence/combat/side.png) · [Rear](../evidence/combat/rear.png) · [King](../evidence/combat/king.png) |
| Detail | [Helmet](../evidence/combat/helmet.png) · [Armor](../evidence/combat/armor.png) · [Hammer](../evidence/combat/hammer.png) |
| Table | [All 24 warriors](../evidence/combat/opening.png) · [Selection](../evidence/combat/selected.png) · [Near rank](../evidence/combat/board.png) |
| Preparation | [Anticipation](../evidence/combat/anticipation.png) · [Wind-up](../evidence/combat/wind-up.png) · [Swing](../evidence/combat/swing.png) |
| Collision | [Impact](../evidence/combat/contact.png) · [Follow-through](../evidence/combat/follow-through.png) · [Reaction](../evidence/combat/reaction.png) |
| Return | [Recovery](../evidence/combat/recovery.png) · [Restored board](../evidence/combat/restored.png) |
| Camera | [Other diagonal](../evidence/combat/reverse.png) · [Hebrew settings](../evidence/combat/settings.png) · [Camera off](../evidence/combat/disabled.png) |
| Kings | [A1](../evidence/combat/edge-A1.png) · [H8](../evidence/combat/edge-H8.png) · [Landing on H4](../evidence/combat/edge-F2.png) · [Landing on A5](../evidence/combat/edge-C7.png) · [Backward continuation](../evidence/combat/king-backward-impact.png) |

The inspection views isolate the live actor with a neutral background in the game renderer. The table and attack images are screenshots of rendered gameplay. [The supplied sheet](../reference/warrior-reference.png) guided the silhouette, surfaces, hammer and movement. The helmet, armor seams and expression of weight are an interpretation in rigid, real-time geometry. The sheet has finer sculpting, material variation and cinematic lighting than the game can reproduce at this level of detail.

## Scale and motion

- [Mesh measurements](../evidence/combat/rig.json) in square widths place the helmet at 1.137 above the board, the soles at 0.079, the shoulders at 0.652 across and the base at 0.769 across. The 1.058 sole-to-helmet height is slightly below the suggested range measured without the base. The chosen size keeps adjacent figures and destinations readable. A Cyan king scales vertically to 115% with a 125% hammer and the same crown design.
- One shared mesh has 15,460 triangles and 25,985 vertices per body. Each warrior has an independent 16-joint skeleton using one rigid influence per vertex. One material shares baked vertex occlusion, three 512² surface maps and a 64² diode palette. See [source and export notes](assets.md).
- The 1.98-second attack plants the boots, bends the knees and offsets pelvis, chest, shoulders and head. Both hands follow the shaft through a driven arc. The reusable trail follows the skinned hammer head. Contact at 60% (1.188 seconds) drives the impact sample, sparks, expanding ring and camera impulse. The Cyan strike holds through 64.9% (about 97 ms). A separate sound marks the defender hitting the floor. The body shrinks away only after the fall.
- **מצלמת קרב קולנועית** defaults on and persists locally. A separate camera scores angles for movement and possible obstructions. A shallower move serves fast playback and chains, with the board restored for every player choice. Disabling it preserves attack audio, effects and animation. Reduced motion keeps the strategic view and reduces visual effects.

## Verification

The production build and 34 rule and match tests passed. The only change under `src/game` is the capture duration. The existing match plan still determines legality, removals, branching, burns, final-square promotion, results and turn transfer.

- [Chrome checks](../evidence/combat/browser.json) included real input, double jumps, fire, promotion, 30 interruptions with stable resource counts, context loss, restart and a production smoke test.
- [Custom rules](../evidence/combat/custom.json) passed 19 runs across 15 positions, including free capture choices, forced continuation and finishing on, leaving or returning to the promotion row. [Two complete matches](../evidence/combat/matches.json) ended by Cyan elimination victory in 42 actions and Amber blocking victory in 48. No enabled playable base appeared during 4,391 locked frames.
- [Localization](../evidence/combat/localization.json) covered Hebrew RTL, English switching, ten viewport sizes and the synchronized one-second pulse. [Camera checks](../evidence/combat/camera.json) covered edge captures, king scale, contact hold, sound cues, restoration of a rotated and zoomed board, camera settings across reload, reset, manual interruption and a simulated rendering exception during playback.
- [Pose checks](../evidence/combat/rig.json) sampled 804 regular and king poses. Hand centers remained on the handle, and sampled body and crown vertices cleared the weapon bounds. These checks use simplified volumes and a finite set of poses. They cannot guarantee no visual overlap in every crowd, camera angle or frame. The fall is choreographed and does not simulate collisions with neighboring pieces.

## Performance at 1920 × 1080

[Before](../evidence/combat/before.json) is the immediately preceding Cyan build with the 11-joint model and board-view strike. [After](../evidence/combat/after.json) uses the new model and default cinematic camera. Both ran through [the same profiler](../tests/profile.mjs) in headless Chrome 159.0.8154.113 on Windows 10.0.26300, Intel i5-13500, 32 GiB, RTX 4060, ANGLE D3D11, WebGL 2, DPR 1. Phone and touch checks used desktop emulation.

Each steady workload starts with 24 visible warriors, warms up for 1.6 seconds and samples eight seconds. Fire continuously runs the burn effects. Capture warms up once and replays D4 × C5 → B6 five times, starting each replay with 24 warriors. The new capture is longer and changes the visible scene. Audio playback and video recording are excluded from timing.

Each pair below shows **before → after**. The 1% low is the reciprocal of the mean of the slowest 1% of frame intervals.

| Workload | FPS | 1% low FPS | Frame ms | p99 ms | GPU ms | CPU submission ms | Draws | Triangles across passes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| High, idle | 200.05 → 200.02 | 159.05 → 163.93 | 5.00 → 5.00 | 6.00 → 5.70 | 4.05 → 3.95 | 2.52 → 2.18 | 136.00 → 136.00 | 658,916 → 826,244 |
| High, fire | 200.03 → 200.00 | 157.79 → 162.27 | 5.00 → 5.00 | 6.10 → 5.80 | 3.98 → 4.09 | 2.32 → 2.33 | 139.00 → 139.00 | 658,918 → 826,246 |
| Balanced, fire | 199.96 → 200.01 | 153.11 → 164.78 | 5.00 → 5.00 | 6.10 → 5.90 | 2.93 → 2.75 | 2.03 → 1.91 | 82.00 → 82.00 | 417,898 → 529,450 |
| High, capture | 198.54 → 198.76 | 112.02 → 111.42 | 5.04 → 5.03 | 7.00 → 6.40 | 4.20 → 4.03 | 2.14 → 1.92 | 135.67 → 113.57 | 656,880 → 688,895 |

The full board held **200.02 FPS** on High. The capture average was **198.76 FPS** and the 1% low was **111.42 FPS**. Both clear the 60 FPS goal in these warmed runs. Results cluster around 200 FPS in this headless setup. Small differences between runs are within measurement noise. Desktop refresh limits, cold shader compilation and other devices may give different results.

Cyan’s shared surface maps and diode palette rose from an estimated 1.35 to 4.02 MiB including mipmaps at four bytes per pixel. The packed mesh and three PNGs total 1.53 MiB on disk. Sampled JavaScript heap endpoints ranged from 40.6 to 65.9 MiB before and 40.3 to 59.1 MiB after. These snapshots vary with garbage collection and exclude GPU memory. The higher triangle count did not require a separate detail level on this machine. The production build retains the Vite chunk-size warning for the main Babylon bundle.
