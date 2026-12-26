# Animated selection rings

[Watch 17 seconds of gameplay](../evidence/rings/rings.mp4) · [Full board](../evidence/rings/opening.png) · [Cyan](../evidence/rings/detail.png) · [Amber](../evidence/rings/close-amber.png) · [Phone viewport](../evidence/rings/phone.png)

Chrome recorded the live Babylon.js canvas at 1920 × 1080. The silent MP4 shows C3 → D4 and B6 → C5. The close shots use a review camera to show the segment gaps and fixed pointers. The HTML controls sit outside the recorded canvas. The screenshots include the Hebrew interface.

## What changed

The pedestal carries two concentric tracks that rotate in opposite directions, a scale, a beveled hub and four fixed pointers around the selected warrior. The split in one outer plate makes a full revolution easy to follow. The shader draws the light on the base itself, including at lower quality settings.

The [director](../src/view/director.ts) reads `Match.canPlay` on revisions, keeping the rules, selection and input lock in one place. The [shader](../src/view/rings.ts) uses pedestal coordinates and the faction color stored in the mesh. Three shared materials cover both teams. The two active materials use the same elapsed seconds, wrapping at the common 40-second period. No separate animation loops, particle systems, texture maps or passes were added for the rings.

## Browser checks

All 34 Node tests passed. The production build passed with the existing Vite warning about the main bundle size.

- On the [opening board](../evidence/rings/opening.png) only A3, C3, E3 and G3 rotated. [Selecting C3](../evidence/rings/selected.png) kept all four rotating. After C3 → D4 the four [Amber bases](../evidence/rings/amber.png) on rank 6 took over. The [full-board pixel test](../evidence/rings/localization.json) sampled both tracks of every occupied square in two frames separated by a 460 ms wait with body motion disabled.
- For [angular measurements](../evidence/rings/verification.json), a test hid the model above one pedestal and compared WebGL samples every half degree. Advancing the render clock by 500 ms moved the outer track 36° clockwise and the inner track 22.5° counterclockwise on both armies, available and selected. The tracks returned to their starting pixels after 5 and 8 seconds respectively. Selection increased the mean brightness of both tracks. The outer selection pointers stayed fixed.
- [Orbit and zoom](../evidence/rings/rotated.png) preserved picking and ring placement. The observer checked the moving warrior's base against its body and the board plane. The clock froze during [combat](../evidence/rings/combat.png), movement, burning, [promotion](../evidence/rings/promotion.png) and resolution. In C5 → E3 → G5, only [E3](../evidence/rings/continuation.png) resumed between jumps. In B6 → D8 → F6 → H8, the warrior stayed regular through D8 and F6 and was crowned on H8. Restart restored all four opening movers.
- [General browser checks](../evidence/rings/browser.json) cover touch, keyboard, camera controls, context recovery, 30 interrupted captures and a production smoke test. All 19 runs across [15 custom positions](../evidence/rings/custom.json) passed. Two [complete matches](../evidence/rings/matches.json) covered 90 actions and 4,482 locked frames, including game over. No active ring appeared during a locked frame. The rules and match files were byte-identical to the pre-ring snapshot.

## Performance

Windows 10.0.26300, Core i5-13500, 32 GiB RAM, GeForce RTX 4060, ANGLE D3D11, Chrome 159.0.8154.113, WebGL 2 at 1920 × 1080 and device scale 1. The same [profiler](../tests/profile.mjs) ran twice per build, reversing the order for the second pair. The baseline used the working tree saved immediately before the ring change, including the same warrior models, camera and arena.

Each cell shows the two-run mean for pulsing bases → rotating rings. GPU times use disjoint timer queries. The 1% low is the reciprocal of the average of the slowest 1% of frame intervals.

| Scene | Draws per frame | GPU ms | Frame ms | 1% low FPS |
| --- | ---: | ---: | ---: | ---: |
| High, 24 warriors | 139 → 115 | 4.33 → 3.81 | 5.00 → 5.00 | 162 → 156 |
| High, 24 with fire | 142 → 118 | 4.45 → 4.34 | 5.01 → 5.00 | 148 → 154 |
| Balanced, 24 with fire | 85 → 85 | 2.28 → 3.29 | 5.00 → 5.00 | 162 → 159 |
| High, five captures from 24 | 117.2 → 100.8 | 3.69 → 4.13 | 5.03 → 5.03 | 131 → 106 |
| High, six after 46 actions | 56 → 50 | 3.56 → 3.74 | 5.00 → 5.00 | 156 → 158 |

High quality skips the separate bloom pass for each base, saving 24 draws at the opening. Submitted triangles fell from 1,268,631 to 1,243,767. Average JS heap at the end of the opening sample was 56.5 → 54.6 MiB. These snapshots include garbage collection variability.

Average throughput remained near 200 FPS. GPU costs varied by scene. Balanced with fire increased most, with the new measurements ranging from 2.37 to 4.20 ms. The capture runs also showed slower 1% lows. These measurements apply to the tested desktop. Phone dimensions were emulated.

Raw profiles are available for [pulse run 1](../evidence/rings/before.json), [rings run 1](../evidence/rings/after.json), [rings run 2](../evidence/rings/after-2.json) and [pulse run 2](../evidence/rings/before-2.json).

## Reproduce

Run these commands sequentially with Chrome installed. The recording command also needs FFmpeg.

```sh
npm test
npm run build
npm run test:browser
node tests/rings.mjs
node tests/rings.mjs --record
node tests/profile.mjs evidence/rings/profile.json
```

The standard browser suite writes its reports to `evidence/`. The copies in `evidence/rings/` are from the run for this review.
