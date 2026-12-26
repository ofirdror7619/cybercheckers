# Living warriors

[Watch the 35-second gameplay recording](../evidence/idle/idle.mp4) · [Full board](../evidence/idle/opening.png) · [Phone viewport](../evidence/idle/phone.png)

![Cyan warrior reaching for the side of the helmet during play](../evidence/idle/helmet.jpg)

Chrome recorded the Babylon.js canvas at 1920 × 1080. The silent video starts with all 24 warriors. The review script cues the eight gestures for close-ups and uses the same renderer, clock, rig and board as live play. The final sequence uses normal mouse input for E3 → D4, B6 → C5 and D4 × B6. HTML controls sit outside the canvas.

| Approximate start | Shot |
| --- | --- |
| 0 s | Opening position |
| 5 s | Amber scans both sides |
| 8 s | Cyan scratches the helmet |
| 11 s | Amber stretches the neck |
| 14 s | Cyan adjusts the grip |
| 16 s | Amber inspects the hammer |
| 19 s | Cyan shakes out the lower hand |
| 21 s | Amber rolls the shoulders |
| 24 s | Cyan settles into a new stance |
| 27 s | Selection, walking, then a capture |

## Motion and hand placement

The [gesture library](../src/view/idle.ts) operates on offsets in the existing [16-joint skeleton](../src/view/warrior-pose.ts). Each warrior has its own phase, breathing rate, strength and cooldown. The shared clock spaces gesture starts and reserves each clip for one warrior at a time. A warrior waits 8–25 seconds after a gesture before requesting another. The three-gesture cap can defer the request. Resting rigs update on staggered 60 Hz intervals. Input changes and active moves update immediately.

A small chest expansion lifts the shoulder line and a delayed grip motion gives the hammer weight. The pelvis shifts over fixed boots. The upper glove stays on the shaft. The lower glove travels outward before touching the helmet or shaking loose, then follows that path back. Selection fades a gesture over 220 ms while accepting the next click immediately. During the approach, the warrior moves from an upright guard into the existing attack. The king brings the longer hammer closer to vertical and tilts the head slightly as the crown appears. Both factions share the same motion.

## Browser verification

- The final [unattended run](../evidence/idle/watch.json) used the ordinary random schedule with no player input for 180 seconds. All 24 warriors had distinct breathing periods, spanning 3.59–4.63 seconds. Across 27,643 frames they made 202 gestures, 106 Cyan and 96 Amber. Every warrior made 7–10 gestures. No two simultaneously played the same gesture, no warrior repeated a gesture consecutively and at most three gestured together.
- [Opening](../evidence/idle/opening.png) and [three minutes later](../evidence/idle/three-minutes.png) had the same logical position. Measured body and base drift was zero. The furthest sampled skinned vertex in 679 live pose samples reached 0.485 square widths from its tile center, inside the 0.5 limit.
- The [pose sweep](../evidence/idle/poses.json) checked 4,662 poses across both armies, regular warriors and kings. It included 64 samples per gesture, walking, both attack finishes and 101 steps of crown growth per army. The head and shaft clearance tests found no overlap with sampled armor or crown vertices. Glove centers stayed within 0.000001 square widths of the shaft axis when holding it. The tests allow the intended contact between the shaft and glove geometry. Discrete samples cannot rule out every possible mesh intersection.
- Actual clicks interrupted a raised hand and started walking immediately. The defender stopped shaking its hand before impact. The test continued the capture, promoted a warrior, restarted and checked reduced motion. A separate [ring check](../evidence/idle/rings.json) verified the rotating indicators, camera, capture chain, promotion, burn and restart.
- The [browser suite](../evidence/idle/browser.json) passed, including [localization](../evidence/idle/localization.json), 19 runs across [15 review positions](../evidence/idle/custom.json) and [two complete matches](../evidence/idle/matches.json) totaling 90 actions. An initial browser launch timed out during video encoding. The retry passed after encoding finished. The production build and all 37 Node tests passed. Vite still warns about the large main engine bundle. The rules and match files remained byte-identical to the snapshot taken before this work.

## Performance

Chrome 159.0.8154.113 on Windows, Core i5-13500, 32 GiB RAM and GeForce RTX 4060, WebGL 2 via ANGLE D3D11. All rendering measurements used 1920 × 1080 at device scale 1.

The full [before](../evidence/idle/before.json) and [after](../evidence/idle/after.json) profiles include 24 warriors at rest, sustained fire, five captures and a six-warrior endgame. The idle layer adds no geometry, meshes, materials, draw passes, particles or per-warrior timers.

| Scene | Draws per frame before → after | Frame time, ms before → after | 1% low FPS before → after |
| --- | ---: | ---: | ---: |
| High, opening | 115 → 115 | 5.00 → 5.00 | 181 → 155 |
| High, fire | 118 → 118 | 5.00 → 5.00 | 181 → 157 |
| Balanced, fire | 85 → 85 | 5.00 → 5.00 | 187 → 160 |
| High, captures | 100.85 → 100.80 | 5.00 → 5.03 | 177 → 117 |
| High, endgame | 50 → 50 | 5.00 → 5.00 | 184 → 151 |

Mean throughput held near 200 FPS. The separate runs also showed higher GPU times and lower 1% lows, particularly during combat. Opening GPU time was 2.81 → 4.41 ms with the same 1,243,767 submitted triangles. Phone viewports were emulated on this desktop.

A [paired opening comparison](../evidence/idle/paired.json) alternated the saved baseline and final source in the same Chrome tab, with three runs of 700 frames per build. The director update averaged 0.026 → 0.100 ms, an additional 0.074 ms for the 24 warriors. Total CPU submission averaged 1.76 → 1.80 ms. Both builds averaged 5.00 ms per frame and 115 draws. This comparison covers the opening position. It does not isolate the cause of the lower 1% lows during captures.

## Reproduce

Use Chrome and run the commands sequentially. The recording uses local FFmpeg. The last command takes a saved pre-change working directory as an argument.

```sh
npm test
npm run build
npm run test:browser
node tests/rings.mjs
node tests/idle.mjs
node tests/idle-watch.mjs
node tests/idle-film.mjs
node tests/profile.mjs evidence/idle/profile.json
node tests/idle-cost.mjs .local/pre-idle
```
