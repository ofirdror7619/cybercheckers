# Custom rules and Hebrew gameplay verification

Tested on 26 December 2026. This build is for Ofir’s review. Explicit approval from Ofir is required before showing the game to Adam. No child playtest or presentation took place.

## Results

| Check | Result |
| --- | --- |
| `npm run build` | TypeScript and Vite passed. Vite flagged the 1,778 kB entry chunk, about 442 kB gzipped. |
| `npm test` | All 34 tests passed, including 75 seeded simulations. Each simulated action checked the promotion decision against the final landing, survival and turn completion. |
| `npm run test:browser` | All [12 gameplay checks](../evidence/browser.json), [7 localization and indicator checks](../evidence/localization.json), [19 custom runs](../evidence/custom.json) and [2 full games](../evidence/matches.json) passed. |
| `npm run profile` | All three 1080p runs completed with 24 visible warriors. [Current measurements](../evidence/profile.json) and [previous measurements](../evidence/before-custom.json) are saved. |

## Camera controls

The camera update passed the build, 31 Node tests, 12 gameplay checks and 7 localization checks. The custom match and performance evidence below comes from the earlier rules verification.

Chrome confirmed that mouse and emulated touch drags leave the [starting angle](../evidence/mobile.png) unchanged. [Enabling rotation](../evidence/mobile-rotate.png) reveals the drag hint. Only [changing the angle](../evidence/orbit.png) enables reset. Zoom alone leaves it disabled. A second press locks the current angle. Both the reset button and R restored the original view and locked rotation. The local development server also disabled reset when a reverse drag returned to the starting angle. The Hebrew layout checks covered both toggle states at ten viewport sizes.

## Final-square promotion

The D6 → F8 → H6 regression was reproduced against commit `38c19a0`. That version remembered F8 and incorrectly crowned the warrior on H6. The corrected engine finishes on H6 as a regular warrior with no crown animation.

The [regression tests](../tests/custom.test.ts) cover both colors. They compare complete final positions for two paths to H6 and two paths to H8. Both H6 paths end with a regular warrior. Both H8 paths end with a king. Another test injects the obsolete visit flag at F8 and verifies it cannot survive the next jump or affect the final result on F4.

Chrome recorded [298 action frames per jump](../evidence/custom.json) for D6 → F8 → H6. Across all 596 frames, the moving warrior had zero visible crown frames and zero promotion animation frames. On the running development server, the Cyan king count remained zero both at F8 and after the turn passed to Amber on H6.

The latest `node tests/custom.mjs` run confirmed that Cyan stayed regular at D8 and [on F6](../evidence/return-row-before.png). At F6 the attempted jump over distant D4 to C3 was rejected and only H8 was marked. The [promotion animation](../evidence/return-row-animation.png) ran after the third capture, with input locked. [The final board](../evidence/return-row-after.png) showed a Cyan king on H8, the untouched Amber warrior on D4 and Amber to play.

## Custom positions

The [15 review links](scenarios.md) open the same positions used in Chrome. The browser clicked actual board squares. At 73 checkpoints, the test compared piece IDs, teams, ranks, turn, selection, jump and walk markers, active bodies, base positions and crowns. It checked that removed actors left no visible base or crown. Expected board changes came from explicit moves and victim squares in [the browser test](../tests/custom.mjs), independent of the engine’s move generator.

