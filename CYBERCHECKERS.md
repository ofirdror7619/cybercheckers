# CYBERCHECKERS — Game Specification

## Configurable game rules

In **הגדרות → חוקי המשחק**, show [three animated switches](evidence/rules/defaults.png). Each displays **כן** or **לא** and explains its saved setting. All start at **כן**, preserving the original CYBERCHECKERS game.

| Setting | Identifier | כן | לא |
| --- | --- | --- | --- |
| תנועה חופשית של מלכה | `allowFlyingQueen` | A queen can travel along a clear diagonal and capture from a distance. | A queen walks one diagonal square and can jump only an adjacent enemy. |
| אכילה מרחוק במהלך קומבו של מלכה | `allowLongRangeQueenCombos` | A flying queen can capture from a distance on every jump. | After the first capture, each enemy must be diagonally adjacent. |
| אכילה לאחור ברצף אכילות | `allowBackwardContinuationCapture` | A regular warrior can jump backward after its first capture in that turn. | Every regular warrior jump must be forward. |

Both queen types can walk and capture in either direction, including backward on their first jump. The settings leave the model, crown, scale, capture landing, promotion test, combat style and animation unchanged.

Save the three flags under `cybercheckers.rules` in local storage. Missing flags default to **כן**. **שחזור ברירת המחדל** restores all three to **כן** and leaves all other preferences intact. After an edit show **שינויים בחוקי המשחק ייכנסו לתוקף במשחק חדש.** A confirmed restart, play again or a new local or computer match takes the saved values. With storage unavailable, keep changes for the current page.

Freeze one [typed snapshot](src/game/config.ts) for the match. Carry it on every position, including intermediate jumps and worker requests. Movement, captures, indicators, burns, promotion, victory, search and evaluation use the same move generator. The worker restores the freeze after cloning. Each search owns its transposition table. **איך משחקים?** describes the active match in either language even when [different preferences are pending](evidence/rules/short-forward.png).

## Phase 3 — Game modes and the computer opponent

The previous gameplay engine was approved by Ofir. Phase 3 is pending Ofir’s manual approval. [Review the measurements and browser checks](docs/computer-review.md) or [watch the gameplay recording](evidence/phase3/gameplay.mp4).

- Start on the [game mode screen](evidence/phase3/modes.png). **שני שחקנים** opens the existing board preparation screen and local game. **נגד המחשב** opens [computer setup](evidence/phase3/setup.png). Defer the 3D engine, arena, models, audio and match until local play or **התחל משחק** is selected.
- Offer five levels from **קל מאוד** to **מומחה**. Start at level 1 with **כתום** selected under **המחשב ישחק בצבע**. The human gets the other army. **חזרה** returns to mode selection. Cyan always starts, including an automatic opening after the arena is ready when the computer plays **כחול**.
- A dedicated browser worker searches locally. No external inference, account, network service, database, payment or online multiplayer is involved. Use the same `legal` and `plan` functions for both players. A search edge ends only when the engine finishes the entire turn. Include short capture branches, all continuations, walks with penalties and final-square promotion. Honor terminal results and the optional quiet-turn limit.
- Level 1 samples legal paths with a modest capture preference. Level 2 looks one turn ahead at material with occasional random choices. Levels 3 and 4 add positional evaluation and deeper alpha-beta search. Level 4 orders tactical moves. Level 5 uses iterative deepening, ordered negamax, a per-search transposition table and a 550 ms target. Keep the last completed iteration and a legal fallback for unusually slow devices. These settings remain provisional.
- During search, keep the render loop, idle animations, ring clock and camera controls active. Show **המחשב חושב...** with an animated faction-colored indicator in the turn area. Clear it when the worker replies or is cancelled. Short searches need no extra display time.
- Refuse human selections on the computer’s turn. Validate the complete reply against the original position. Feed each step to `Match.choose` after the previous animation resolves. Preserve the existing camera, damage, sound, combat style, burn and promotion sequence.
- **תפריט ראשי** requires confirmation during play. Restart preserves mode, computer side, level and settings. Cancel pending work and queued steps on restart, session disposal and return to the menu. A terminated worker cannot affect a later match. The menu permits a fresh configuration.

## Adam’s combat settings and promotion names

