# CyberCheckers

Play 3D checkers with a second player on the same device or against a local computer opponent. Built with Babylon.js, TypeScript and Vite. Use a desktop or touch browser with WebGL 2 and hardware acceleration.

**Review status** — The build is for Ofir’s review. Obtain Ofir’s explicit approval before showing it to Adam.

[Watch Phase 3](evidence/phase3/gameplay.mp4) · [Review the computer tests and measurements](docs/computer-review.md)

![Choose a game mode](evidence/phase3/modes.png)

[Open the arena gallery](evidence/arena/index.html), [watch the board change during play](evidence/arena/arena.mp4) or [review the screenshots and measurements](docs/arena-review.md).

[Watch the selection rings in play](evidence/rings/rings.mp4) · [View the browser checks and performance results](docs/rings-review.md)

[Watch the living warriors](evidence/idle/idle.mp4) · [Review idle behavior and measurements](docs/idle-review.md)

![Hebrew game board with 24 warriors](evidence/combat-styles/fists.png)

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. This is usually [http://localhost:5173](http://localhost:5173). If Vite reports an existing process for this project, use the URL in that message. No account, game server, API key or asset download is required while playing.

For a type-checked production build and local preview, run the following.

```sh
npm run build
npm run preview
```

Serve the contents of `dist/` at the root of an HTTP origin. The game uses ES modules and root-relative asset paths.

## Play

Choose **שני שחקנים** for pass-and-play or **נגד המחשב** for [computer setup](evidence/phase3/setup.png). Choose a difficulty from 1 to 5 and the computer’s color, then press **התחל משחק**. By default the computer plays Orange at level 1. If you choose Blue for the computer, it opens the game. The rotating indicator beside **המחשב חושב...** appears only during a search. You can still adjust the camera while waiting.

Restart keeps your mode, difficulty, computer color and current settings. Use **תפריט ראשי** to change opponents. Leaving an active match requires confirmation.

Open **הגדרות → חוקי המשחק** to adjust [the game rules](evidence/rules/defaults.png). All three switches default to **כן**.

- **תנועה חופשית של מלכה** lets queens move and capture from a distance. Turn it off for one-square moves and adjacent captures throughout the turn.
- **אכילה מרחוק במהלך קומבו של מלכה** lets a flying queen capture from a distance on every jump. Turn it off to require an adjacent enemy after the first capture. Try [A1 → E5 → H2](http://localhost:5173/?scenario=king-chain) with each setting.
- **אכילה לאחור ברצף אכילות** lets regular warriors jump backward after their first capture. Turn it off for forward-only chains. Queens can always capture backward.

Changes apply on the next new game, including a confirmed restart or Play again. The guide keeps explaining the game in progress. **שחזור ברירת המחדל** restores all three defaults. [See the rule combinations and verification results](docs/rule-variants.md).

**סגנון קרב** (Combat style) in Settings starts on **אגרופים** (Fists). Select **פטישים** (Hammers) to use the original hammer attacks. This choice applies to all warriors and queens and is saved in this browser when local storage is available. [Watch two punches with game sound](evidence/combat-styles/punch.mp4).

Hebrew (he-IL) is the default. The gear button opens Settings. The first selector changes the language between Hebrew and English at any point between moves. The game remembers this preference in local browser storage when available. Changing the language preserves the board, move selection, camera and turn.

Choose a warrior with rotating rings. A [bright outline](evidence/rings/detail.png) marks your selection while the two tracks keep rotating in opposite directions. All other eligible warriors still rotate until you move. During a [capture chain](evidence/rings/continuation.png), only the warrior that must continue rotates. Blocked and opposing bases stay dim and still. All rings pause during playback.

Cyan advances toward rank 8. Amber advances toward rank 1. A regular warrior walks one diagonal step forward or jumps forward over an adjacent enemy. Under the default rules it can also jump backward after that first capture. Pick any legal path, even the shortest one. Once a jump is made, keep jumping with that warrior until it has no more captures.

A regular warrior becomes a queen only when it **ends its turn** on row 8 for Cyan or row 1 for Amber. Earlier visits have no effect. A warrior that passes through that row and finishes elsewhere stays regular. [Try D6 → F8 → H6](http://localhost:5173/?scenario=leave-row) to see the rule in action.

Flying queens travel either way along any open diagonal. They can jump the first enemy from a distance. All queens must land on the very next empty square directly behind the enemy. A blocked landing prevents the jump. Win by removing all enemies or leaving them no legal moves.

**Burn the Coward.** If a jump is available at the start of your turn, a walk is still legal. The mover burns at its destination if it could have jumped. Otherwise the first capture-capable warrior burns, scanning from A8 to H8 and down through H1. Any legal first jump avoids the penalty. The opponent waits for the burn to finish.

Try **C3 → D4**, then **B6 → C5**. Cyan can now jump from D4 to B6. To see a burn instead, walk from D4 to E5. Restart from the toolbar to try both outcomes.

| Control | Action |
| --- | --- |
| Click or tap | Select a warrior, then a destination |
| Rotate board | Unlock drag to orbit and tilt. Press again to lock the current angle. |
| Scroll or pinch | Zoom |
| Arrow keys | Move the keyboard cursor by square |
| Enter or Space | Choose the focused square |
| Escape | Clear a selection outside a forced chain, or close a dialog |
| R or Reset view | After rotating, restore the original view and lock rotation again. Zoom alone leaves reset disabled. |

**מצלמת קרב קולנועית** (Cinematic combat camera) is on by default. Turn it off in Settings to keep the strategic view during attacks. The browser remembers this choice. Reduced motion keeps the board view too. At normal speed, a punch sequence takes about 1.72 seconds and a hammer sequence takes 1.98 seconds. Chain captures use a shallower camera move and return to the board for each choice.

Cyan and Amber share the same armored warrior. On the final jump, the falling defender or the hammer striking the ground leaves a chipped patch. A burn leaves soot. These marks persist until restart and never change the legal squares.

Warriors breathe, shift their weight and occasionally look around, adjust their armor or check their gloves or hammers. Select a warrior anytime to interrupt a gesture. Reduced motion disables these movements.

Settings offer cinematic, fast and reduced motion plus three graphics presets. The system reduced-motion preference sets the initial speed. High uses a glow pass and 2048-pixel shadow map. Balanced uses 1024-pixel shadows without glow. Low disables shadows and reduces particle counts.

Cyberspell’s *Downward Spiral To Hell v12* loops during play. Returning to the main menu or hiding the tab pauses the track. The speaker button mutes all audio. In Settings, set **עוצמת המוזיקה** (Music volume) to zero to keep just the effects.

## Verify

Use the [local review positions](docs/scenarios.md) to replay the custom rules on the actual board. For example, open [Amber’s two jumps](http://localhost:5173/?scenario=amber-chain) and click C5, E3, then G5. Production builds ignore these links.

```sh
npm test
npm run test:browser
npm run test:computer
npm run test:rules
npm run test:tournament
node tests/tournament.mjs --tune
node tests/computer-film.mjs
node tests/idle.mjs
node tests/idle-watch.mjs
node tests/idle-film.mjs
node tests/rings.mjs
node tests/rings.mjs --record
node tests/cyan.mjs
node tests/warrior-review.mjs
node tests/combat.mjs --record
node tests/combat-styles.mjs --record
node tests/arena.mjs --record
node tests/profile.mjs evidence/idle/profile.json
```

- The first command runs deterministic rule and match tests directly in Node without a renderer.
- The computer browser checks exercise both factions, worker rendering, cancellation and two complete pointer-driven games. The tournament plays 320 seeded pairings. The optional tuning run compares three evaluation configurations. See [Phase 3 results](docs/computer-review.md) for timing and reproducibility limits.
- The browser and profiling scripts use Playwright and installed Chrome. For a different installed Chromium channel set `BROWSER_CHANNEL`, for example `msedge`. Run these scripts sequentially. They share `.local/validation/` and write local evidence.
- The browser suite exercises the rendered board, UI, graphics recovery and a production smoke test. It checks localization, checks ring motion directly in WebGL, plays each review position and completes two matches from the opening through victory. The profile command measures a full board with idle animation and under continuous effects, five captures from the same 24-piece position and the final six-piece position of a 46-action replay.
- The idle checks sample regular and queen poses, exercise interruptions and log three minutes of unattended play. The film script cues the eight gestures for close-ups and records real moves with the same rig. See the [idle review](docs/idle-review.md).
- `node tests/rings.mjs` checks directions, periods, selection, alignment and input locks. Run it again with `--record` to save a silent 1080p recording of the game canvas in `evidence/rings/`.
- The rig and camera scripts check both armies and write real Babylon views to `evidence/arena/`. Omit `--record` to run without recording. The optional video exports need local FFmpeg and ffprobe. The arena tour additionally uses Playwright’s recording helper, available through `npx playwright install ffmpeg`.

See the [combat style checks and measurements](docs/combat-styles.md). Earlier results include the [idle review](docs/idle-review.md), the [ring review](docs/rings-review.md), the [arena review](docs/arena-review.md), the [gameplay report](docs/validation.md), [browser results](evidence/browser.json) and [machine measurements](evidence/profile.json).

## Project map

| File | Responsibility |
| --- | --- |
| [CYBERCHECKERS.md](CYBERCHECKERS.md) | Authoritative custom rules and game specification |
| [docs/decisions.md](docs/decisions.md) | Scope, integration and engine decisions |
| [src/game/rules.ts](src/game/rules.ts) | Pure legal moves, snapshots, penalties, promotion and results |
| [src/game/config.ts](src/game/config.ts), [src/rule-preferences.ts](src/rule-preferences.ts) | Frozen match rules and next-game browser preferences |
| [src/game/match.ts](src/game/match.ts) | Phases, bounded progress, selection, cancellation and one authoritative commit |
| [src/main.ts](src/main.ts), [src/session.ts](src/session.ts) | Mode selection, lazy board startup, render loop and teardown |
| [src/game/turns.ts](src/game/turns.ts), [src/ai](src/ai) | Whole turns, local worker, position evaluation, search and animated playback |
| [src/input.ts](src/input.ts), [src/ui.ts](src/ui.ts) | Controls, accessibility, HUD and dialogs |
| [src/i18n](src/i18n) | Typed English and Hebrew resources, language preference, direction and isolated board coordinates |
| [src/view](src/view) | Shared warrior mesh loader and rig, procedural models, camera, picking, shadows, animation and particles |
| [src/audio.ts](src/audio.ts) | Looping music, sound effects and volume controls |
| [docs/assets.md](docs/assets.md) | Asset provenance, prompts and license references |

The match holds one pending action during playback. Reset drops it. Hiding a tab or losing the graphics context during normal playback settles it once. A restored scene reconciles with the same position. If the browser cannot restore graphics, a reload control starts a fresh game. No timer picks a penalty or changes the winner.

For future models, `importModel(scene, urlOrFile)` in [src/view/import.ts](src/view/import.ts) loads a Babylon asset container. Inspect meshes, skeletons and animation groups, adapt the rig in `warrior.ts`, then dispose of the container when finished. The loader is tested with a binary glTF fixture and excluded from the normal procedural build until used.

## Limits of this build

- Both modes run locally. Reloading returns to the menu. There is no online multiplayer or saved match.
- Difficulty tuning is provisional. A child’s experience at level 1 still needs supervised review following Ofir’s approval.
- The warriors use rigid armor plates. Both armies share the unarmed guard and the articulated two-handed hammer grip. At low camera angles some figures can overlap visually. Reset view restores the elevated board.
- No automatic draw is enabled. For rule experiments, a positive `Match.drawLimit` counts consecutive turns without capture, burn or promotion. The default is zero. The help text describes the default game.
- The build emits a Vite size warning for the lazily loaded 3D session bundle. The menu uses a local portrait sheet. Board textures and the two WebP portraits load after game selection.
- Browser coverage is limited to the documented Chrome environment. Touch and phone dimensions were emulated on the desktop GPU.
