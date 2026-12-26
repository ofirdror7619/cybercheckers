# CyberCheckers

A two-player, pass-and-play 3D checkers game built with Babylon.js, TypeScript and Vite. Use a desktop or touch browser with WebGL 2 and hardware acceleration.

**Review status** — The build is for Ofir’s review. Obtain Ofir’s explicit approval before showing it to Adam.

![Hebrew game board with four available warriors in the first row](evidence/pulse-bright.png)

## Run locally

Use Node.js 24 and npm. Run these commands from the project root.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. This is usually [http://localhost:5173](http://localhost:5173). No account, game server, API key or asset download is required while playing.

For a type-checked production build and local preview, run the following.

```sh
npm run build
npm run preview
```

Serve the contents of `dist/` at the root of an HTTP origin. The game uses ES modules and root-relative asset paths.

## Play

Hebrew (he-IL) is the default. The gear button opens Settings. The first selector changes the language between Hebrew and English at any point between moves. The game remembers this preference in local browser storage when available. Changing the language preserves the board, move selection, camera and turn.

The existing bases pulse together under warriors that can move. All other bases stay dim. The selected warrior stays bright, including the warrior that must continue a chain. The pulse pauses during animations. Compare [the bright phase](evidence/pulse-bright.png), [the dim phase](evidence/pulse-dim.png) and [a selected warrior](evidence/selected.png).

Cyan starts on ranks 1–3 and advances toward rank 8. Amber starts on ranks 6–8 and advances toward rank 1. Select a warrior and then a marked dark square. A walk is one diagonal step. A jump goes over an adjacent enemy into the vacant square beyond it. Continue a chain with that same warrior. Reaching the opposite back rank ends the turn. A king is slightly taller and carries a larger hammer and a crown. Kings can also move and jump backward. Win by removing all enemies or leaving them no legal moves.

**Burn the Coward is provisional for owner review.** If a jump is available at the start of your turn, a walk is still legal. The mover burns at its destination if it could have jumped. Otherwise the first capture-capable warrior burns, scanning from A8 to H8 and down through H1. Any legal first jump avoids the penalty. The opponent waits for the burn to finish.

Try **C3 → D4**, then **B6 → C5**. Cyan can now jump from D4 to B6. To see a burn instead, walk from D4 to E5. Restart from the top-right toolbar to try both outcomes.

| Control | Action |
| --- | --- |
| Click or tap | Select a warrior, then a destination |
| Drag the board | Orbit and tilt |
| Scroll or pinch | Zoom |
| Arrow keys | Move the keyboard cursor by square |
| Enter or Space | Choose the focused square |
| Escape | Clear a selection outside a forced chain, or close a dialog |
| R or Reset view | Restore the default camera |

Settings offer cinematic, fast and reduced motion plus three graphics presets. The system reduced-motion preference sets the initial speed. High uses a glow pass and 2048-pixel shadow map. Balanced uses 1024-pixel shadows without glow. Low disables shadows and reduces particle counts. The sound control mutes all effects.

## Verify

```sh
npm test
npm run test:browser
npm run profile
```

- The first command runs deterministic rule and match tests directly in Node without a renderer.
- The browser and profiling scripts use Playwright and installed Chrome. For a different installed Chromium channel set `BROWSER_CHANNEL`, for example `msedge`. Run these scripts sequentially. They share `.local/validation/` and write local evidence.
- The browser suite exercises the rendered board, UI, graphics recovery and a production smoke test. It then checks localization, reads brightness directly from WebGL and plays two complete matches from the opening through victory. The profile command measures a full board with idle animation and under continuous effects.

See the [validation and performance report](docs/validation.md), [browser results](evidence/browser.json) and [machine measurements](evidence/profile.json).

## Project map

| File | Responsibility |
| --- | --- |
| [CYBERCHECKERS.md](CYBERCHECKERS.md) | Original game brief |
| [docs/decisions.md](docs/decisions.md) | Scope, integration boundary, proposed rules |
| [src/game/rules.ts](src/game/rules.ts) | Pure legal moves, snapshots, penalties, promotion and results |
| [src/game/match.ts](src/game/match.ts) | Phases, bounded progress, selection, cancellation and one authoritative commit |
| [src/input.ts](src/input.ts), [src/ui.ts](src/ui.ts) | Controls, accessibility, HUD and dialogs |
| [src/i18n](src/i18n) | Typed English and Hebrew resources, language preference, direction and isolated board coordinates |
| [src/view](src/view) | Procedural models, camera, picking, shadows, animation and particles |
| [src/audio.ts](src/audio.ts) | Impact sample and synthesized sound effects |
| [docs/assets.md](docs/assets.md) | Asset provenance, prompts and license references |

The match holds one pending action during playback. Reset drops it. Hiding a tab or losing the graphics context during normal playback settles it once. A restored scene reconciles with the same position. If the browser cannot restore graphics, a reload control starts a fresh game. No timer picks a penalty or changes the winner.

For future models, `importModel(scene, urlOrFile)` in [src/view/import.ts](src/view/import.ts) loads a Babylon asset container. Inspect meshes, skeletons and animation groups, adapt the rig in `warrior.ts`, then dispose of the container when finished. The loader is tested with a binary glTF fixture and excluded from the normal procedural build until used.

## Limits of this build

- Local play only. There is no AI, online play or saved match after reloading the page.
- The warriors use first-pass procedural armor and rigid joint animation. They can be replaced with authored assets later. At low camera angles some figures can overlap visually. Reset view restores the elevated board.
- No automatic draw is enabled. For rule experiments, a positive `Match.drawLimit` counts consecutive turns without capture, burn or promotion. The default is zero. The help text describes the default game.
- The build emits a Vite size warning for the main game and engine bundle. Initial loading also includes a local 2.49 MB portrait sheet.
- Browser coverage is limited to the documented Chrome environment. Touch and phone dimensions were emulated on the desktop GPU.