- In **הגדרות → סגנון קרב** (Settings → Combat style), offer **אגרופים** (Fists, default) and **פטישים** (Hammers). Remember the choice locally as `cybercheckers.combatStyle`. When storage is unavailable, keep the current choice until reload. Switching styles between actions must preserve selection, chain ownership, legal destinations, damage, camera and turn.
- Use the same style for both armies, including promoted warriors. In Fists, remove all weapon triangles from the shared draw indices, including shadow passes. Suppress the hammer trail. Keep the original hammer asset, two-handed animation, trail, metallic sound, ground strike and camera available in Hammers.
- Fists uses a raised guard, bent knees and opposing hand motion while walking. Load the back leg and rotate the hips before the shoulders. Drive a straight punch into the breastplate, adjust aim for either height, follow through and return to guard. On the first frame at 60% of the capture, synchronize the glove, defender recoil, locally synthesized impact, small spark burst and camera impulse. Keep the action non-graphic and suitable for age seven.
- Display **מלכה** and **מלכות** in Hebrew and **Queen** and **Queens** in English. Use these names in both army counters, promotion notices, keyboard announcements and instructions. Preserve the internal `king` flag, model, armor, helmet, crown and movement rules. Promotion still depends solely on the final square.
- Review the [unarmed gameplay recording](evidence/combat-styles/punch.mp4) and [browser checks](docs/combat-styles.md). This change awaits Ofir’s explicit approval.

## Unified warriors and battle-worn arena

Ofir verified the gameplay baseline at `5e94847`. Protect all rules below, board coordinates, strategic view, controls, Hebrew localization and playable indicators. Ofir approved the [warrior design sheet](reference/warrior-reference.png) for character geometry, armor, materials, hammer and combat, and the [battle-worn arena](reference/board-reference.png) for concrete, surface damage and atmosphere. Use Blender, Babylon.js and zero-cost local tools. No paid assets or services.

- Build a human silhouette with layered blue and gunmetal plates, articulated joints, an angular visor, worn surfaces and, in Hammers mode, a two-handed mechanical hammer. Aim for about 1.1–1.3 squares in height, 0.55–0.65 across the shoulders and 0.8 across the base. Preserve selection and landing visibility with all 24 warriors present.
- Both armies use one mesh, one armor and hammer construction, the same 16-joint skeleton layout and identical motion. Each warrior has independent animation state. Share the texture maps and vary only paint and light palettes. Cyan has worn blue gunmetal with cyan lighting. Amber has worn orange gunmetal with amber lighting. Match each circular base to its army. Use portraits rendered from the same model and preserve the card dimensions, typography, Hebrew labels and counters.
- A queen of either army uses the same armor with 115% body height and the existing crown. In Hammers mode the hammer grows to 125% of its regular size. Apply growth only when the engine orders final-square promotion.
- At normal speed a capture lasts about 1.72 seconds with Fists and 1.98 seconds with Hammers. In Fists, accelerate through contact and let the shoulder follow through as the elbow folds back to guard. Use the same 15% playback speed increase for fast punches. Keep reduced-motion timing unchanged. In Hammers mode, plant and flex the legs, wind up from the hips, follow with the torso, sweep the hammer with both hands and trail its head. At contact synchronize the metallic strike, sparks, burst, gentle camera impulse and brief held pose. Let the defender fall in the direction of the blow, then clear it. Recover and land on the planned square. Keep combat child-friendly.
- Enable **מצלמת קרב קולנועית** by default and remember the choice in local storage. Ease a dedicated camera toward the pair and back. Keep the player's orbit, tilt, zoom and rotation lock intact. Use shallower camera moves on successive jumps and at fast speed. Turning the camera off keeps the animations, effects, sounds and rules. Reduced motion also keeps the board camera.
- Keep the legal action locked during playback. Only the match can commit it. On interruption, restore the strategic view and either reconcile to the planned result or honor an explicit restart. A camera failure must never strand a turn.
- Keep Cyan at the bottom and Amber at the top by default. Preserve the manual camera controls and the independent cinematic view. Never transform logical board coordinates to implement rotation.
- Preserve arena architecture, square dimensions and interface. Industrial concrete uses varied fissures, chipped corners, shallow baked craters, dust, discoloration and soot. Worn steel rails, exposed ties, small stones and vents support the setting. Use controlled faction lighting, contact shadows and restrained perimeter haze. Keep some slabs relatively intact. Maintain clear contrast, markers and the uninterrupted picking plane.

### Living warriors

