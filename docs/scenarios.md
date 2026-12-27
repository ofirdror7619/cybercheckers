# Custom rule positions for Ofir

Open a link with the local Vite development server running. If Vite printed another address, keep the query string and use that address. Choose **שני שחקנים** to play both sides, or **נגד המחשב** and assign the side you want the computer to play. Reload and choose a mode to repeat the position. The in-game restart button starts a normal 24-warrior game. Production ignores the scenario parameter.

The examples below assume all switches in **חוקי המשחק** are enabled. Use **שחזור ברירת המחדל** and reopen a scenario to restore those rules. For the alternative outcomes see [the rule combinations](rule-variants.md).

Choose the first square, then each destination in order. During a chain the moving warrior stays selected. The numbers on the board run from 8 at the top to 1 at the bottom. Cyan moves up and Amber moves down.

## Regular warriors

| Open a position | Try these squares | Expected behavior |
| --- | --- | --- |
| [Amber’s backward continuation](http://localhost:5173/?scenario=amber-chain) | C5 → E3 → G5 | D4 disappears. Only E3 stays selected and G5 is the only jump. Clicking A7 or pressing Escape cannot skip it. F4 disappears before Cyan plays. |
| [Two forward jumps](http://localhost:5173/?scenario=forward-chain) | A7 → C5 → E3 | The same Amber warrior takes B6 and D4. |
| [Three jumps](http://localhost:5173/?scenario=triple-chain) | A5 → C3 → E5 → G3 | Amber jumps forward, backward and forward on turn 1. |
| [Choose the path](http://localhost:5173/?scenario=free-path) | C3 → A5, or C3 → E5 → G7, or C3 → E5 → G3 → E1 | All three paths avoid a burn. At E5, both G7 and G3 are legal. At G3 the final jump is required. Reload to try each path. |
| [Backward opportunity only](http://localhost:5173/?scenario=backward-only) | Try C3 → E1, then B4 | E1 is unavailable. The walk to B4 ends the turn without burning anyone. |

## Queens

| Open a position | Try these squares | Expected behavior |
| --- | --- | --- |
| [Open diagonals](http://localhost:5173/?scenario=king-travel) | D4 → H8 or D4 → A1 | All 13 reachable diagonal squares are marked. Both long moves work. |
| [Distant capture](http://localhost:5173/?scenario=king-capture) | Select A1, try F6, G7 and H8, then choose E5 | The queen approaches D4, strikes there and lands on E5. The only quiet destinations are B2 and C3. |
| [Distant continuation](http://localhost:5173/?scenario=king-chain) | A1 → E5 → H2 | The queen takes D4, changes direction and crosses F4 to take G3. A3 must wait. Turn off **אכילה מרחוק במהלך קומבו של מלכה** and reopen the scenario. The first capture still works, then Amber plays with G3 intact. |
| [Blocked diagonals](http://localhost:5173/?scenario=king-blocked) | Select D4 | A friendly warrior at F6 blocks the ray. The squares behind B6 and F2 are occupied. The queen has six walks and no jump. |
| [Backward capture and burn](http://localhost:5173/?scenario=king-burn) | F6 → B2, then reload and try F6 → H8 | The first move captures C3. The second skips it and burns the queen on H8 before Amber can play. Moving A3 to B4 burns the queen on F6 instead. |

## Promotion

| Open a position | Try these squares | Expected behavior |
| --- | --- | --- |
| [Walk to the last row](http://localhost:5173/?scenario=walk-crown) | C7 → B8 | The warrior grows, its hammer enlarges and a crown appears before Amber can act. |
| [Finish with one jump](http://localhost:5173/?scenario=jump-crown) | D6 → F8 | The distant C5 warrior is out of regular jump range. The turn ends with a queen on F8. |
| [Finish with two jumps](http://localhost:5173/?scenario=chain-crown) | B4 → D6 → F8 | The warrior stays regular at D6. It becomes a queen only after the final jump. |
| [Leave the back row](http://localhost:5173/?scenario=leave-row) | D6 → F8 → H6 | At F8 the warrior has no crown and cannot jump the distant C5 warrior to reach B4. It must take G7 and finishes on H6 as a regular warrior. |
| [Return to the back row](http://localhost:5173/?scenario=return-row) | B6 → D8 → F6 → H8 | At D8 and F6 the warrior stays regular. At F6 try C3. The enemy on D4 is too far away. Jump to H8 to finish and receive the crown. |

The [position definitions](../tests/scenarios.ts) share the opening armies’ model IDs. The [browser checks](../tests/custom.mjs) open the same URLs and click the projected board. See the [screenshots and results](validation.md).
