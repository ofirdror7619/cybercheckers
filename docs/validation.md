# Validation report

Tested on 26 December 2026 with Node 24.13.1, npm 11.10.1, Babylon.js 9.40.0, Vite 8.4.6 and Playwright 1.66.1.

## Build and tests

| Command | Result |
| --- | --- |
| `npm run build` | Passed strict TypeScript and production bundling. Vite flagged the 1,762 kB entry chunk, about 436 kB gzipped. |
| `npm test` | 9 passed, 0 failed, including 75 seeded games with a test-only quiet-turn limit. |
| `npm run test:browser` | [11 checks passed](../evidence/browser.json) in Chrome, including a separate production smoke test without the validation interface. |
| `npm run profile` | Three full-board samples completed. [Raw measurements](../evidence/profile.json) include heap snapshots in bytes. |

The rules suite covers starting material, edge wrapping, illegal moves, occupancy, direction, kings, single and chained captures, promotion in both directions, turn changes, blocked and empty armies, optional draws, the two burn cases, resets and animation locks. The seeded matches also check unique surviving IDs, playable squares, turn ownership and material balance after every action.

The browser suite starts from the opening for ordinary play and sets up small legal positions for specific chain, promotion and victory checks. It uses real canvas picking and takes screenshots at measured animation progress. It also tests the rules and sound controls, multiple input methods, switching graphics presets, a binary glTF import and disposal, and the normal production build.

- [Opening board](../evidence/opening.png) and [legal choices](../evidence/choices.png) show the two armies and the option to walk despite a jump.
- [Windup](../evidence/capture-windup.png) and [impact](../evidence/capture-impact.png) show the hammer striking C5. The head moved from 1.12 squares away horizontally to 0.13 squares from the victim's center as its height fell from 1.40 to 0.79 square lengths. The impact emitted 114 sparks. Each of two consecutive jumps in a separate fixture produced a strike. The test counted exactly one synchronized sound cue per impact and per burn.
- [Burn at E5](../evidence/burn.png) shows the moving warrior before removal. At 51% of the burn, all 24 guards were still enabled, with 78 flame particles, 19 smoke particles and 47 sparks. The side remained Cyan until resolution. A different sequence verified the A7 penalty when another warrior walked.
- [Promotion](../evidence/king.png), [orbit](../evidence/orbit.png) and [phone viewport](../evidence/mobile.png) show the crown, the bounded camera and the compact HUD.
- Input during movement and burn was rejected. One simulated WebGL context loss during a walk restored play with one commit, followed by a legal reply. A restart interrupted a burn. The in-scene counts after 5 and 30 interrupted captures matched at 152 meshes, 24 skeletons, 24 animation groups, 18 materials, 36 textures and 3 particle systems. Longer sessions and browser-level memory leaks remain outside this check.

## Frame measurements

Windows 10.0.26300, Intel Core i5-13500, 32 GiB RAM, NVIDIA GeForce RTX 4060 using ANGLE Direct3D 11. Headless Chrome 159.0.8154.113 ran WebGL 2 at 1920 × 1080 with a device pixel ratio of 1.

| Preset and scene | Frames | Mean ms | p99 ms | Mean FPS | 1% low FPS | Draw calls | Triangles | JS heap MiB, start → end |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| High, idle | 1,599 | 5.00 | 5.8 | 200.01 | 169.49 | 136 | 410,660 | 64.9 → 51.3 |
| High, effects | 1,599 | 5.00 | 5.9 | 200.00 | 162.27 | 139 | 410,662 | 32.8 → 43.2 |
| Balanced, effects | 1,600 | 5.00 | 6.2 | 200.03 | 154.14 | 82 | 252,394 | 38.3 → 51.2 |

Each run used all 24 warriors, idle motion and real shadow maps. The stress runs drove the existing flame, smoke and spark systems together continuously, averaging 108 and 109 active particles. High adds glow and doubles shadow resolution compared with Balanced. The extra passes increased draw calls and triangles. Both presets reached a similar headless frame cadence, so these measurements cannot isolate the GPU time spent on glow.

The harness warms up for 1.6 seconds and samples about 8 seconds of intervals between completed Babylon render callbacks. Mean FPS is 1,000 divided by mean frame time in milliseconds. The 1% low uses the mean duration of the slowest 1% of intervals. Draws use Babylon's instrumentation counter. Triangle counts use active indices divided by three across render passes. The separate particle count covers billboard effects. Chrome's JavaScript heap fluctuates with garbage collection and excludes driver and GPU memory.

The 60 FPS target was met in this run. The headless cadence around 200 FPS describes callback timing on this machine. It does not measure physical display presentation or guarantee performance on another browser or device. Mobile coverage used Chrome touch emulation at 390 × 844 and 844 × 390 on the same desktop GPU.