| Case | What Chrome showed |
| --- | --- |
| Amber forward then backward | [C5 selected](../evidence/amber-start.png), [E3 forced to G5](../evidence/amber-backward.png), [G5 after both removals](../evidence/amber-finish.png). Selecting A7, pressing Escape and trying a walk could not end the sequence. |
| Free choice | At [C3](../evidence/free-start.png) the player could [finish at A5](../evidence/free-short.png) or jump to E5. At [E5](../evidence/free-branch.png) both G7 and G3 were marked. All three paths finished without a burn. |
| King travel | The [open king](../evidence/king-travel.png) had 13 destinations and moved to H8 and A1 in separate runs. The [blocked king](../evidence/king-blocked.png) had six walks and no jumps. |
| Distant capture | [A1 to E5](../evidence/king-landing.png) rejected F6, G7 and H8. The [hammer struck D4](../evidence/king-impact.png) before [the king landed on E5](../evidence/king-captured.png). In a second position it [continued from E5](../evidence/king-follow.png) and [struck G3](../evidence/king-backward-impact.png) on its way to H2. Both strikes sampled 114 sparks and about 0.153 board units of horizontal separation between hammer head and victim center. |
| Burning | A regular C3 warrior with only a backward opportunity [walked safely](../evidence/no-burn.png). The F6 king could take C3 by jumping to B2. Moving it to H8 instead [burned it there](../evidence/king-burn-animation.png) before [Amber got control](../evidence/king-burned.png). |
| Deferred promotion | [F8 during the chain](../evidence/back-row.png) showed zero kings and only H6 marked. B4 was rejected. [The H6 finish](../evidence/left-row.png) still showed zero kings. Separate runs showed crowning after [a walk](../evidence/walk-crown-animation.png), [one jump](../evidence/jump-crown-animation.png) and [two jumps](../evidence/chain-crown-animation.png). Cyan retained control of the turn during the locked animation. [Amber’s turn](../evidence/chain-crowned.png) came afterward. |

The local development server also passed the Amber example using screen coordinates without test hooks. Reload repeated the position and the restart button restored the standard opening. A separate production smoke test confirmed that scenario URLs were ignored. On the local server, opening the Hebrew guide between Amber’s two jumps and closing it with Done preserved the selection at E3. The same warrior completed the jump to G5.

The promotion update passed all 34 Node tests, the production build and 7 localization checks. Chrome checked every guide entry in both languages, including the three promotion outcomes. The Hebrew guide was checked at ten viewport sizes. See the [capture instructions](../evidence/he-guide.png), [burn rule](../evidence/he-burn-rule.png), [promotion and king instructions](../evidence/he-kings.png) and [phone view](../evidence/he-mobile-kings.png).

## Hebrew and accessibility

Chrome reported that the locally bundled Heebo font rendered all 11 glyphs in the Hebrew turn heading. Hebrew was the default in a fresh browser context. Switching to English during a selection preserved the board, selection, turn and four projected corners. English persisted across reload. Switching back restored Hebrew and RTL. The brand and coordinates retained their orientation.

The browser checked the HUD, native labels and tooltips, [help](../evidence/he-guide.png), [settings](../evidence/he-settings.png), [restart confirmation](../evidence/he-restart.png) and skipped-capture warning for untranslated Latin text, horizontal overflow and overlapping HUD regions. It also exercised Hebrew keyboard announcements, the no-script message, WebGL startup failure, restoration after context loss and results. The [phone HUD](../evidence/mobile.png) and [phone settings](../evidence/he-mobile-settings.png) use the compact layout. Long dialogs scroll vertically on short displays.

Tested sizes were 320 × 568, 360 × 640, 390 × 844, 768 × 1024, 844 × 390, 1024 × 768, 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080. No horizontal clipping or collisions were detected in these checks.

## Earlier base indicators

The current build uses [counter-rotating selection rings](rings-review.md). The measurements below describe the earlier pulsing bases.

Compare the [bright phase](../evidence/pulse-bright.png), [dim phase](../evidence/pulse-dim.png) and [C3 selection](../evidence/selected.png). Chrome measured a 1,000 ms cycle after the pulse speed change. The browser read 10 × 16 pixel patches on the existing bases directly from the WebGL back buffer, with idle body motion disabled to keep foreground hammers still. The values below are mean sums of the three color channels, rounded to whole numbers. They measure screen brightness changes, independently of the material assignment checks.

| Position | Bases with changing pixels | Observation |
| --- | --- | --- |
| Opening | A3, C3, E3, G3 | Differences of 86, 85, 84 and 56. All 20 remaining patches stayed unchanged. |
| C3 selected | A3, E3, G3 | C3 stayed at 426 through both samples, above its previous peak of 368. |
| After C3 to D4 | B6, D6, F6, H6 | Only the four eligible orange bases changed, by 84–86. |
| New game | A3, C3, E3, G3 | The starting board and its indicator behavior returned. |

## Complete games and transitions

The [match log](../evidence/matches.json) contains both reproducible move sequences. Playwright clicked the actual board from the standard opening to the result and used Play again between games. No board fixtures or clock changes were used in these matches. Reduced motion shortened playback. The test compared each rendered army, selection, base assignment, crown, turn and result with the legal moves and expected position generated separately in Node from the same rule module.

