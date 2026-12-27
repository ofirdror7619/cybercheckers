# Asset provenance

## Original work

- The industrial arena, crown, lighting map, particle sprites and animation tracks are built locally in `src/view`. Both factions share the same mesh, skeletal structure, motions and crown. No marketplace assets are used.
- [Shared Blender source](../art/cyan.blend) develops the previous original Cyan mesh using Ofir’s [design sheet](../reference/warrior-reference.png) as its reference. The sheet stays outside the runtime. Parts are arranged for editing, with bind-space vertex coordinates, a rigid `joint` property and named finishes. Edit vertices in mesh edit mode. Object translations separate parts in the work file and are ignored on export. The assembled pose, grip constraints and 16-joint animation live in [warrior-pose.ts](../src/view/warrior-pose.ts).
- Run `blender --background art/cyan.blend --python-exit-code 1 -P art/export-cyan.py` from the repository root with Blender 5.3 and its bundled NumPy. [The exporter](../art/export-cyan.py) bakes per-joint occlusion into vertex colors and writes [guard.bin](../public/cyan/guard.bin), a packed mesh with 16-bit indices. It also generates seeded 512 × 512 [base color](../public/cyan/titanium.png), [occlusion, roughness and metalness](../public/cyan/alloy.png) and [normal](../public/cyan/etch.png) maps. All 24 bodies share these textures. The exporter isolates painted plates before baking occlusion. [Armor materials](../src/view/armor.ts) apply small paint and light palettes, leaving bare metal and surface wear common. The original Cyan source filenames remain for compatibility.
- [The arena baker](../art/arena.py) uses Blender's NumPy and local FFmpeg to build the concrete albedo, normal, packed occlusion/roughness/metalness and transparent decal maps. Run `blender --background --factory-startup --python-exit-code 1 -P art/arena.py` from the repository root. The [arena mockup](../reference/board-reference.png) is a visual reference. The client loads only the baked maps.
- [The portrait shoot](../tests/portraits.mjs) renders the actual game rigs in Chrome with a separate studio light setup and particle backdrop. Run `node tests/portraits.mjs` to regenerate [Cyan](../public/cyan.webp) and [Amber](../public/amber.webp).
- The [crowned checker](../public/mark.svg) and the controls in `src/icons.ts` were drawn for this game.
- The [CYBERCHECKERS wordmark](../public/cybercheckers.svg) uses vector outlines from Cyberspell Display Regular, including its three-bar E. CYBERSPELL’s `Art/Typography/cyberspell-display.ttf` and CYBERDREAM’s `assets/cyberspell-display.ttf` share SHA-256 `e9b9f9ae62cd9c5a3d26b030371b190cd3d62a02db01d1700021d172f4c8885f`. The artwork uses the font’s advances and kerning with the 0.075 em tracking from CYBERDREAM’s `Source/Showcase/BrandWordmark.h`. The [source font license](../public/licenses/cyberspell-display-OFL.txt) accompanies the artwork.
- The built-in ImageGen tool generated `public/factions.png` as a single original portrait sheet. Phase 3 uses its two halves on the game mode cards and the full sheet behind the configuration screen. The in-game cards retain the WebP portraits of the shared rig. The menu’s mirrored steel panels and rails are original vector geometry in `public/bulkhead.svg`. There is no image-generation dependency at runtime.
- Fist attacks use the supplied [grunt](../reference/grunt-fx.mp3) during the wind-up and [punch](../reference/punch-fx.mp3) at contact. Web Audio skips 50 ms and 380 ms of leading silence respectively. The grunt starts about 200 ms before impact across all three speeds. If the punch sample is unavailable, `src/audio.ts` synthesizes a 210 ms thump.
- Hammer hits and promotions use the supplied [hammer](../reference/hammer-fx.mp3) and [crown](../reference/crown-fx.mp3) recordings. Web Audio skips the first 200 ms of silence on the hammer and triples the crown's gain during playback. Selection, footsteps, the hammer sweep and the landing thud use synthesized effects in `src/audio.ts`.
- Skipping a capture plays the supplied [fire recording](../reference/fire-fx.mp3) as the flames appear. Playback uses a 1.2 s, 580 ms or 240 ms excerpt for cinematic, fast or reduced motion respectively, with a fade as the flames die down.
- The supplied [Cyberspell background track](../reference/Cyberspell%20-%20Downward%20Spiral%20To%20Hell%20v12.mp3) plays in full on a loop. The browser streams the original MP3 through a separate music gain control before mixing it with the effects.
- The main menu and match header credit the music with the supplied [Cyberspell logo](../reference/Cyberspell%20Transparent%20Logo.png).
- OpenAI Sound generated the previous steel impact in `public/impact.mp3`. Its first 21 ms were trimmed, then a 3 ms fade-in was applied and the result encoded using FFmpeg with libmp3lame quality 2. The 1.6 s source and the 1.579 s export were auditioned.

## Redistributed software and fonts

Babylon.js core and loaders 9.40.0 use the [Apache 2.0 license](../public/licenses/Babylon-Apache-2.0.md). See the [Babylon notices](../public/licenses/Babylon-NOTICE.md). The build uses Latin subsets of [Orbitron](../public/licenses/orbitron-OFL.txt), [Rajdhani](../public/licenses/rajdhani-OFL.txt) and [Barlow](../public/licenses/barlow-OFL.txt) from Fontsource. The Hebrew interface uses [Heebo Variable](../public/licenses/heebo-OFL.txt) and the author credit uses [Gveret Levin](../public/licenses/gveret-levin-OFL.txt) from Fontsource. The font files are bundled locally. Their SIL Open Font Licenses ship in `public/licenses`. See the lockfile for exact package versions.

## Generation records

### Built-in ImageGen prompt

```text
Use case: stylized-concept
Asset type: ONE landscape 2:1 aspect ratio videogame character portrait texture atlas, exactly TWO equal SQUARE pictures touching edge-to-edge side by side. Every half has its own complete close up bust portrait. No text, lettering, borders, frames, divider or UI.
For a high-end original sci-fi strategy videogame. Two rival, formidable futuristic armored hammer knights, only helmets, neck and tops of their massive shoulders. Captured in beautiful AAA game key art, very photorealistic sculpted hard-surface 3D materials with intricate machined details and little scratches. Make a simple bold silhouette readable at thumbnail size. Dark near-black navy atmosphere with vivid colored hazy backlight and a few flying sparks and particles. Helmet top visible with 10% headroom. Heroic, eye-level, fierce focus, centered in each square. Faces ENTIRELY enclosed. Strong directional silver rim highlights on edges, very deep shadows.
LEFT HALF: hero looking toward the RIGHT in three-quarter view. Sleek cobalt gunmetal and titanium tactical paladin helmet with beveled swept back plates, cyan enameled temple inserts and electric bright cyan single thin shining slit V visor. Cool cyan backlight and blue sparks.
RIGHT HALF: rival looking toward the LEFT in three-quarter view. Heavier angular obsidian gunmetal intimidating brutish helmet with bronze-orange armor on top, angular cheek guards, ember orange enamel, and a fierce molten amber narrow glowing eye slit in shadow under the heavy brow. Warm amber orange backlight and fiery sparks. 
The two original helmet designs must be distinct. Absolutely no text or symbols or watermarks. No horns, no human skin, no weapons.
```

### Sound effect prompt

```text
A single game sound effect. A giant futuristic war hammer slams onto heavy steel armor at the very start, one incredibly powerful tight metallic crunchy impact with a massive low-end thump and a short bright metallic ringing tail decaying rapidly into silence. Close, crisp cinematic stereo Foley. No music or voices.
```
