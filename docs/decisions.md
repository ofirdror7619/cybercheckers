# Game decisions

The starting directory held CYBERCHECKERS.md alone. This is a standalone Vite app with a local Git root, npm scripts, build output in dist and validation artifacts in evidence. CYBERSTUDIO can import it as an existing project. No changes to Studio, registration, network services or shared state are required.

## Provisional rules for owner review

Cyan plays first at the bottom. Index 0 is A8. Indices increase left to right then down through H1 at 63. An odd sum of zero-based column and row denotes a playable dark square. Men advance and jump forward. Each jump has one victim. Kings can also go backward. A promotion immediately ends a chain.

Snapshot capture-capable squares in increasing index order when a turn starts. Any first capture avoids the penalty, even if another capture was available. If a player instead walks, burn the mover at its destination if it could capture. Otherwise burn the first warrior on the snapshot. Resolve the loss before checking victory. An empty friendly army loses even if the opponent is blocked. During a chain the same piece must jump again. No automatic draws by default.

## Separation of concerns

Legal actions and their resulting positions are pure data. A match owns turn state, animation locks and cancellation. Rendering, controls, UI and sound consume that state. Only the match commits the plan after playback. The standard glTF loader is an optional asset boundary for future models. No engine or asset service outside the local build is required.

## Hebrew and English

The default is Hebrew (he-IL) for new browsers, independent of the operating system locale. Settings can select English. Only the language is saved locally. Unavailable storage leaves the preference active for the current page. The Hebrew resources implement the same message shape as English. To add another language, implement the message type, add its display name to each language selector and register the resource and reading direction in `src/i18n/index.ts`. Vite inserts the initial Hebrew loading and no-script messages before the JavaScript entry runs.

RTL changes text, buttons, popups and HUD reading order. The logo, faction positions and 3D board retain their orientation. The Hebrew names refer to the cyan and amber armies as blue and orange. Directional isolates protect square names in Hebrew sentences and accessibility announcements.

## Move indicators and promotion

The rules engine collects playable squares and capture-capable squares in one pass. On a chain the playable list contains only the jump landing, while the capture snapshot from the start of the turn stays intact. A result clears the playable list. Match input and the director both use `Match.canPlay`, including the input lock.

Three shared PBR materials use the existing diode texture for both armies. The director assigns them on state changes. A single 1.5-second cosine on the existing frame clock varies only the playable material. The selected material stays brighter, including during a forced continuation. Its metal surface also reflects more light so it remains distinguishable at peak brightness. Blocked and opposing pieces always keep a fixed material. Reduced motion retains this slow move cue while removing idle body motion. Restart is still a controlled interruption with confirmation. Pointer, keyboard, camera and other toolbar actions are blocked during playback.

The existing king rig uses a vertical scale of 1.08 and a hammer bone scale of 1.16. The crown follows the body and the base is the same as a regular warrior’s. The former gold base marker has been removed. No other changes to the model or environment are part of this iteration.

## Review

Ofir must give explicit approval before the game can be shown to Adam. No external presentation or distribution is part of this work.
