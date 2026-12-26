# CYBERCHECKERS — Game Specification

## Current iteration — gameplay first

This iteration covers localization, move clarity and engine correctness. Preserve the board, environment, models, effects and overall layout. Defer new factions, art assets, textures, cinematic changes and UI redesign to a separately approved phase.

**Review gate.** Ofir must explicitly approve this game before anyone presents it to Adam. A passing test suite or a local build does not grant that approval.

### Language and reading direction

- Default to Hebrew (he-IL) with short, natural instructions that a seven-year-old Israeli player can understand. Use a consistent readable Hebrew font. Keep English as a selectable secondary language.
- Keep every player-facing message in dedicated language resources, including loading and recovery, all dialogs, rules, HUD prompts, warnings, status, settings, keyboard announcements, tooltips and results. The CYBERCHECKERS name, logo and board coordinates stay in English. Source identifiers and developer documentation stay in English.
- Apply RTL to the Hebrew interface and isolate embedded coordinate names. Keep the board, axes, camera and input coordinates unchanged. Changing languages must preserve the match.

### Who can move

- Use the same legal actions for input and for the illuminated bases. On every new position, determine all eligible warriors of the current side. A possible first jump leaves legal walks available under the burn rule. During a chain only its continuing warrior is eligible.
- Pulse only the existing bases of unselected eligible warriors. Use a gentle, synchronized sinusoidal brightness change with a period near 1.5 seconds, retaining the faction color. A selected warrior, including an automatically selected continuing jumper, has a stronger steady light.
- Blocked and opposing bases remain steady. Suspend pulsing while gameplay is locked, including moves, strikes, promotion, burns, resolution and game over. Refresh on selection, cancellation, continuation, turn change, recovery and restart.
- Use the existing frame clock and shared materials. Add no rings, geometry, particles, draw passes, per-warrior timers or per-frame eligibility scans.

## Mission
Build a polished, playable, cinematic 3D browser checkers game using Babylon.js. Combine authentic board-game strategy with futuristic armored warriors carrying massive war hammers. Prioritize responsiveness, visual coherence and reliable rules over feature count. Integrate with CYBERSTUDIO conventions where applicable; inspect the existing repository before changing anything. Do not purchase assets, services or dependencies.

## Technology and architecture
- Babylon.js, TypeScript and Vite for a new standalone project; preserve compatible existing infrastructure if present. Use modular `@babylonjs/core` and `@babylonjs/loaders` packages with matching versions. Babylon.js is the selected rendering engine; do not introduce THREE.js or a second rendering engine. If existing infrastructure conflicts, report the conflict before migration.
- Prefer native Babylon.js capabilities: ArcRotateCamera for bounded orbit and zoom, scene picking for board interaction, AnimationGroup and skeletons for character animation, PBRMaterial for armor, ShadowGenerator for shadows, and particle systems for flames, smoke and sparks. Use optional post-processing selectively and profile its cost. No physics engine is required for the deterministic board rules.
- Separate deterministic rules engine, game state, input controller, renderer, animation director, audio and UI. Rendering must never decide legality or mutate authoritative state directly.
- Use original procedural or freely licensed assets with documented provenance. Support GLB/glTF import for later asset upgrades. No paid APIs.
- Provide a working local build and production build. Do not replace a working implementation with a mockup.

## Board and rules
Proposed initial ruleset (subject to owner approval): 8×8 board, 12 warriors per side, alternating turns, dark playable squares, diagonal forward movement for ordinary pieces, adjacent diagonal jumps over enemies into vacant squares, promotion on the opposite back rank, kings move and capture diagonally in either direction one step/jump at a time. Ordinary pieces capture forward only. A promotion ends the current turn. Multiple jumps with the same piece must continue until exhausted unless promotion ends the turn. Win when the opponent has no pieces or legal moves. Keep draw rules configurable; do not invent an undisclosed competitive ruleset.

### Signature rule: BURN THE COWARD
Unlike mandatory-capture checkers, allow a non-capture move when a capture exists. Snapshot all capture-capable pieces at the beginning of the turn. If the player chooses a quiet move, penalize one offending piece before the opponent can act. Proposed deterministic policy: if the moved piece was capture-capable, burn that piece at its destination; otherwise burn the capture-capable piece with the lowest stable board index. This policy is provisional and must be clearly documented for owner approval. Never burn a piece merely because a different legal capture was chosen. Show a concise warning that a capture is available without blocking the quiet move. Resolve the burn, remove the penalized piece, update the board and check victory before enabling the opponent's turn. No arbitrary timer or AI discretion determines the penalty.

