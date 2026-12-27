# Phase 3 review for Ofir

**Awaiting manual approval.** Both modes run entirely on the device. The approved [rules engine](../src/game/rules.ts) is unchanged. No dependency, service, account or fee was added.

[Watch 16 seconds of gameplay with sound](../evidence/phase3/gameplay.mp4) · [Browser results and move transcripts](../evidence/phase3/browser.json) · [Tournament games](../evidence/phase3/tournament.json)

![Hebrew game mode selection](../evidence/phase3/modes.png)

## What to try

1. Choose **שני שחקנים**. The [local game](../evidence/phase3/local.png) opens after the usual preparation screen. Try C3 → D4 and B6 → C5. Check the capture warning and the marked destinations.
2. Use **תפריט ראשי**. [Cancel the confirmation](../evidence/phase3/confirmation.png) once, then confirm it. Choose **נגד המחשב**. Check the [level 1 and Orange defaults](../evidence/phase3/setup.png) or inspect the [phone menu](../evidence/phase3/modes-phone.png) and [phone settings](../evidence/phase3/setup-phone.png).
3. Select [Expert and Blue](../evidence/phase3/expert.png). Press **התחל משחק**. The [Cyan search indicator](../evidence/phase3/thinking.png) clears before the [opening walk](../evidence/phase3/opening.png). Try rotating during the search. A restart repeats the opening with your chosen settings.
4. Try Expert as Orange after a human opening. The [Amber indicator](../evidence/phase3/thinking-amber.png) stays inside the turn area. The quickest levels may finish before a spinner frame is visible.

The recording uses real Chrome footage at 1920 × 1080, 25 fps, with the game’s Web Audio output. After the computer’s opening, it cuts to turn 14 of a [replayable tournament position](../tests/computer-position.mjs). The human walks F6 → E5 and D6 burns. The worker chooses F4 × D6 × F8. See the [first punch](../evidence/phase3/capture.png), [second punch](../evidence/phase3/second.png) and [new queen](../evidence/phase3/queen.png). The stills of the impacts pause after rendering to capture the sparks. Playback in the video runs at normal speed.

## Gameplay and browser checks

The production build and all 49 Node tests passed, including 12 [computer tests](../tests/ai.test.ts). They cover legal paths, short and long branches, backward continuations, queens, burns, final-square crowning, wins, optional draws, budgets, cancellation, invalid paths and stale results.

The [original Chrome suite](../evidence/phase3/local-tests.json) passed after adding the local mode click. It exercised all 15 custom positions in 19 runs, two complete local games, Hebrew and English, mouse, keyboard, touch emulation, camera controls, WebGL recovery and both combat styles. The separate idle, ring, Cyan rig, warrior, combat camera, arena and profile scripts passed. The [three-minute idle run](../evidence/phase3/idle.json) logged 35,984 frames, all eight gestures, no drift and an unchanged position.

The [new browser suite](../tests/computer.mjs) checked six menu sizes, all five buttons, default selections, delayed board initialization, both worker colors, input ownership, rotation, restart settings, menu cancellation, teardown and production startup without test hooks. It also verified Amber’s C5 × E3 × G5 hammer chain with a backward continuation and one final damage mark.

Two issues found during testing were fixed. The Hebrew toolbar now collapses its guide label when it would overlap the search indicator. Returning from a match restores keyboard focus to the local mode card. A production check used touch at 390 × 844 to start a level 2 Cyan game, switched to English and started local play by keyboard after returning to the menu. All requests went to the local origin.

Two additional games ran from the normal opening through the result dialog. Playwright clicked the human moves. The computer used its real browser worker. Node replayed each action and compared the resulting board, turn, captures, burns and promotions. Neither game injected a position or skipped an animation. The scripts used reduced motion after the initial handoff.

| Computer | Actions | Turns | Computer burns | Outcome |
| --- | ---: | ---: | ---: | --- |
| Orange, level 1 | 29 | 27 | 5 | [Human Cyan won by elimination](../evidence/phase3/result-Amber.png) |
| Blue, level 3 | 32 | 31 | 1 | [Computer Cyan won by blocking Amber](../evidence/phase3/result-Cyan.png) |

## Search and difficulty

The [turn enumerator](../src/game/turns.ts) calls the same `legal` and `plan` functions as the match. It follows every required continuation before yielding. The [worker](../src/ai/worker.ts) reports a square sequence and search statistics. The [controller](../src/ai/computer.ts) validates the sequence against the original position, then submits each step through `Match.choose`. The normal render loop advances each animation. A worker belongs to one decision. Cancellation terminates it and clears queued steps. Both the worker identity and the original position must match before a reply is accepted.

| Level | Search policy | Maximum whole turns | Target limit |
| --- | --- | ---: | ---: |
| 1 · קל מאוד | Weighted random. Each capture path has twice the chance of a walk. | 0 | 30 ms |
| 2 · קל | Material and terminal outcomes. An 18% chance of sampling any legal turn. | 1 | 45 ms |
| 3 · בינוני | Positional evaluation and alpha-beta pruning | 3 | 75 ms |
| 4 · קשה | Deeper search with captures, promotion and burns used in move ordering | 5 | 160 ms |
| 5 · מומחה | Iterative deepening with previous best moves and a 50,000-entry bound-aware transposition table | 10 | 550 ms |