- At rest, use the existing 16-joint rig for slow breaths, small changes in chest volume, shoulder motion, shifting hips, knee flexion, glances and a guard or two-handed grip that follows the body. Plant both boots. Keep the resting warrior, hammer and crown inside the occupied tile, even when looking around. Leave the root, pedestal, picking geometry, collision boundaries and game state alone.
- Both factions share eight short gestures. A warrior can scan left and right, scratch the side of the helmet, stretch the neck, adjust the guard or grip, inspect a glove or hammer, shake out a hand, roll the shoulders or settle into a new stance. Use restrained motion consistent with heavy armor. In Hammers mode the upper hand supports the hammer during either one-handed gesture. Return the free glove along a clear path to the shaft.
- Randomize each warrior’s starting phase, breathing period (3.55–4.65 seconds), strength and gesture schedule. Stagger the first gestures. After a gesture wait 8–25 seconds before requesting another. A busy board can defer the start. Space starts by at least 0.4 seconds and allow at most three gestures at once. Avoid overlapping copies and consecutive repeats on the same warrior.
- Use one render clock with independent actor state and shared procedural poses. Stagger resting skeleton updates at up to 60 Hz. Reuse pose buffers. No independent timers, extra meshes, particles or draw passes. Reduced motion disables the idle layer and preserves the playable rings.
- Selection interrupts a gesture immediately and settles the warrior into guard. Never queue input behind an idle gesture. Walking, a punch or hammer strike, a forced continuation, promotion, burning and defeat all have priority. Blend the resting grip through the existing approach and recovery. Keep hammer contact timing, queen scale and crown placement. During promotion guide the growing hammer clear of the crown. Resume breathing after playback.
- Check the full 24-warrior board unattended for at least three real minutes. Verify timing, pose variety, occupancy, hand contact, weapon clearance for regular warriors and queens, input interruption and frame cost. See the [gameplay recording](evidence/idle/idle.mp4) and [idle animation checks](docs/idle-review.md).

### Match damage

- Separate permanent board wear from match damage. The renderer observes the existing match plan and animation clock. No cosmetic state enters the rules engine.
- The opponent hit starts the spark burst at 60% of the jump. Continuing jumps leave the floor intact. In Fists, the final defender’s landing at 77.7% leaves the impact mark where the armor lands. In Hammers, the final jump brings the hammer shoe down at 73.6%. Verify the actual contact vertex against the board plane before emitting concrete dust, small chips and a persistent mark. Never stamp the board for an airborne hit.
- A burn leaves soot at the penalty square, including when the penalty falls on a different warrior. Retain the existing fire and let the residual smoke and embers dissipate. Clear all match marks and residual particles at restart while keeping the original wear.
- Batch permanent rubble and contact shadows. Use a single 24-slot decal mesh, shared texture atlases and fixed-capacity particle pools. Each eliminated warrior can leave at most one mark. Keep all decorative surfaces unpickable.
- Check both factions in Chrome, including queens, edges, interruptions, choice during chains and a full restart. Compare the opening and a heavily damaged late game at 1080p against the approved gameplay baseline. Review the [browser recordings and results](docs/arena-review.md). Wait for Ofir’s explicit approval before adding features.

**Review gate.** Ofir must explicitly approve this game before anyone presents it to Adam. A passing test suite or a local build does not grant that approval.

### Language and reading direction

- Default to Hebrew (he-IL) with short, natural instructions that a seven-year-old Israeli player can understand. Use a consistent readable Hebrew font. Keep English as a selectable secondary language.
- Keep every player-facing message in dedicated language resources, including loading and recovery, all dialogs, rules, HUD prompts, warnings, status, settings, keyboard announcements, tooltips and results. The CYBERCHECKERS name, logo and board coordinates stay in English. Source identifiers and developer documentation stay in English.
- Apply RTL to the Hebrew interface and isolate embedded coordinate names. Keep the board, axes, camera and input coordinates unchanged. Changing languages must preserve the match.

### Who can move — animated selection rings

