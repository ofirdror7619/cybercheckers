# Hebrew and gameplay verification

Tested on 26 December 2026. This build is for Ofir’s review. Explicit approval from Ofir is required before showing the game to Adam. No child playtest or presentation took place.

## Results

| Check | Result |
| --- | --- |
| `npm run build` | TypeScript and Vite passed. Vite flagged the 1,772 kB entry chunk, about 440 kB gzipped. |
| `npm test` | All 11 tests passed, including 75 seeded simulations. The legal origins and the engine’s playable list agreed at every tested position. |
| `npm run test:browser` | All [11 gameplay checks](../evidence/browser.json), [7 localization and indicator checks](../evidence/localization.json) and [2 full games](../evidence/matches.json) passed. |
| `npm run profile` | All three 1080p runs completed with 24 visible warriors. [Current measurements](../evidence/profile.json) and [previous measurements](../evidence/baseline.json) are saved. |

## Hebrew and accessibility

Chrome reported that the locally bundled Heebo font rendered all 11 glyphs in the Hebrew turn heading. Hebrew was the default in a fresh browser context. Switching to English during a selection preserved the board, selection, turn and four projected corners. English persisted across reload. Switching back restored Hebrew and RTL. The brand and coordinates retained their orientation.

The browser checked the HUD, native labels and tooltips, [help](../evidence/he-guide.png), [settings](../evidence/he-settings.png), [restart confirmation](../evidence/he-restart.png) and skipped-capture warning for untranslated Latin text, horizontal overflow and overlapping HUD regions. It also exercised Hebrew keyboard announcements, the no-script message, WebGL startup failure, restoration after context loss and results. The [phone HUD](../evidence/mobile.png) and [phone settings](../evidence/he-mobile-settings.png) use the compact layout. Long dialogs scroll vertically on short displays.

Tested sizes were 320 × 568, 360 × 640, 390 × 844, 768 × 1024, 844 × 390, 1024 × 768, 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080. No horizontal clipping or collisions were detected in these checks.

## Base indicators

Compare the [bright phase](../evidence/pulse-bright.png), [dim phase](../evidence/pulse-dim.png) and [C3 selection](../evidence/selected.png). The observed period was 1,501 ms. The browser read 10 × 16 pixel patches on the existing bases directly from the WebGL back buffer, with idle body motion disabled to keep foreground hammers still. The values below are mean sums of the three color channels, rounded to whole numbers. They measure screen brightness changes, independently of the material assignment checks.

| Position | Bases with changing pixels | Observation |
| --- | --- | --- |
| Opening | A3, C3, E3, G3 | Differences of 86, 85, 84 and 57. All 20 remaining patches stayed unchanged. |
| C3 selected | A3, E3, G3 | C3 stayed at 426 through both samples, above its previous peak of 368. |
| After C3 to D4 | B6, D6, F6, H6 | Only the four eligible orange bases changed, by 84–85. |
| New game | A3, C3, E3, G3 | The starting board and its indicator behavior returned. |

## Complete games and transitions

The [match log](../evidence/matches.json) contains both reproducible move sequences. Playwright clicked the actual board from the standard opening to the result and used Play again between games. No board fixtures or clock changes were used in these matches. Reduced motion shortened playback. The test compared each rendered army, selection, base assignment, crown, turn and result with the legal moves and expected position generated separately in Node from the same rule module.

| Result | Actions | Jumps | Follow-up jumps | Promotions | Burns | King actions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Blue win by blocking](../evidence/victory-blocked.png) | 44 | 14 | 3 | 2 | 1 | 7 |
| [Orange win by elimination](../evidence/victory-elimination.png) | 40 | 15 | 2 | 1 | 1 | 3 |

Across 3,305 rendered locked frames, including resolution and the final boards, the test found zero active or selected base assignments. Only the automatically selected warrior stayed bright during a [forced continuation](../evidence/continuation.png). [Promotion](../evidence/king.png) showed the crown on the original rig, verified at 1.08 times the original height with a 1.16 hammer scale. The [draw dialog](../evidence/he-draw.png) used a separate test-only quiet-turn limit. Automatic draws remain disabled in live play.

Additional browser cases checked [both choices when a capture exists](../evidence/choices.png), [hammer windup](../evidence/capture-windup.png), [impact](../evidence/capture-impact.png), both burn targets, [flames before removal](../evidence/burn.png), a single sound cue per strike or burn, locked input, touch controls, resize, [camera reset and orbit](../evidence/orbit.png), restart during a burn and recovery from WebGL loss mid-move. The restart dialog remains available to cancel an action deliberately. After 5 and 30 interruptions the resource counts matched at 150 meshes, 24 skeletons, 24 animation groups, 18 materials, 36 textures and 3 particle systems. A binary glTF import and a separate production smoke test also passed.

## Performance

Windows 10.0.26300, Intel Core i5-13500, 32 GiB RAM, NVIDIA GeForce RTX 4060 using ANGLE Direct3D 11. Headless Chrome 159.0.8154.113 ran WebGL 2 at 1920 × 1080 with device pixel ratio 1. Node 24.13.1, Babylon.js 9.40.0, Vite 8.4.6 and Playwright 1.66.1 were used.

| Scene | Mean ms | p99 ms | Mean FPS | 1% low FPS before → after | Draws | Triangles | JS heap MiB start → end |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| High, idle | 5.00 | 5.9 | 200.00 | 169.49 → 157.17 | 136 | 410,660 | 42.4 → 56.8 |
| High, effects | 5.00 | 5.7 | 200.01 | 162.27 → 166.84 | 139 | 410,662 | 55.7 → 53.9 |
| Balanced, effects | 5.00 | 5.7 | 200.02 | 154.14 → 168.07 | 82 | 252,394 | 42.0 → 42.7 |

All three scenes had the same mean frame time, draw count and triangle count as the prior build. The idle 1% low fell by 7.3% while the two stress runs improved. Idle p99 was 5.8 ms previously and 5.9 ms here. A single comparison cannot establish the cause of the change or rule out a tail-latency regression. All samples exceeded the proposed 60 FPS target.

Each run warmed up for 1.6 seconds and collected 1,599 intervals over about 8 seconds of Babylon render callbacks with animation, base indicators and shadows active. Stress runs sustained flames, smoke and sparks, averaging 108 and 109 active particles. The 1% low is 1,000 divided by the mean duration in milliseconds of the slowest 1% of frames. Babylon instrumentation reports draw calls and active indices divided by three across passes. Chrome’s JS heap fluctuates with garbage collection and excludes driver and GPU memory.

## Limits and remaining issues

- No unresolved rule or localization failures were observed in the tested cases. The Vite bundle warning and lower idle 1% low are recorded above.
- Browser results cover Chrome on this desktop. Phone dimensions and touch were emulated. The tests checked accessible names and announcements in the DOM. Physical phones, other engines and screen reader speech were not verified.
- The roughly 200 FPS headless cadence measures render callbacks. It cannot establish displayed frame rate on another system. Stable resource counts cover the tested restarts only.
- The child-facing language and usability still require Ofir’s review.