| Result | Actions | Jumps | Follow-up jumps | Promotions | Burns | King actions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Blue win by elimination](../evidence/victory-elimination.png) | 42 | 12 | 3 | 3 | 3 | 7 |
| [Orange win by blocking](../evidence/victory-blocked.png) | 48 | 18 | 4 | 2 | 2 | 6 |

Across 3,856 rendered locked frames, including 130 promotion frames, resolution and the final boards, the test found zero active or selected base assignments. Only the automatically selected warrior stayed bright during a [forced continuation](../evidence/continuation.png). [Promotion](../evidence/king.png) showed the crown on the original rig. The four midpoint samples measured about 1.04 times the original height with a 1.08 hammer scale, on the way to 1.08 and 1.16 respectively. The [draw dialog](../evidence/he-draw.png) used a separate test-only quiet-turn limit. Automatic draws remain disabled in live play.

Additional browser cases checked [both choices when a capture exists](../evidence/choices.png), [hammer windup](../evidence/capture-windup.png), [impact](../evidence/capture-impact.png), both burn targets, [flames before removal](../evidence/burn.png), a single sound cue per strike or burn, locked input, touch controls, resize, [camera reset and orbit](../evidence/orbit.png), restart during a burn and recovery from WebGL loss mid-move. The restart dialog remains available to cancel an action deliberately. After 5 and 30 interruptions the resource counts matched at 150 meshes, 24 skeletons, 24 animation groups, 18 materials, 36 textures and 3 particle systems. A binary glTF import also passed.

## Performance

Windows 10.0.26300, Intel Core i5-13500, 32 GiB RAM, NVIDIA GeForce RTX 4060 using ANGLE Direct3D 11. Headless Chrome 159.0.8154.113 ran WebGL 2 at 1920 × 1080 with device pixel ratio 1. Node 24.13.1, Babylon.js 9.40.0, Vite 8.4.6 and Playwright 1.66.1 were used.

The prior build had one sample per scene. For the updated build, paired columns list the [first run](../evidence/custom-run1.json) followed by the [repeat](../evidence/profile.json). The heap column shows the repeat.

| Scene | Mean ms | p99 ms | Mean FPS | 1% low FPS before → after | Draws | Triangles | JS heap MiB start → end |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| High, idle | 5.00 | 6.1 / 5.8 | 200.01 / 200.00 | 157.17 → 156.56 / 161.29 | 136 | 410,660 | 50.4 → 45.0 |
| High, effects | 5.00 | 6.1 / 5.6 | 200.01 / 200.00 | 166.84 → 153.99 / 165.98 | 139 | 410,662 | 54.8 → 54.8 |
| Balanced, effects | 5.00 | 6.1 / 6.0 | 199.99 / 199.98 | 168.07 → 160.64 / 162.60 | 82 | 252,394 | 42.8 → 43.5 |

All three scenes matched the prior build’s mean frame time, draw count and triangle count. Both effects scenes had lower 1% lows than the prior sample. The largest change was a 7.7% drop in High with effects on the first run, narrowing to 0.5% on the repeat. These samples cannot establish a cause or rule out a change in slow-frame performance. All samples exceeded the proposed 60 FPS target.

Each run warmed up for 1.6 seconds and collected 1,599 intervals over about 8 seconds of Babylon render callbacks with animation, base indicators and shadows active. Stress runs sustained flames, smoke and sparks, averaging 108–109 active particles. The 1% low is 1,000 divided by the mean duration in milliseconds of the slowest 1% of frames. Babylon instrumentation reports draw calls and active indices divided by three across passes. Chrome’s JS heap fluctuates with garbage collection and excludes driver and GPU memory.

## Limits and remaining issues

- No unresolved rule or localization failures were observed in the tested cases. The Vite bundle warning and variation in the slowest frames are recorded above.
- The new rules leave the existing burn target order and draw settings intact. No extra capture priority, repetition rule or automatic draw was added.
- Browser results cover Chrome on this desktop. Phone dimensions and touch were emulated. The tests checked accessible names and announcements in the DOM. Physical phones, other engines and screen reader speech were not verified.
- The roughly 200 FPS headless cadence measures render callbacks. It cannot establish displayed frame rate on another system. Stable resource counts cover the tested restarts only.
- The child-facing language and usability still require Ofir’s review.