- Use the same legal actions for input and for the illuminated bases. On every new position, determine all eligible warriors of the current side. A possible first jump leaves legal walks available under the burn rule. During a chain only its continuing warrior is eligible.
- Draw two concentric segmented tracks on each Babylon.js pedestal. Use angular plates, keyed inner rails, fine ticks, clean gaps and a restrained glow in electric cyan or warm orange. Both factions share the same geometry, markings and timing. Keep the regular base when a warrior becomes a queen.
- Rotate the outer track clockwise once every 5 seconds and the inner track counterclockwise once every 8 seconds while `Match.canPlay(square)` is true. Keep the light steady. A selected warrior retains both rotations, gains brighter segments and has a stationary outline with four fixed pointers. During a capture chain only the continuing warrior has this indicator.
- Keep blocked and opposing rings dim and still. Suspend the shared clock and show only dim stationary bases during movement, combat, burns, crowning, turn resolution and game over. Resume at the next input opportunity. Restart restores the opening eligibility and clock.
- Use pedestal-local coordinates for stable placement during orbit, zoom, cinematic framing, walking and promotion. Share one render clock and three state materials across both armies. Update eligibility on match revisions. Keep rings in the existing base draw with no extra particles, per-warrior timers or per-frame allocations for the indicator.
- Review the [in-game recording](evidence/rings/rings.mp4) and [browser checks and performance comparison](docs/rings-review.md).

## Mission
Build a polished, playable, cinematic 3D browser checkers game using Babylon.js. Combine authentic board-game strategy with futuristic armored warriors fighting with fists or war hammers. Prioritize responsiveness, visual coherence and reliable rules over feature count. Integrate with CYBERSTUDIO conventions where applicable; inspect the existing repository before changing anything. Do not purchase assets, services or dependencies.

## Technology and architecture
- Babylon.js, TypeScript and Vite for a new standalone project; preserve compatible existing infrastructure if present. Use modular `@babylonjs/core` and `@babylonjs/loaders` packages with matching versions. Babylon.js is the selected rendering engine; do not introduce THREE.js or a second rendering engine. If existing infrastructure conflicts, report the conflict before migration.
- Prefer native Babylon.js capabilities: ArcRotateCamera for bounded orbit and zoom, scene picking for board interaction, AnimationGroup and skeletons for character animation, PBRMaterial for armor, ShadowGenerator for shadows, and particle systems for flames, smoke and sparks. Use optional post-processing selectively and profile its cost. No physics engine is required for the deterministic board rules.
- Separate deterministic rules engine, game state, input controller, renderer, animation director, audio and UI. Rendering must never decide legality or mutate authoritative state directly.
- Use original procedural or freely licensed assets with documented provenance. Support GLB/glTF import for later asset upgrades. No paid APIs.
- Provide a working local build and production build. Do not replace a working implementation with a mockup.

## Authoritative custom rules

These rules take precedence over other checkers variants. Play on the 32 dark squares of an 8×8 board with 12 warriors per side. Cyan starts on ranks 1–3 and moves toward rank 8. Amber starts on ranks 6–8 and moves toward rank 1. Cyan goes first. Square 0 is A8, square 63 is H1 and rows run from left to right.

### Regular warriors

- Walk exactly one square diagonally forward to an empty square.
- Start a capture by jumping diagonally forward over one adjacent enemy. Land on the empty square immediately beyond it.
- After that first jump, the same warrior can jump forward. It can also jump backward when `allowBackwardContinuationCapture` is enabled. Each jump requires an adjacent enemy and the immediately following empty square. The next turn always starts forward only.
- For example, Amber jumps from C5 over D4 to E3. With backward continuation enabled it must also jump over F4 to G5 if that is the only continuation. With the setting disabled and no forward jump available, the turn ends on E3.

### Queens

- With `allowFlyingQueen` enabled, walk forward or backward any distance along a clear diagonal. For a jump, the first occupied square in either direction must contain an enemy.
- With it disabled, walk one square on a clear diagonal in either direction. A jump requires an adjacent enemy. Both kinds of queen can jump backward at any point in a turn.
- Land **immediately behind that enemy** on an empty square. From A1 with an enemy on D4 and clear B2, C3 and E5, a flying queen can capture only onto E5. F6, G7 and H8 are illegal landings. A short-range queen can walk to B2 and cannot attack D4 from A1.
- After the first jump, only a flying queen with `allowLongRangeQueenCombos` enabled can cross empty squares before the next enemy. Otherwise, continue only over adjacent enemies. The same landing rule applies to every jump. Never cross two warriors in one action.

### Free choice and required continuation

Offer every legal capture at the opening and at each branch. There is no maximum-capture rule, scoring preference or automatic path selection. A shorter legal choice carries no penalty. Remove each victim before looking for another jump. While a jump remains, keep the same warrior selected and the same player and turn number. Only its capture destinations are legal. Reject switching, walking, cancelling and ending the turn early.

