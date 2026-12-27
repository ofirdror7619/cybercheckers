# Configurable rules review

[Default settings](../evidence/rules/defaults.png) · [Phone layout](../evidence/rules/phone.png) · [Recorded browser checks](../evidence/rules/browser.json) · [Performance profile](../evidence/rules/profile.json)

Open **הגדרות → חוקי המשחק**. Each switch shows the saved choice for your next match. The guide always describes the match on the board. Restart to apply changes immediately or finish your game and select **שחק שוב**. Use **שחזור ברירת המחדל** to restore both switches without changing the combat style, camera, language, audio, speed or graphics settings.

## Four combinations

Each row links to its settings screenshot. The two computer columns show level 3 worker decisions in the [queen capture](http://localhost:5173/?scenario=king-capture) and [Amber chain](http://localhost:5173/?scenario=amber-chain) review positions. The last column shows the human outcome in the [promotion position](http://localhost:5173/?scenario=leave-row). Scenario links require the Vite development server.

| Flying queen | Backward regular continuation | Computer Cyan | Computer Amber | After D6 × F8 |
| --- | --- | --- | --- | --- |
| [Yes](../evidence/rules/flying-both.png) | Yes | A1 × E5 | C5 × E3 × G5 | Must jump to H6, stays regular |
| [Yes](../evidence/rules/flying-forward.png) | No | A1 × E5 | C5 × E3 | Crown on F8 |
| [No](../evidence/rules/short-both.png) | Yes | A1 → B2 | C5 × E3 × G5 | Must jump to H6, stays regular |
| [No](../evidence/rules/short-forward.png) | No | A1 → B2 | C5 × E3 | Crown on F8 |

The [flying queen on F6](../evidence/rules/flying-destinations.png) has eight walks and a backward capture landing on B2. If Cyan walks A3 → B4 instead, the queen burns. The [short-range queen in the same position](../evidence/rules/short-destinations.png) has four walks and no capture. The same A3 → B4 walk leaves the queen intact. In all four combinations a queen can jump C3 × E5 × G3, changing direction to take the final enemy.

## Verification

- **71 Node tests passed.** The 22 new [configuration tests](../tests/rule-variants.test.ts) exercise movement, captures, chains, the burn target, promotion, wins, the optional draw limit and evaluation. All 300 decisions across 15 positions, five levels and four configurations replayed as complete legal turns.
- **Four combinations passed in Chrome.** The [browser suite](../tests/rule-variants.mjs) inspected actual Babylon base materials, ring clock, warning markers, step and jump markers, crowns, turn ownership and the victory dialog. It checked Hebrew text, English alternatives, keyboard operation and the next-game notice. A pending change left the selected warrior and a forced jump intact.
- The browser observed the rules posted to the real worker and the path returned. It checked both sides, pending edits, confirmed restart and replay. A separate Chrome process reopened the same disposable profile with both switches off. Restoring the defaults and starting another game enabled both.
- The existing local and computer browser suites passed, including 19 runs across 15 custom positions, two complete local games and two complete scripted human-versus-computer games. The production build passed. Vite still warns about the lazy Babylon.js session chunk.
- On an RTX 4060 and Core i5-13500 in hardware-accelerated headless Chrome 159, the 1920 × 1080 High opening averaged 5.00 ms per render callback, with 115 draw calls and 1,021,431 triangles. Those figures match the [previous opening profile](../evidence/phase3/profile.json). Phone checks used desktop emulation. Physical mobile performance and non-Chromium browsers remain unverified.

The [rules snapshot](../src/game/config.ts) travels with the position. The [preference store](../src/rule-preferences.ts) reads and writes only the two saved flags. All move generation stays in [the shared engine](../src/game/rules.ts). A new search gets a fresh transposition table. No additional dependency or external service is required.

Run the checks from the project root with Node 24 and installed Chrome. Run browser suites one at a time because they share validation output directories.

```sh
npm test
npm run build
npm run test:rules
npm run test:browser
npm run test:computer
npm run profile -- evidence/rules/profile.json
```
