# Combat styles and queens

**For Ofir’s review.** [Watch the gameplay recording](../evidence/combat-styles/punch.mp4) with game sound. Chrome captured the Babylon canvas and Web Audio output during two consecutive turns. Cyan jumps from E3 to C5. The Amber queen answers from A7 to D4. The recording runs about six seconds at 1080p and 60 fps. The HTML interface appears separately in the screenshots below.

Open [Settings](../evidence/combat-styles/settings.png) and choose **סגנון קרב**. A new browser starts with [אגרופים](../evidence/combat-styles/fists.png). Selecting [פטישים](../evidence/combat-styles/hammers.png) restores the original weapon, grip, swing, trail, strike sound and downward finish. [Promotion](../evidence/combat-styles/queen.png) retains the crown and height of the original warrior. No new character or paid assets were used.

## Punch timing

At cinematic speed the glove now lands about 1.03 seconds into a 1.72-second capture. Previously it landed at 1.19 seconds. The arm extends in about 126 ms, down from 166 ms. The shoulder follows through immediately and the elbow starts folding about 48 ms after contact. Hammers keep their original timing. Reduced motion also keeps its previous duration.

## Checks on 26 December 2026

- All 37 Node tests passed. The production build passed with Vite’s existing bundle size warning. The match and rules sources matched their pre-change hashes.
- [Fourteen live captures](../evidence/combat-styles/combat.json) covered both armies, regular warriors and queens in each style, mixed heights, distant captures and direction changes during chains. At first contact the test measured the glove location, recoil, effect and sound trigger on the same rendered frame. The board camera returned to its exact previous settings after every jump.
- The full board shared one warrior geometry. The unarmed draw list referenced zero hammer triangles. Switching styles restored all 3,088 hammer triangles per warrior and kept the selected square and legal choices. Each choice survived reload. With storage blocked, the choice lasted for the current page.
- The [interface checks](../evidence/combat-styles/localization.json) exercised Hebrew at ten viewport sizes and switching languages. Both languages showed queen names in the guide, counters, keyboard descriptions and promotion notices.
- [Custom rules](../evidence/combat-styles/custom.json) passed 19 runs across 15 positions. [Two complete matches](../evidence/combat-styles/matches.json) finished by elimination after 42 actions and by blocking after 48. [Browser checks](../evidence/combat-styles/browser.json) covered burning, input locks, touch, camera controls, restart, reduced motion and recovery from graphics context loss.
- [Three minutes of unarmed idle play](../evidence/combat-styles/watch.json) covered all eight gestures on 24 warriors. At most three played at once, with no concurrent repeats and no board drift. Other checks passed for [rings](../evidence/combat-styles/verification.json), [damage](../evidence/combat-styles/damage.json), [hammer contact](../evidence/combat-styles/rig.json), [idle poses](../evidence/combat-styles/poses.json) and [cinematic shots](../evidence/combat-styles/camera.json).

## Performance before the punch timing adjustment

Chrome 159 on Windows, Core i5-13500 and GeForce RTX 4060, at 1920 × 1080. Compare the [previous build](../evidence/combat-styles/before.json) with the [Fists default](../evidence/combat-styles/after.json) at High quality.

| Measurement | Previous build | Fists |
| --- | ---: | ---: |
| Opening frame, average | 5.00 ms | 5.00 ms |
| Opening frame, 99th percentile | 5.5 ms | 6.1 ms |
| Opening draw calls | 115 | 115 |
| Opening triangles across passes | 1,243,767 | 1,021,431 |
| Five captures, average | 198.84 fps | 199.03 fps |
| Five captures, 99th percentile | 6.3 ms | 6.5 ms |

The initial runs showed some variation in CPU submission and slower frames. In [six alternating opening runs](../evidence/combat-styles/paired.json) of 700 frames each, the median per-run 99th percentile was 6.3 ms before and 6.2 ms after. The animation director averaged about 0.10 ms per frame in both builds. This desktop comparison found no consistent frame-rate loss. Phone layouts and touch were emulated on the desktop GPU.

Run `npm test`, `npm run build` and `npm run test:browser` to repeat the core checks. Run `node tests/combat-styles.mjs --record` with FFmpeg available to capture the two-turn recording again.
