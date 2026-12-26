# Cyan warrior · Phase 2

This archived review records the previous Cyan model. See the [current combat review](combat-review.md) for the Blender upgrade and the new camera.

[![Original warrior, upgraded Cyan and player-card reference](../evidence/cyan/comparison.png)](../evidence/cyan/comparison.png)

[![Original helmet, upgraded helmet and portrait detail](../evidence/cyan/helmet-comparison.png)](../evidence/cyan/helmet-comparison.png)

## Inspect the actual model

Open any image for the full-resolution render. Chrome captured the opening through the ordinary game camera. For the board detail and isolated views the review script moves the validation camera. It hides other meshes for the isolated views and keeps the game’s lighting, bloom, material and skeleton. The full-body comparisons use identical framing. The helmet crops are framed separately. The right column is the original player portrait.

| [Front](../evidence/cyan/front.png) | [Three-quarter](../evidence/cyan/three-quarter.png) | [Side](../evidence/cyan/side.png) | [Rear](../evidence/cyan/rear.png) |
| --- | --- | --- | --- |
| ![Front](../evidence/cyan/front.png) | ![Three-quarter](../evidence/cyan/three-quarter.png) | ![Side](../evidence/cyan/side.png) | ![Rear](../evidence/cyan/rear.png) |

| [Helmet and armor](../evidence/cyan/helmet.png) | [Hammer](../evidence/cyan/hammer.png) |
| --- | --- |
| ![Helmet](../evidence/cyan/helmet.png) | ![Hammer](../evidence/cyan/hammer.png) |

[![Warrior on the opening board](../evidence/cyan/board.png)](../evidence/cyan/board.png)

[![Default view of all 24 warriors](../evidence/cyan/opening.png)](../evidence/cyan/opening.png)

## Modeling and animation

I used the player card for the swept helmet, recessed V-shaped visor, cobalt shells and silver trim. The separate Cyan reference sheet informed the chest, waist guard and hammer badge. The shield follows the existing game mark. The portrait and arena are unchanged.

The model is authored as curved sections, interlocking plates and bevels in Babylon.js. The local GLB loader was an option, but direct mesh construction allowed the existing actor and shadow system to keep one skinned body per warrior without adding a second asset-loading path. The 12 Cyan bodies share one geometry and one PBR material. Each has eleven independent bones, with one transform per vertex. The new surface map is generated once. No purchases, service calls, new dependencies or external assets were needed.

The animation director still controls movement, contact, sound and turn timing. The shaft drives the two gloves and an elbow solver aims both arms at the grip. The upper glove slides along the handle as the weapon swings. A king uses the same model, 8% extra height, a 16% larger hammer and the original crown fitted to the narrower helmet.

| [Windup](../evidence/cyan/windup.png) | [Strike](../evidence/cyan/impact.png) | [King](../evidence/cyan/king.png) |
| --- | --- | --- |
| ![Windup](../evidence/cyan/windup.png) | ![Strike](../evidence/cyan/impact.png) | ![King](../evidence/cyan/king.png) |

## Performance with 24 warriors

The original build and the upgrade ran at 1920 × 1080 on Windows 10.0.26300, Chrome 159.0.8154.113, WebGL 2 through ANGLE D3D11, an RTX 4060, an i5-13500 and 32 GiB RAM. Each run used all 24 animated warriors, shadows and the same camera. The effects runs added continuous flame, smoke and sparks. High also includes bloom.

Each table entry is the median of three runs. [Baseline 1](../evidence/cyan/before.json) was recorded before replacing the model. [Baseline 2](../evidence/cyan/before-2.json) and [baseline 3](../evidence/cyan/before-3.json) used a separate copy of the same commit. Compare [Cyan 1](../evidence/cyan/after.json), [Cyan 2](../evidence/cyan/after-2.json) and [Cyan 3](../evidence/cyan/after-3.json).