Use the same rules engine for move plans, selection, playable bases, destination markers, keyboard announcements, penalty eligibility and blocked-position detection. The renderer consumes the origin, victim and destination of each planned action.

### Promotion depends exclusively on the final square

Evaluate promotion **once, at the end of the turn**. Finish the walk or every required jump and resolve any burn first. Promote a surviving regular warrior if and only if it finishes on rank 8 for Cyan or rank 1 for Amber. A warrior that finishes anywhere else stays regular, regardless of every earlier landing.

An intermediate visit to the promotion row earns nothing. Never record a visit, reserve a crown, carry promotion eligibility forward or grant temporary queen abilities. Check continuations using the warrior’s original abilities. While a jump remains, keep that warrior selected and skip the promotion check entirely. Returning to the promotion row matters only if the turn ends there.

When backward continuation is disabled, a regular warrior reaching its promotion row has no further forward jumps. The turn ends there. With backward continuation enabled the following examples apply.

| Cyan capture sequence | Outcome |
| --- | --- |
| D6 → F8 | The turn finishes on rank 8. Promote on F8. |
| D6 → F8 → H6 | H6 is off the promotion row. The warrior stays regular, exactly as it would after F4 → H6. |
| B6 → D8 → F6 → H8 | The warrior stays regular on D8 and F6. Promote only after the sequence ends on H8. |

Play the promotion animation only for a newly crowned warrior on the final board. Keep input locked until the animation finishes, then hand control to the other player. Keep the existing body and crown, with the larger hammer in Hammers mode.

After a complete turn, win if the opponent has no warriors or legal moves. A player who burns their last warrior loses. Automatic draws remain disabled by default. The optional quiet-turn limit is available for tests.

### Signature rule: BURN THE COWARD
At the start of a turn, record all warriors with a legal first capture. Exclude backward-only jumps by regular warriors. Include both directions for queens and distant targets only for flying queens. Show a warning and still allow a legal walk. A walk when the list is nonempty burns exactly one warrior. Keep the existing order for choosing a target. Burn the mover at its destination if it could have captured. Otherwise burn the first eligible warrior by ascending board index. Resolve the full penalty before opponent input. Any legal first capture avoids the burn, including a shorter path.

## Warriors and visual direction
- Every piece is a recognizable armored warrior. Apply the chosen guard and weapon visibility during idle, movement, combat and promotion.
- Proposed aesthetic: premium dark futuristic arena, metallic armor, distinct cyan and amber factions, readable silhouettes and restrained emissive accents. The board remains the focal point. No gore, dismemberment or graphic injuries.
- The approved queen is the same warrior, slightly taller, with a crown and, when equipped, a larger war hammer. These are the only differences. Keep the regular team base. No extra armor, eyes, halos, rank rings or separate model.
- Build coherent original models with articulated limbs, readable hammer silhouettes and consistent scale. If final-quality models are unavailable, use honest procedural placeholders and report the limitation; do not claim AAA assets were delivered.

## Animation choreography
Quiet move: select, highlight legal destinations, walk to the destination, settle into idle. Capture: the attacker approaches, winds up and throws a punch or swings the hammer. Synchronize sound, sparks and brief optional camera shake. The defender falls without gore and the attacker reaches the legal landing square. Chain captures play sequentially, one strike per victim. No ranged attack or unexplained disappearance. Burn: isolate the offending warrior with a brief warning glow, engulf it in flames, transition to embers/ash and remove it. The entire sequence completes before opponent input is enabled. Use animation events or bounded timelines, not arbitrary sleeps as authoritative game logic. Offer reduced-motion/fast animation mode; identical final rules state in every mode.

## Camera, controls and UI
Start every game with rotation locked. Place the **Rotate board** toggle beside **Reset view**. Show the drag hint only while rotation is enabled and available. Pressing the toggle again locks the current angle. Enable reset only when the board has actually rotated or tilted away from its starting angle. Zoom alone leaves reset disabled. Reset and its keyboard shortcut restore the original view and lock rotation again. Keep zoom, tap and click available with rotation locked.

Default to an elevated three-quarter view showing the entire board. Provide bounded orbit, zoom and reset. Highlight the selected piece, valid moves and capture opportunities. Show the turn, remaining pieces, queen status, capture and penalty feedback. Keep restart confirmation, sound, animation speed and graphics settings available in both modes. Support keyboard, mouse and touch with readable labels and color-independent faction indicators.

