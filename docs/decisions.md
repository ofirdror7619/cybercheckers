# Game decisions

The starting directory held CYBERCHECKERS.md alone. This is a standalone Vite app with a local Git root, npm scripts, build output in dist and validation artifacts in evidence. CYBERSTUDIO can import it as an existing project. No changes to Studio, registration, network services or shared state are required.

## Custom rules

Cyan plays first at the bottom. Index 0 is A8. Indices increase left to right then down through H1 at 63. An odd sum of zero-based column and row denotes a playable dark square. Cyan advances toward rank 8 and Amber toward rank 1.

One move generator handles initial actions and continuations. In the initial phase a regular warrior can walk one square or jump an adjacent enemy, both forward. Backward jumps in a chain depend on the active rule. Queens always use both directions. Flying queens scan each diagonal to its first obstruction at turn start. They retain that range during a chain only when `allowLongRangeQueenCombos` is enabled. Short-range queens always inspect only the adjacent square. Every jump lands exactly one square beyond the enemy if that square exists and is empty. Each action removes one victim before the next decision. The engine offers all legal choices without ranking paths by length.

The preferences in `cybercheckers.rules` are read at game creation and confirmed restart. The match retains a frozen snapshot through all continuations, penalties and computer searches. The same snapshot drives the guide. [Configuration tests](rule-variants.md) cover all eight combinations.

Snapshot initial capture-capable squares in increasing index order when a turn starts. Any first capture avoids the penalty, even if another capture would lead to more jumps. A backward-only opportunity counts for a queen. A regular warrior needs a forward opportunity. On a missed capture, burn the mover at its destination if it could capture. Otherwise burn the first warrior on the snapshot. Resolve the loss before checking victory. An empty friendly army loses even if the opponent is blocked. During a chain the same piece must jump again. Automatic draws are disabled by default.

The engine checks for another jump before considering promotion. A continuing jump keeps the original piece and returns immediately with `promote` set to false. The position holds no promotion history. At turn completion, `promoteAtTurnEnd` reads only the surviving piece on the final square after any penalty. Two paths ending in the same position must produce identical ranks.

The action’s `promote` value reports a crown created on the final board. It triggers one locked animation before the opponent can play. A restart discards the action and tab or context recovery settles it once.

## Separation of concerns

Legal actions and their resulting positions are pure data. A match owns turn state, animation locks and cancellation. Rendering, controls, UI and sound consume that state. Only the match commits the plan after playback. The standard glTF loader is an optional asset boundary for future models. No engine or asset service outside the local build is required.

## Hebrew and English

The default is Hebrew (he-IL) for new browsers, independent of the operating system locale. Settings can select English. Language is saved separately from rule preferences. Unavailable storage leaves the preference active for the current page. The Hebrew resources implement the same message shape as English. To add another language, implement the message type, add its display name to each language selector and register the resource and reading direction in `src/i18n/index.ts`. Vite inserts the initial Hebrew loading and no-script messages before the JavaScript entry runs.

RTL changes text, buttons, popups and HUD reading order. The logo, faction positions and 3D board retain their orientation. The Hebrew names refer to the cyan and amber armies as blue and orange. Directional isolates protect square names in Hebrew sentences and accessibility announcements.

## Move indicators and promotion

The rules engine collects playable squares and capture-capable squares in one pass. On a chain the playable list contains only the jump landing, while the capture snapshot from the start of the turn stays intact. A result clears the playable list. Match input and the director both use `Match.canPlay`, including the input lock.

Three shared Babylon.js shader materials cover idle, playable and selected bases for both armies. Vertex colors carry the faction tint. The director assigns materials on match revisions. A single clock advances while input is available, wraps every 40 seconds and drives both active materials. The shader samples the outer and inner tracks in opposite directions with periods of five and eight seconds. Selection adds a stationary outline. The cue remains visible in reduced motion. The shader draws the glow directly on the pedestal so all graphics presets retain it. See the [rendering checks](rings-review.md).

The interface calls a promoted warrior a queen. The engine retains its existing `king` flag. Queens use 1.15 body height and, in Hammers mode, 1.25 hammer scale. The crown follows the helmet with the same team base as a regular warrior. The resting grip changes as the hammer grows so the striking head clears the crown. The [idle review](idle-review.md) covers pose measurements and interruptions.

## Review

Ofir must give explicit approval before the game can be shown to Adam. No external presentation or distribution is part of this work.