## Warriors and visual direction
- Every piece is a recognizable humanoid warrior holding a visible war hammer, including idle, movement and king states.
- Proposed aesthetic: premium dark futuristic arena, metallic armor, distinct cyan and amber factions, readable silhouettes and restrained emissive accents. The board remains the focal point. No gore, dismemberment or graphic injuries.
- The approved king is the same warrior, slightly taller, with a larger war hammer and a crown. These are the only differences. Keep the regular team base. No extra armor, eyes, halos, rank rings or separate model.
- Build coherent original models with articulated limbs, readable hammer silhouettes and consistent scale. If final-quality models are unavailable, use honest procedural placeholders and report the limitation; do not claim AAA assets were delivered.

## Animation choreography
Quiet move: select, highlight legal destinations, walk to the destination, settle into idle. Capture: the attacker approaches the victim, raises the hammer, strikes with synchronized impact sound, sparks and brief optional camera shake; victim collapses or dissolves without gore; attacker reaches the legal landing square. Chain captures play sequentially, one strike per victim. No ranged attack or unexplained disappearance. Burn: isolate the offending warrior with a brief warning glow, engulf it in flames, transition to embers/ash and remove it. The entire sequence completes before opponent input is enabled. Use animation events or bounded timelines, not arbitrary sleeps as authoritative game logic. Offer reduced-motion/fast animation mode; identical final rules state in every mode.

## Camera, controls and UI
Default elevated three-quarter view showing the entire board. Optional bounded orbit/zoom and reset; never obscure legal squares. Mouse/touch select and move; highlight selected piece, valid moves and capture opportunities. Clear turn indicator, remaining pieces, king status, capture/penalty feedback, restart with confirmation, sound toggle, animation speed and quality settings. Responsive layout; no tiny unreadable labels or oversized HUD. Keyboard navigation and color-independent faction indicators. Start with local two-player hot-seat; AI and online multiplayer are later milestones, not required in the first build.

## State and reliability
Explicit phases: READY, SELECTED, MOVE_ANIMATION, CAPTURE_ANIMATION, CHAIN_CAPTURE, BURN_ANIMATION, TURN_RESOLUTION, GAME_OVER. Reject input during locked phases. Use a deterministic action plan and one authoritative commit per action; visual playback must reconcile to the committed state. Handle interrupted animations, reset, resize and WebGL context loss without duplicated moves or permanent locks. Ensure restart cancels stale callbacks. Apply CYBERSTUDIO's NO DEAD-END STATES principle: bounded recovery, clear actionable errors, no infinite retries. Preserve validated work.

## Performance by design
Target smooth 60 FPS at 1080p on RTX 4060 as a proposed benchmark, not a guaranteed result. Profile a full 24-warrior board with shadows and simultaneous effects. Reuse geometry/materials, share textures, pool particles, cap particle counts and pixel ratio, avoid per-frame allocations, dispose Babylon.js meshes, materials, textures, particle systems, animation groups, observers and scene/engine resources on teardown as appropriate. Use instancing where appropriate for static repeated geometry; do not compromise independent skeletal animation. Provide quality presets and reduced effects. Measure frame time, 1% lows, draw calls, triangles and memory where available; report actual environment and results. No fabricated measurements or reliance on empty scenes.

## Acceptance tests
- Initial setup, legal and illegal moves, occupied squares, board edges, turn alternation.
- Single capture, multi-jump, promotion, king movement, no-move and no-piece victory.
- Quiet move with no available capture never burns anyone.
- Quiet move with available capture burns exactly the designated piece, including when another piece was moved; opponent input stays locked until burn finishes.
- Choosing a legal capture never triggers the burn penalty. Forced chain continuation works.
- Capture animation visibly contains a hammer strike for every captured warrior. Burn visibly contains flames before removal.
- Rapid clicks, restart during animations, reduced motion, resize, and repeated matches do not corrupt state or leak resources.
- Test rules independently of WebGL, and run real browser end-to-end checks of the rendered board, hammer strikes, burn sequence and turn transitions. Capture screenshots or video evidence where possible. Tests must verify actual behavior, not merely component existence.

- Verify Hebrew as the default across the entire player interface, RTL layout at desktop and phone sizes, accessible labels, and language switching without board changes.
- Check the actual rendered bases for both armies, blocked and selected warriors, normal play, captures, chains, kings, promotion, burns, restart and locked phases. Capture browser screenshots at both ends of the light cycle.
- Play complete browser matches from initial setup through results. Compare full-board performance with the previous build. Record the actual environment, results, remaining defects and limits.

## Delivery sequence
1. Inspect repository, record assumptions and identify integration boundaries.
2. Implement and test deterministic rules engine and playable board.
3. Add original warriors, hammers, movement and capture animations.
4. Implement burn penalty and cinematic flame effect.
5. Polish camera, UI, audio, accessibility and quality settings.
6. Run production build, rule tests, real browser validation and performance profiling.
7. Submit the localized game and evidence for Ofir’s review. Only explicit approval permits presentation to Adam.

Deliver source code, README with run/build instructions, asset provenance, rule decisions, test results, performance report and known limitations. Do not claim completion without evidence. Keep scope focused; do not add unrelated systems or purchase anything. Ask the owner before irreversible architectural changes or changes to the signature rules.