| Scene | Model | Average FPS | 1% low FPS | CPU ms | GPU ms | Draws | Triangles |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| High idle | Original | 199.97 | 156.40 | 1.86 | 3.05 | 136 | 410,660 |
| High idle | Cyan | 199.99 | 149.11 | 2.33 | 3.86 | 136 | 658,916 |
| High effects | Original | 199.99 | 163.43 | 2.27 | 4.12 | 139 | 410,662 |
| High effects | Cyan | 199.99 | 146.39 | 2.54 | 4.23 | 139 | 658,918 |
| Balanced effects | Original | 200.01 | 169.67 | 1.88 | 2.85 | 82 | 252,394 |
| Balanced effects | Cyan | 200.01 | 152.82 | 1.93 | 2.96 | 82 | 417,898 |

Draw counts stayed flat. High with effects showed a 10.4% decrease in the median 1% low. Its individual results ranged from 145.72 to 171.67 FPS before and 140.35 to 148.84 FPS after. The browser maintained a roughly 5 ms cadence in both builds, so the averages alone say little about the cost of the upgrade. All runs cleared the 60 FPS target on this machine.

Each measurement follows 1.6 seconds of warmup and covers 8 seconds. FPS reports rendered frames in headless Chrome. The 1% low is the reciprocal of the average of the slowest 1% of frame intervals. CPU time covers engine frame start through scene submission, including any driver stalls. GPU time samples every tenth frame with the WebGL disjoint timer extension. The two times can overlap. Triangle counts include every active render pass.

The Cyan body, hands and hammer grew from 3,916 to 10,812 triangles per warrior. The shared 64 × 64 diode map occupies an estimated 21,844 bytes. The new 512 × 512 map adds 1,398,100 bytes across all twelve warriors, bringing their shared material maps to 1,419,944 bytes (1.35 MiB). These are RGBA8 estimates including mip levels. WebGL does not expose exact driver allocations. The estimate excludes the environment, render targets, browser copies and other scene resources. The new rig keeps the transforms in uniforms and uses no bone textures.

## Verification

- TypeScript and the production build passed. Vite still warns about the main chunk at 1,799 kB minified and 451 kB gzipped.
- All 34 Node tests passed, including 75 simulated games.
- Chrome passed the [12 browser checks](../evidence/cyan/browser.json), including real pointer movement, two jumps in one turn, one sound per strike, both burning cases, promotion, 30 interrupted captures, WebGL recovery and the production build. See the actual [impact](../evidence/cyan/capture-impact.png) and [burn](../evidence/cyan/burn.png).
- The [seven localization and indicator checks](../evidence/cyan/localization.json) passed. The test read pixels from the bases in WebGL and covered ten viewport sizes.
- All [19 runs across 15 custom positions](../evidence/cyan/custom.json) passed, including leaving and returning to the promotion row. See [promotion after the last jump](../evidence/cyan/chain-crown-animation.png).
- [Two complete games](../evidence/cyan/matches.json) ran from the opening through the result screen. Cyan won by elimination in 42 actions. Amber won by blocking in 48. The match checks covered all nine phases and 3,804 locked frames with no reported state errors.
- The [rig check](../evidence/cyan/rig.json) sampled 201 points each for walking and striking with regular and king rigs, 804 poses in all. Both grip centers stayed within 0.000001 tile of the shaft axis. At 60% of the strike, the horizontal distance from the head center to the victim center was 0.080 tile for the regular warrior and 0.023 for the king. The weapon cleared sampled armor and crown vertices in both cases.

**Limits.** This is real-time hard-surface geometry. It retains visible facets under magnification and the belt guard moves with the torso. There is no cloth simulation. The arm solver allows up to 13.5% segment extension in the sampled poses. Clearance checks use vertices against the head bounds and a stepped handle radius, excluding the gripping gloves. They cannot rule out every intersection between triangles or every combination of nearby pieces. Browser tests used this desktop GPU with emulated touch and phone layouts.

## Reproduction

From the project root, run these commands in order. They use the installed Chrome and Vite preview on a temporary port. The review script reads the original screenshots already in `evidence/cyan/`. The `--before` option is reserved for the original seven-bone build.

```sh
npm run build
npm test
npm run test:browser
node tests/cyan.mjs
node tests/warrior-review.mjs
node tests/profile.mjs evidence/cyan/recheck.json
```