## State and reliability
Use explicit phases `READY`, `SELECTED`, `MOVE_ANIMATION`, `CAPTURE_ANIMATION`, `CHAIN_CAPTURE`, `BURN_ANIMATION`, `PROMOTION_ANIMATION`, `TURN_RESOLUTION` and `GAME_OVER`. Reject gameplay input during locked phases. Use a deterministic action plan and one authoritative commit per action. Visual playback must reconcile to the committed state. Handle interrupted animations, reset, resize and WebGL context loss without duplicated moves or permanent locks. Ensure restart cancels stale callbacks. Apply CYBERSTUDIO's NO DEAD-END STATES principle with bounded recovery, clear actionable errors and no infinite retries. Preserve validated work.

## Performance by design
Target smooth 60 FPS at 1080p on RTX 4060 as a proposed benchmark, not a guaranteed result. Profile a full 24-warrior board with shadows and simultaneous effects. Reuse geometry/materials, share textures, pool particles, cap particle counts and pixel ratio, avoid per-frame allocations, dispose Babylon.js meshes, materials, textures, particle systems, animation groups, observers and scene/engine resources on teardown as appropriate. Use instancing where appropriate for static repeated geometry; do not compromise independent skeletal animation. Provide quality presets and reduced effects. Measure frame time, 1% lows, draw calls, triangles and memory where available; report actual environment and results. No fabricated measurements or reliance on empty scenes.

## Acceptance tests
- Run `npm test` and `npm run test:rules` for all eight switch combinations. Verify frozen snapshots, pending settings, both guides, restart, replay, persistence across browser launches, restoration, rendered indicators, burning, chains, promotion, victory and actual worker paths. See the [configuration checks](docs/rule-variants.md).
- Initial setup, legal and illegal moves, occupied squares, board edges, turn alternation.
- Single capture, multi-jump, promotion, queen movement, no-move and no-piece victory.
- Cover forward-only starts, both directions in a chain, one-, two- and three-jump paths, distant queen attacks, occupied and off-board landings, intervening friends, and no skipping a second victim.
- Test both colors finishing on the promotion row, leaving it and finishing elsewhere, and leaving it then returning to finish there. Reject temporary queen range throughout each chain. Verify promotion after walks, blocked input during crowning and correct removal after distant strikes. Use the [reproducible browser positions](docs/scenarios.md) and compare rendered actors with the expected board.
- Quiet move with no available capture never burns anyone.
- Quiet move with available capture burns exactly the designated piece, including when another piece was moved; opponent input stays locked until burn finishes.
- Choosing a legal capture never triggers the burn penalty. Forced chain continuation works.
- Show one punch or hammer strike for every captured warrior. Verify both styles and ranks for each army, exact impact timing, chain jumps, camera restoration, persistence and weapon visibility. Burn visibly contains flames before removal.
- Rapid clicks, restart during animations, reduced motion, resize, and repeated matches do not corrupt state or leak resources.
- Test rules independently of WebGL, and run real browser end-to-end checks of the rendered board, punches, hammer strikes, burn sequence and turn transitions. Capture screenshots or video evidence where possible. Tests must verify actual behavior, not merely component existence.

- Verify Hebrew as the default across the entire player interface, RTL layout at desktop and phone sizes, accessible labels, and language switching without board changes.
- Check the actual rendered bases for both armies, blocked and selected warriors, normal play, captures, chains, queens, promotion, burns, restart and locked phases. Measure the two rotations from rendered pixels, verify the fixed selection outline, and record both factions on the 24-warrior board.
- Play complete browser matches from initial setup through results. Compare full-board performance with the previous build. Record the actual environment, results, remaining defects and limits.

## Delivery sequence
1. Inspect repository, record assumptions and identify integration boundaries.
2. Implement and test deterministic rules engine and playable board.
3. Add original warriors, fists, hammers, movement and capture animations.
4. Implement burn penalty and cinematic flame effect.
5. Polish camera, UI, audio, accessibility and quality settings.
6. Run production build, rule tests, real browser validation and performance profiling.
7. Submit the localized game and evidence for Ofir’s review. Only explicit approval permits presentation to Adam.

Deliver source code, README with run/build instructions, asset provenance, rule decisions, test results, performance report and known limitations. Do not claim completion without evidence. Keep scope focused; do not add unrelated systems or purchase anything. Ask the owner before irreversible architectural changes or changes to the signature rules.