The initial opening probe took about 4 ms for three turns and 14 ms for five. Expert completed nine turns in 550 ms. The easier levels have headroom for slower devices and queen-heavy positions. [Search](../src/ai/search.ts) checks its clock during expansion and recursion. A timeout returns the last completed iteration, with a complete legal turn available even before depth one finishes.

The [evaluation](../src/ai/evaluation.ts) starts at 100 for a warrior and 275 for a queen. It rewards progress, central squares, diagonal support, mobility, promotion pressure and attacks. It considers both armies’ initial legal captures, including long-range queen attacks. A walk that would burn a piece earns no mobility bonus. Search scores the actual resulting material after the penalty and any final-square promotion. Terminal scores use ±100,000 adjusted for distance. A draw scores zero.

In a separate [96-game calibration](../evidence/phase3/weights.json) at depth three, the chosen evaluation beat material alone 20–9 with three unfinished games. A 175-point queen variant beat material alone 21–8 with three unfinished games. The two positional variants split their direct games 15–15 with two unfinished. The results support positional scoring and leave the queen value unresolved. The higher initial value remains provisional.

## Tournament results

Node 24.13.1 ran seven local workers on an Intel Core i5-13500. Each of ten level pairings played both colors on 16 starts. Twelve came from the opening and seeded legal play through turn 23. Four covered capture branches, promotion and queen play. Every returned step was replayed through `plan`.

**320 games, 9,938 decisions and zero illegal turns.** There were 249 eliminations, 63 blockades and eight games still in progress at the 110-turn test cap. The cap is exclusive to the benchmark. The approved game keeps automatic draws disabled.

| Level | Wins / 128 | Win rate | Unfinished | Decisions | Mean ms | Max ms | Mean / max depth | Evaluated positions | Mean per decision |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 0% | 0 | 1,446 | 0.021 | 0.278 | 0 / 0 | 0 | 0 |
| 2 | 33 | 25.8% | 0 | 1,658 | 0.024 | 0.804 | 1 / 1 | 11,345 | 6.8 |
| 3 | 68 | 53.1% | 4 | 2,197 | 0.987 | 12.067 | 2.92 / 3 | 460,901 | 209.8 |
| 4 | 96 | 75.0% | 6 | 2,321 | 11.087 | 138.250 | 4.72 / 5 | 4,595,149 | 1,979.8 |
| 5 | 115 | 89.8% | 6 | 2,316 | 303.940 | 551.481 | 8.34 / 10 | 77,925,970 | 33,646.8 |

The denominator includes unfinished games. The table counts static or terminal leaf evaluations across iterations. Level 1 generates turns without scoring leaves. Timings cover the search function only. Browser worker startup, message delivery and animation add time. Expert used 13,981,506 table hits and reached its deadline in 828 decisions. Its longest measured search exceeded the target by 1.481 ms. Deadline checks are cooperative.

| Stronger level | Against 1 | Against 2 | Against 3 | Against 4 |
| --- | --- | --- | --- | --- |
| 2 | 32–0 | | | |
| 3 | 32–0 | 31–1 | | |
| 4 | 32–0 | 32–0 | 26–4, 2 unfinished | |
| 5 | 32–0 | 32–0 | 29–1, 2 unfinished | 22–6, 4 unfinished |

The ordering held across this sample. Several gaps are large, especially between levels 1 and 2. A separate beginner test presented one winning jump and one self-burning walk. Across 300 evenly spaced choices, level 1 took the win 200 times and missed it 100 times. It completed every forced triple jump. These checks establish fallibility and legality. **Age suitability and difficulty balance remain unverified.** A supervised player review should follow Ofir’s approval.

## Responsiveness and limits

The measurements used hardware-accelerated headless Chrome 159.0.8154.113 on Windows, RTX 4060 via ANGLE D3D11, 32 GiB RAM, High quality at 1920 × 1080. The browser alternated five idle samples with five real Expert opening searches on the same 24-piece board.

| Sample | Rendered frames | Total sampled time | Render callbacks per second | Largest frame gap |
| --- | ---: | ---: | ---: | ---: |
| Idle | 553 | 2,763.8 ms | 200.1 | 7.9 ms |
| Searching | 555 | 2,768.4 ms | 200.5 | 5.8 ms |

Every search sample showed a changing warrior hip position and advancing ring clock. No main-thread long task was recorded during the sampled searches. The rates describe render callbacks on this machine. Display refresh rates can differ. The [separate full-board profile](../evidence/phase3/profile.json) measured 115 draw calls, 1,021,431 triangles and a 135.48 fps 1% low at idle.

No unresolved gameplay failure was observed in the covered checks. Chrome was the only browser tested. Phone sizes and touch were emulated. We have no physical phone measurements. Vite still warns about the 1.77 MB minified Babylon.js session chunk, loaded only after a game is requested. The first menu reuses the existing 2.49 MB local portrait sheet.

## Reproduce

Run these from the project root with Node 24, installed Chrome and the existing dependencies. For the recording, use FFmpeg, ffprobe and Playwright’s FFmpeg helper. The tournament seeds, starting boards and cap are in [the runner](../tests/tournament.mjs). Hardware and scheduling can affect the final completed search depth. The browser matches use live tie-breaking and may differ on replay.

```sh
npm test
npm run build
npm run test:browser
npm run test:computer
node tests/tournament.mjs --tune
npm run test:tournament
node tests/computer-film.mjs
```
